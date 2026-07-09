import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import {
  verifyPassword,
  hashPassword,
  generateAccessToken,
  generateRefreshToken,
  createSession,
  setTokenCookies,
} from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limiter'
import { getClientIp } from '@/lib/ip'
import { findLimboAuthUser } from '@/lib/limboauth'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { verifyTotp, decrypt, encrypt } from '@/lib/totp'
import { redis } from '@/lib/redis'

const MAX_IDENTIFIER_LENGTH = 255
const MAX_PASSWORD_LENGTH = 256
const MAX_2FA_ATTEMPTS = 5
const TWO_FA_LOCKOUT_SECONDS = 300 // 5 minutes

type TwoFaResult = {
  required: boolean
  valid: boolean
  method?: 'telegram' | 'totp'
  error?: string
}

async function check2fa(
  userId: number,
  code: string | undefined,
  preferredMethod?: string
): Promise<TwoFaResult> {
  // Rate limit 2FA attempts per user to prevent brute force
  if (code) {
    const twoFaLimit = await rateLimit(`2fa:${userId}`, MAX_2FA_ATTEMPTS, TWO_FA_LOCKOUT_SECONDS)
    if (!twoFaLimit.success) {
      return {
        required: true,
        valid: false,
        error: `Слишком много попыток ввода кода 2FA. Попробуйте через ${Math.ceil(TWO_FA_LOCKOUT_SECONDS / 60)} минут.`,
      }
    }
  }

  const res = await query(
    'SELECT totp_token, two_factor_enabled, telegram_id FROM users WHERE id = $1',
    [userId]
  )
  if (res.rowCount === 0) return { required: false, valid: true }
  const user = res.rows[0]

  const decryptedToken = user.totp_token ? decrypt(user.totp_token) : null
  if (user.totp_token && !decryptedToken) {
    return {
      required: true,
      valid: false,
      error: 'Ошибка проверки 2FA. Пожалуйста, обратитесь в поддержку.',
    }
  }

  const hasTotp = Boolean(decryptedToken && !decryptedToken.startsWith('pending:'))
  const hasTelegram =
    (user.two_factor_enabled === 1 || user.two_factor_enabled === true) && !!user.telegram_id

  if (!hasTotp && !hasTelegram) {
    return { required: false, valid: true }
  }

  let chosenMethod: 'telegram' | 'totp' = 'totp'
  if (hasTelegram && hasTotp) {
    chosenMethod = preferredMethod === 'totp' ? 'totp' : 'telegram'
  } else if (hasTelegram) {
    chosenMethod = 'telegram'
  }

  if (!code) {
    if (chosenMethod === 'telegram') {
      const recentOtp = await query(
        `SELECT id FROM telegram_otp_codes
         WHERE user_id = $1 AND action = 'login' AND expires_at > $2
         ORDER BY id DESC LIMIT 1`,
        [userId, new Date(Date.now() + 4 * 60 * 1000)]
      )

      if (recentOtp.rowCount > 0) {
        return { required: true, valid: false, method: 'telegram' }
      }

      const otpCode = Math.floor(100000 + Math.random() * 900000).toString()
      const hashedOtp = crypto.createHash('sha256').update(otpCode).digest('hex')
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000)
      await query(
        `INSERT INTO telegram_otp_codes (user_id, code, action, expires_at) VALUES ($1, $2, $3, $4)`,
        [userId, hashedOtp, 'login', expiresAt]
      )

      // Server-side validation of telegram_id before publishing to Redis
      if (!user.telegram_id) {
        return {
          required: true,
          valid: false,
          method: 'telegram',
          error: 'Telegram-аккаунт не привязан к вашему профилю.',
        }
      }
      const dbCheck = await query('SELECT telegram_id FROM users WHERE id = $1', [userId])
      if (
        dbCheck.rowCount === 0 ||
        String(dbCheck.rows[0].telegram_id) !== String(user.telegram_id)
      ) {
        return {
          required: true,
          valid: false,
          method: 'telegram',
          error: 'Ошибка верификации Telegram ID.',
        }
      }

      try {
        await redis.publish(
          'limyworld:bot_messages',
          JSON.stringify({
            telegram_id: user.telegram_id,
            text: `Ваш код для входа на сайт: \`${otpCode}\``,
          })
        )
      } catch (publishError) {
        console.error('[2FA] Failed to publish Telegram OTP:', publishError)
        await query(
          `DELETE FROM telegram_otp_codes WHERE user_id = $1 AND code = $2 AND action = 'login'`,
          [userId, hashedOtp]
        )
        return {
          required: true,
          valid: false,
          method: 'telegram',
          error: 'Не удалось отправить код в Telegram. Попробуйте ещё раз чуть позже.',
        }
      }

      return { required: true, valid: false, method: 'telegram' }
    }

    return { required: true, valid: false, method: 'totp' }
  }

  if (hasTelegram && chosenMethod === 'telegram') {
    const hashedInput = crypto.createHash('sha256').update(code).digest('hex')
    const otpRes = await query(
      `SELECT id FROM telegram_otp_codes WHERE user_id = $1 AND code = $2 AND action = 'login' AND expires_at > $3`,
      [userId, hashedInput, new Date()]
    )
    if (otpRes.rowCount > 0) {
      await query(`DELETE FROM telegram_otp_codes WHERE id = $1`, [otpRes.rows[0].id])
      return { required: true, valid: true }
    }
  }

  if (hasTotp && decryptedToken && chosenMethod === 'totp') {
    let secret = decryptedToken
    let backups: string[] = []
    try {
      if (decryptedToken.startsWith('{')) {
        const parsed = JSON.parse(decryptedToken)
        secret = parsed.secret
        backups = parsed.backups || []
      }
    } catch {}

    const pepper = process.env.BACKUP_CODES_PEPPER || ''
    const hashedInput = crypto.createHmac('sha256', pepper).update(code.toLowerCase()).digest('hex')
    const isBackup = backups.includes(hashedInput)
    if (isBackup) {
      // Remove used backup code from array
      const updatedBackups = backups.filter((c) => c !== hashedInput)
      const updatedPayload = JSON.stringify({ secret, backups: updatedBackups })
      await query('UPDATE users SET totp_token = $1 WHERE id = $2', [
        encrypt(updatedPayload),
        userId,
      ])
      return { required: true, valid: true }
    }

    if (verifyTotp(secret, code)) {
      return { required: true, valid: true }
    }
  }

  return { required: true, valid: false, method: chosenMethod }
}

