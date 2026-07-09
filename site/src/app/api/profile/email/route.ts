import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUserOrRefresh, setTokenCookies, verifyPassword } from '@/lib/auth'
import { query } from '@/lib/db'
import { rateLimit } from '@/lib/rate-limiter'
import { getClientIp } from '@/lib/ip'
import { isValidEmail } from '@/lib/validation'
import nodemailer from 'nodemailer'
import crypto from 'crypto'

const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com'
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10)
const SMTP_USER = process.env.SMTP_USER || ''
const SMTP_PASS = process.env.SMTP_PASS || ''
const EMAIL_FROM = process.env.EMAIL_FROM || 'noreply@limyworld.ru'
const WEBSITE_URL = process.env.WEBSITE_URL || 'http://localhost:3000'

const SMTP_TLS_REJECT_UNAUTHORIZED =
  (process.env.SMTP_TLS_REJECT_UNAUTHORIZED ?? 'true').toLowerCase() !== 'false'

function escapeHtml(str: string): string {
  return str.replace(
    /[&<>'"]/g,
    (tag) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;',
      })[tag] || tag
  )
}

export async function PUT(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req)
  if (!user) {
    return NextResponse.json({ error: 'Не авторизован.' }, { status: 401 })
  }

  const response = await handlePut(req, user)
  if (newTokens) {
    setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken)
  }
  return response
}

async function handlePut(req: NextRequest, user: any) {
  const ip = getClientIp(req)
  const limitResult = await rateLimit(`email_change:${user.userId}`, 3, 3600)
  if (!limitResult.success) {
    return NextResponse.json({ error: 'Слишком много попыток. Подождите час.' }, { status: 429 })
  }

  try {
    const { email, password } = await req.json()

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return NextResponse.json({ error: 'Email и пароль обязательны.' }, { status: 400 })
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Неверный формат email.' }, { status: 400 })
    }

    const normalizedEmail = email.toLowerCase()

    // Verify current password
    const userRes = await query('SELECT password_hash FROM users WHERE id = $1', [user.userId])
    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 })
    }
    const isPasswordValid = await verifyPassword(password, userRes.rows[0].password_hash)
    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Неверный пароль.' }, { status: 401 })
    }

    // Check uniqueness
    const existing = await query('SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2', [
      normalizedEmail,
      user.userId,
    ])
    if (existing.rowCount > 0) {
      return NextResponse.json({ error: 'Этот email уже используется.' }, { status: 400 })
    }

    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        user.userId,
        'email_change_initiated',
        ip,
        req.headers.get('user-agent'),
        JSON.stringify({ newEmail: normalizedEmail }),
      ]
    )

    // Generate verification token
    const rawToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')
    const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

    await query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at, pending_email)
       VALUES ($1, $2, $3, $4)`,
      [user.userId, tokenHash, tokenExpires, normalizedEmail]
    )

    const verificationToken = rawToken
    const verificationUrl = `${WEBSITE_URL}/api/auth/verify?token=${verificationToken}`

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
      tls: {
        rejectUnauthorized: SMTP_TLS_REJECT_UNAUTHORIZED,
      },
    })

    const mailOptions = {
      from: EMAIL_FROM,
      to: normalizedEmail,
      subject: 'Подтверждение изменения Email на LIMYWORLD',
      html: `
        <div style="background-color: #050505; color: #ffffff; padding: 40px; font-family: sans-serif; text-align: center; border-radius: 10px;">
          <h1 style="color: #22d3ee; margin-bottom: 20px;">Подтверждение изменения Email</h1>
          <p style="font-size: 16px; color: #a1a1aa; margin-bottom: 30px;">
            Приветствуем, ${escapeHtml(user.nickname || 'игрок')}! Пожалуйста, подтвердите ваш новый email адрес, нажав на кнопку ниже:
          </p>
          <a href="${verificationUrl}" style="background-color: #22d3ee; color: #000000; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block; margin-bottom: 30px;">
            Подтвердить Email
          </a>
          <p style="font-size: 12px; color: #52525b;">
            Ссылка действительна в течение 24 часов. Если вы не меняли email на нашем сайте, просто проигнорируйте это письмо.
          </p>
        </div>
      `,
    }

    const isSmtpConfigured =
      SMTP_USER &&
      SMTP_PASS &&
      SMTP_USER !== 'your-email@gmail.com' &&
      SMTP_PASS !== 'your-app-password'

    if (isSmtpConfigured) {
      await transporter.sendMail(mailOptions)
      return NextResponse.json({
        success: true,
        message: 'Письмо для подтверждения отправлено на новый адрес.',
      })
    } else {
      console.warn(
        '[profile/email] SMTP is not configured. Verification email for user (id=%d, nickname=%s) was NOT sent. Verification URL: %s',
        user.userId,
        user.nickname,
        verificationUrl
      )
      return NextResponse.json({
        success: true,
        message:
          'Запрос на изменение email создан. Письмо для подтверждения будет отправлено после настройки почтового сервера.',
      })
    }
  } catch (error) {
    console.error('Email change error:', error)
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 })
  }
}
