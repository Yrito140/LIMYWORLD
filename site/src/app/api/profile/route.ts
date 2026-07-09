import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth'
import { query } from '@/lib/db'
import { decrypt } from '@/lib/totp'

export async function GET(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req)
  if (!user) {
    return NextResponse.json({ error: 'Не авторизован.' }, { status: 401 })
  }

  try {
    // Fetch stats and account detail from users table
    const userRes = await query(
      `SELECT nickname, email, uuid, balance, rank, state, playtime, reg_date, login_date, kills, deaths, role, telegram_id, totp_token
       FROM users WHERE id = $1`,
      [user.userId]
    )

    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 })
    }

    const userData = userRes.rows[0]

    // Standard calculations
    const kills = userData.kills || 0
    const deaths = userData.deaths || 0
    const kd = deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2)

    // Format playtime (stored in seconds) to human readable hours
    const playtime = userData.playtime || 0
    const hoursPlayed = Math.floor(playtime / 3600)
    const playtimeFormatted = `${hoursPlayed} ${hoursPlayed === 1 ? 'час' : hoursPlayed > 1 && hoursPlayed < 5 ? 'часа' : 'часов'}`

    // Get registration date and last login as formatted strings
    const regDateStr = new Date(Number(userData.reg_date)).toLocaleDateString('ru-RU')
    const lastLoginStr = userData.login_date
      ? new Date(Number(userData.login_date)).toLocaleDateString('ru-RU')
      : 'Недоступно'

    // Purchases list (no real transactions table exists yet in schema migrations)
    const purchases: any[] = []

    // Achievements calculation
    const achievements = []
    if (kills >= 10)
      achievements.push({ name: 'Воин', description: 'Совершить 10 убийств', unlocked: true })
    if (hoursPlayed >= 10)
      achievements.push({ name: 'Старожил', description: 'Наиграть 10 часов', unlocked: true })
    if (userData.balance >= 1000)
      achievements.push({ name: 'Богач', description: 'Накопить 1000 монет', unlocked: true })

    const response = NextResponse.json({
      success: true,
      profile: {
        nickname: userData.nickname,
        avatar: `https://mc-heads.net/avatar/${userData.nickname}/128`,
        uuid: userData.uuid || 'Не указан',
        balance:
          userData.balance !== null && userData.balance !== undefined
            ? parseFloat(userData.balance)
            : 0.0,
        rank: userData.rank,
        state: userData.state || 'Нет государства',
        playtime: playtimeFormatted,
        joinDate: regDateStr,
        lastLogin: lastLoginStr,
        kills,
        deaths,
        kd,
        achievements,
        purchases,
        role: userData.role,
        telegramId: userData.telegram_id,
        hasTotp: Boolean(
          userData.totp_token && !decrypt(userData.totp_token)?.startsWith('pending:')
        ),
      },
    })

    if (newTokens) {
      setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken)
    }

    return response
  } catch (error) {
    console.error('Profile API error:', error)
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 })
  }
}