async function issueSession(
  user: { id: number; nickname: string; email: string; role: string },
  ip: string,
  userAgent: string
): Promise<NextResponse> {
  const payload = { userId: user.id, nickname: user.nickname, role: user.role }
  const accessToken = generateAccessToken(payload)
  const refreshToken = generateRefreshToken(payload)

  await createSession(user.id, refreshToken, ip, userAgent)
  await query(`UPDATE users SET login_ip = $1, login_date = $2 WHERE id = $3`, [
    ip,
    Date.now(),
    user.id,
  ])
  await query(
    `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
     VALUES ($1, $2, $3, $4, $5)`,
    [user.id, 'login_success', ip, userAgent, JSON.stringify({ nickname: user.nickname })]
  )

  const response = NextResponse.json({
    success: true,
    user: { nickname: user.nickname, email: user.email, role: user.role },
  })
  setTokenCookies(response, accessToken, refreshToken)
  return response
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  const userAgent = req.headers.get('user-agent') || 'unknown'

  const limitResult = await rateLimit(`login_ip:${ip}`, 5, 900)
  if (!limitResult.success) {
    return NextResponse.json(
      { error: 'Слишком много попыток входа. Пожалуйста, подождите 15 минут.' },
      { status: 429 }
    )
  }

  try {
    const body = await req.json()

    let identifier: string
    if (typeof body?.identifier === 'string') {
      identifier = body.identifier
    } else if (typeof body?.identifier === 'number' || typeof body?.identifier === 'boolean') {
      identifier = String(body.identifier)
    } else {
      identifier = ''
    }
    identifier = identifier.trim()
    if (identifier.length === 0 || identifier.length > MAX_IDENTIFIER_LENGTH) {
      return NextResponse.json({ error: 'Пожалуйста, заполните все поля.' }, { status: 400 })
    }

    const password = typeof body?.password === 'string' ? body.password : ''
    if (password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
      return NextResponse.json({ error: 'Пожалуйста, заполните все поля.' }, { status: 400 })
    }

    const totpCode: string | undefined =
      typeof body?.totpCode === 'string' ? body.totpCode : undefined
    const identifierLower = identifier.toLowerCase()

    const identLimit = await rateLimit(`login_user:${identifierLower}`, 5, 900)
    if (!identLimit.success) {
      return NextResponse.json(
        { error: 'Слишком много попыток входа. Пожалуйста, подождите 15 минут.' },
        { status: 429 }
      )
    }

    const laUser = await findLimboAuthUser(identifierLower)
    if (laUser?.passwordHash && (await bcrypt.compare(password, laUser.passwordHash))) {
      const siteUserRes = await query(
        `SELECT id, nickname, email, password_hash, email_verified, role,
                (SELECT is_active FROM bans WHERE user_id = users.id AND is_active = TRUE AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP) ORDER BY id DESC LIMIT 1) AS banned
         FROM users WHERE LOWER(nickname) = $1`,
        [identifierLower]
      )
      let siteUser = siteUserRes.rows[0]

      if (siteUser?.banned === true) {
        return NextResponse.json({ error: 'Ваш аккаунт заблокирован на сервере.' }, { status: 403 })
      }

      if (siteUser) {
        if (
          siteUser.password_hash &&
          (siteUser.password_hash.startsWith('$2a$') || siteUser.password_hash.startsWith('$2b$'))
        ) {
          const argonHash = await hashPassword(password)
          await query('UPDATE users SET password_hash = $1 WHERE id = $2', [argonHash, siteUser.id])
        }
        if (!siteUser.email_verified && !siteUser.email.endsWith('@placeholder.local')) {
          return NextResponse.json(
            { error: 'Пожалуйста, подтвердите вашу почту перед входом в систему.' },
            { status: 403 }
          )
        }
      } else {
        const argonHash = await hashPassword(password)
        const insertRes = await query(
          `INSERT INTO users (nickname, email, password_hash, uuid, email_verified, role, balance, reg_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, nickname, email, email_verified, role`,
          [
            laUser.nickname,
            `${laUser.nickname}@placeholder.local`,
            argonHash,
            laUser.uuid,
            false,
            'USER',
            0,
            laUser.regDate || Date.now(),
          ]
        )
        siteUser = insertRes.rows[0]
      }

      const twoFa = await check2fa(siteUser.id, totpCode, body?.preferredMethod)
      if (twoFa.required && !twoFa.valid) {
        return NextResponse.json(
          {
            requires2fa: true,
            method: twoFa.method,
            error:
              twoFa.error ??
              (twoFa.method === 'telegram'
                ? 'Код отправлен в Telegram-бота @limyworld_bot. Введите его ниже:'
                : 'Введите код 2FA (Google Auth).'),
          },
          { status: 403 }
        )
      }

      return await issueSession(siteUser, ip, userAgent)
    }

    const userRes = await query(
      `SELECT u.id, u.nickname, u.email, u.password_hash, u.email_verified, u.role,
              (SELECT is_active FROM bans WHERE user_id = u.id AND is_active = TRUE AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP) ORDER BY id DESC LIMIT 1) AS banned
       FROM users u
       WHERE LOWER(u.nickname) = $1 OR LOWER(u.email) = $1`,
      [identifierLower]
    )

    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Неверный логин или пароль.' }, { status: 401 })
    }

    const user = userRes.rows[0]
    if (user.banned === true) {
      return NextResponse.json({ error: 'Ваш аккаунт заблокирован на сервере.' }, { status: 403 })
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      await query(
        `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
         VALUES ($1, $2, $3, $4, $5)`,
        [user.id, 'login_failed', ip, userAgent, JSON.stringify({ identifier: identifierLower })]
      )
      return NextResponse.json({ error: 'Неверный логин или пароль.' }, { status: 401 })
    }

    if (user.password_hash.startsWith('$2a$') || user.password_hash.startsWith('$2b$')) {
      const argonHash = await hashPassword(password)
      await query('UPDATE users SET password_hash = $1 WHERE id = $2', [argonHash, user.id])
      user.password_hash = argonHash
    }

    if (!user.email_verified && !user.email.endsWith('@placeholder.local')) {
      return NextResponse.json(
        { error: 'Пожалуйста, подтвердите вашу почту перед входом в систему.' },
        { status: 403 }
      )
    }

    const twoFa = await check2fa(user.id, totpCode, body?.preferredMethod)
    if (twoFa.required && !twoFa.valid) {
      return NextResponse.json(
        {
          requires2fa: true,
          method: twoFa.method,
          error:
            twoFa.error ??
            (twoFa.method === 'telegram'
              ? 'Код отправлен в Telegram-бота @limyworld_bot. Введите его ниже:'
              : 'Введите код 2FA (Google Auth).'),
        },
        { status: 403 }
      )
    }

    return await issueSession(user, ip, userAgent)
  } catch (error) {
    console.error(
      'Login API error:',
      error instanceof Error ? { message: error.message, stack: error.stack } : error
    )
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 })
  }
}
