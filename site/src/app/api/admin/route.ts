import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth'
import { query } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limiter'
import { getClientIp } from '@/lib/ip'

const REASON_MAX_LENGTH = 500
const NICKNAME_MAX_LENGTH = 32
const ROLE_VALUES = ['USER', 'MODERATOR', 'ADMIN'] as const
type RoleValue = (typeof ROLE_VALUES)[number]

function isPositiveInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= Number.MAX_SAFE_INTEGER
  )
}

function isNonNegativeInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
  )
}

function isRole(value: unknown): value is RoleValue {
  return typeof value === 'string' && (ROLE_VALUES as readonly string[]).includes(value)
}

export async function POST(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req)
  if (!user || (user.role !== 'ADMIN' && user.role !== 'MODERATOR')) {
    return NextResponse.json({ error: 'Доступ запрещен.' }, { status: 403 })
  }

  const response = await handlePost(req, user)
  if (newTokens) {
    setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken)
  }
  return response
}

async function handlePost(req: NextRequest, user: any) {
  const ip = getClientIp(req)

  // Per-IP rate limit for the admin endpoint - protects against scripted
  // abuse if an admin cookie is leaked. 60 actions per minute is generous
  // for human use but still cuts off brute-force scans.
  const adminLimit = await rateLimit(`admin_ip:${ip}`, 60, 60)
  if (!adminLimit.success) {
    return NextResponse.json(
      { error: 'Слишком много запросов. Повторите попытку позже.' },
      { status: 429 }
    )
  }

  try {
    const body = await req.json()
    const { action } = body

    if (action === 'get_players') {
      // Only ADMIN sees player emails; MODERATOR gets the same fields minus
      // email to avoid leaking PII to lower-privileged staff.
      const isAdmin = user.role === 'ADMIN'
      const selectColumns = isAdmin
        ? 'id, nickname, email, uuid, balance, rank, state, role, email_verified, reg_date'
        : 'id, nickname, uuid, balance, rank, state, role, email_verified, reg_date'

      let page = parseInt(body?.page, 10)
      let pageSize = parseInt(body?.pageSize, 10)
      if (isNaN(page) || page < 1) page = 1
      if (isNaN(pageSize) || pageSize < 1 || pageSize > 100) pageSize = 20

      const offset = (page - 1) * pageSize

      // Count total players
      const countRes = await query('SELECT COUNT(*) as count FROM users')
      const totalCount = parseInt(countRes.rows[0].count, 10) || 0

      const res = await query(
        `SELECT ${selectColumns} FROM users ORDER BY id ASC LIMIT $1 OFFSET $2`,
        [pageSize, offset]
      )
      return NextResponse.json({
        success: true,
        players: res.rows,
        totalCount,
        page,
        pageSize,
      })
    } else if (action === 'get_states') {
      // Group players by state
      const res = await query(
        `SELECT state, COUNT(*) as population, SUM(balance) as total_wealth
         FROM users
         WHERE state IS NOT NULL AND state <> ''
         GROUP BY state
         ORDER BY total_wealth DESC`
      )
      return NextResponse.json({ success: true, states: res.rows })
    } else if (action === 'get_logs') {
      // Fetch security and audit logs
      const secLogs = await query(
        `SELECT l.id, u.nickname, l.action, l.ip_address, l.details, l.created_at
         FROM security_logs l
         LEFT JOIN users u ON l.user_id = u.id
         ORDER BY l.created_at DESC LIMIT 100`
      )
      const auditLogs = await query(
        `SELECT a.id, u1.nickname as moderator, u2.nickname as target, a.action, a.details, a.created_at
         FROM audit_logs a
         LEFT JOIN users u1 ON a.user_id = u1.id
         LEFT JOIN users u2 ON a.target_user_id = u2.id
         ORDER BY a.created_at DESC LIMIT 100`
      )
      return NextResponse.json({
        success: true,
        securityLogs: secLogs.rows,
        auditLogs: auditLogs.rows,
      })
    } else if (action === 'ban_player') {
      const { targetId, reason, durationHours } = body

      // Validate inputs explicitly. Each error returns a specific message so
      // the admin UI can highlight the offending field, but we never echo
      // back the raw values.
      if (!isPositiveInt(targetId)) {
        return NextResponse.json({ error: 'Неверный ID игрока.' }, { status: 400 })
      }
      if (typeof reason !== 'string' || reason.trim().length === 0) {
        return NextResponse.json({ error: 'Укажите причину бана.' }, { status: 400 })
      }
      const trimmedReason = reason.trim()
      if (trimmedReason.length > REASON_MAX_LENGTH) {
        return NextResponse.json(
          { error: `Причина бана не должна превышать ${REASON_MAX_LENGTH} символов.` },
          { status: 400 }
        )
      }
      // durationHours is optional. If provided, it must be a non-negative
      // integer. `null`/missing means a permanent ban.
      let duration: number | null = null
      if (durationHours !== undefined && durationHours !== null) {
        if (!isNonNegativeInt(durationHours)) {
          return NextResponse.json(
            { error: 'Длительность бана должна быть целым неотрицательным числом часов.' },
            { status: 400 }
          )
        }
        duration = durationHours
      }

      // Prevent self-ban
      if (targetId === user.userId) {
        return NextResponse.json({ error: 'Нельзя заблокировать самого себя.' }, { status: 400 })
      }

      // Fetch target user's role to check role hierarchy
      const targetUserRes = await query('SELECT role FROM users WHERE id = $1', [targetId])
      if (targetUserRes.rowCount === 0) {
        return NextResponse.json({ error: 'Игрок не найден.' }, { status: 404 })
      }
      const targetRole = targetUserRes.rows[0].role

      if (user.role === 'MODERATOR' && (targetRole === 'ADMIN' || targetRole === 'MODERATOR')) {
        return NextResponse.json(
          { error: 'У вас недостаточно прав для блокировки этого игрока.' },
          { status: 403 }
        )
      }

      // Check if player is already banned
      const activeBan = await query('SELECT id FROM bans WHERE user_id = $1 AND is_active = TRUE', [
        targetId,
      ])
      if (activeBan.rowCount > 0) {
        return NextResponse.json({ error: 'Игрок уже заблокирован.' }, { status: 400 })
      }

      const expiresAt = duration !== null ? new Date(Date.now() + duration * 60 * 60 * 1000) : null

      await query(
        `INSERT INTO bans (user_id, banned_by, reason, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [targetId, user.userId, trimmedReason, expiresAt]
      )

      // Audit log
      await query(
        `INSERT INTO audit_logs (user_id, target_user_id, action, details)
         VALUES ($1, $2, $3, $4)`,
        [
          user.userId,
          targetId,
          'ban_player',
          JSON.stringify({ reason: trimmedReason, durationHours: duration, ip }),
        ]
      )

      return NextResponse.json({ success: true, message: 'Игрок заблокирован.' })
    } else if (action === 'unban_player') {
      const { targetId } = body
      if (!isPositiveInt(targetId)) {
        return NextResponse.json({ error: 'Неверный ID игрока.' }, { status: 400 })
      }

      // Check role hierarchy for unban: Moderator cannot unban if banned by Admin
      const banInfo = await query(
        'SELECT banned_by FROM bans WHERE user_id = $1 AND is_active = TRUE ORDER BY id DESC LIMIT 1',
        [targetId]
      )
      if (banInfo.rowCount > 0) {
        const bannedBy = banInfo.rows[0].banned_by
        const bannerRes = await query('SELECT role FROM users WHERE id = $1', [bannedBy])
        if (
          bannerRes.rowCount > 0 &&
          bannerRes.rows[0].role === 'ADMIN' &&
          user.role === 'MODERATOR'
        ) {
          return NextResponse.json(
            { error: 'Вы не можете разблокировать игрока, заблокированного администратором.' },
            { status: 403 }
          )
        }
      }

      await query(`UPDATE bans SET is_active = FALSE WHERE user_id = $1 AND is_active = TRUE`, [
        targetId,
      ])

      // Audit log
      await query(
        `INSERT INTO audit_logs (user_id, target_user_id, action, details)
         VALUES ($1, $2, $3, $4)`,
        [user.userId, targetId, 'unban_player', JSON.stringify({ ip })]
      )

      return NextResponse.json({ success: true, message: 'Игрок разбанен.' })
    } else if (action === 'update_role') {
      // Only ADMIN can change roles
      if (user.role !== 'ADMIN') {
        return NextResponse.json(
          { error: 'Недостаточно прав для изменения ролей.' },
          { status: 403 }
        )
      }

      const { targetId, newRole, nickname } = body
      if (!isPositiveInt(targetId)) {
        return NextResponse.json({ error: 'Неверный ID игрока.' }, { status: 400 })
      }
      if (!isRole(newRole)) {
        return NextResponse.json(
          { error: `Роль должна быть одной из: ${ROLE_VALUES.join(', ')}.` },
          { status: 400 }
        )
      }
      if (typeof nickname === 'string' && nickname.length > NICKNAME_MAX_LENGTH) {
        return NextResponse.json({ error: 'Слишком длинный никнейм.' }, { status: 400 })
      }

      // Prevent removing your own admin role - that would lock you out of the
      // panel and there is no recovery path short of a DB edit.
      if (targetId === user.userId && newRole !== 'ADMIN') {
        return NextResponse.json(
          { error: 'Нельзя понизить собственную роль администратора.' },
          { status: 400 }
        )
      }

      await query(`UPDATE users SET role = $1 WHERE id = $2`, [newRole, targetId])

      // Audit log
      await query(
        `INSERT INTO audit_logs (user_id, target_user_id, action, details)
         VALUES ($1, $2, $3, $4)`,
        [user.userId, targetId, 'update_role', JSON.stringify({ newRole, ip })]
      )

      return NextResponse.json({ success: true, message: 'Роль обновлена.' })
    }

    return NextResponse.json({ error: 'Неизвестное действие.' }, { status: 400 })
  } catch (error) {
    console.error('Admin API error:', error)
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 })
  }
}
