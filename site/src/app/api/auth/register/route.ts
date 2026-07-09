import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { hashPassword } from '@/lib/auth'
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

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)

  const limitResult = await rateLimit(`register:${ip}`, 3, 3600)
  if (!limitResult.success) {
    return NextResponse.json(
      { error: 'Слишком много попыток регистрации. Пожалуйста, попробуйте через час.' },
      { status: 429 }
    )
  }

  try {
    const { nickname, email, password, confirmPassword } = await req.json()

    if (!nickname || !email || !password || !confirmPassword) {
      return NextResponse.json({ error: 'Пожалуйста, заполните все поля.' }, { status: 400 })
    }

    if (
      typeof nickname !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      return NextResponse.json({ error: 'Пожалуйста, заполните все поля.' }, { status: 400 })
    }

    if (password !== confirmPassword) {
      return NextResponse.json({ error: 'Пароли не совпадают.' }, { status: 400 })
    }

    const nicknameRegex = /^[A-Za-z0-9_]{3,16}$/
    if (!nicknameRegex.test(nickname)) {
      return NextResponse.json(
        {
          error:
            'Никнейм должен быть от 3 до 16 символов и содержать только латинские буквы, цифры и символ подчеркивания.',
        },
        { status: 400 }
      )
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: 'Неверный формат email адреса.' }, { status: 400 })
    }
    const normalizedEmail = email.toLowerCase()

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Пароль должен быть не менее 8 символов.' },
        { status: 400 }
      )
    }
    const hasLetter = /[a-zA-Z]/.test(password)
    const hasNumber = /[0-9]/.test(password)
    if (!hasLetter || !hasNumber) {
      return NextResponse.json(
        { error: 'Пароль должен содержать как минимум одну букву и одну цифру.' },
        { status: 400 }
      )
    }

    const userCheck = await query(
      'SELECT id FROM users WHERE LOWER(nickname) = LOWER($1) OR LOWER(email) = LOWER($2)',
      [nickname, normalizedEmail]
    )

    if (userCheck.rowCount > 0) {
      return NextResponse.json(
        { error: 'Никнейм или Email уже зарегистрированы.' },
        { status: 400 }
      )
    }

    const hashed = await hashPassword(password)
    const offlineUuidBytes = crypto
      .createHash('md5')
      .update('OfflinePlayer:' + nickname)
      .digest()
    offlineUuidBytes[6] = (offlineUuidBytes[6] & 0x0f) | 0x30
    offlineUuidBytes[8] = (offlineUuidBytes[8] & 0x3f) | 0x80
    const uuid = [
      offlineUuidBytes.subarray(0, 4).toString('hex'),
      offlineUuidBytes.subarray(4, 6).toString('hex'),
      offlineUuidBytes.subarray(6, 8).toString('hex'),
      offlineUuidBytes.subarray(8, 10).toString('hex'),
      offlineUuidBytes.subarray(10, 16).toString('hex'),
    ].join('-')
    const regDate = Date.now()

    const insertResult = await query(
      `INSERT INTO users (nickname, email, password_hash, reg_date, registration_ip, uuid)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [nickname, normalizedEmail, hashed, regDate, ip, uuid]
    )
    const userId = insertResult.rows[0].id

    const verificationToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex')
    const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000)

    await query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, tokenExpires]
    )

    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        userId,
        'register_initiated',
        ip,
        req.headers.get('user-agent'),
        JSON.stringify({ email: normalizedEmail }),
      ]
    )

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
      subject: 'Подтверждение регистрации на LIMYWORLD',
      html: `
        <div style="background-color: #050505; color: #ffffff; padding: 40px; font-family: sans-serif; text-align: center; border-radius: 10px;">
          <h1 style="color: #22d3ee; margin-bottom: 20px;">Добро пожаловать в LIMYWORLD!</h1>
          <p style="font-size: 16px; color: #a1a1aa; margin-bottom: 30px;">
            Приветствуем, ${escapeHtml(nickname)}! Пожалуйста, подтвердите вашу регистрацию, нажав на кнопку ниже:
          </p>
          <a href="${verificationUrl}" style="background-color: #22d3ee; color: #000000; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block; margin-bottom: 30px;">
            Подтвердить Email
          </a>
          <p style="font-size: 12px; color: #52525b;">
            Ссылка действительна в течение 24 часов. Если вы не регистрировались на нашем сайте, просто проигнорируйте это письмо.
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
      try {
        await transporter.sendMail(mailOptions)
      } catch (mailError) {
        console.error('[register] SMTP delivery failed, rolling back registration:', mailError)
        // Rollback inserted data
        await query('DELETE FROM email_verifications WHERE user_id = $1', [userId])
        await query('DELETE FROM security_logs WHERE user_id = $1', [userId])
        await query('DELETE FROM users WHERE id = $1', [userId])
        return NextResponse.json(
          { error: 'Не удалось отправить письмо для подтверждения. Пожалуйста, попробуйте позже.' },
          { status: 500 }
        )
      }
      return NextResponse.json({
        success: true,
        message: 'Письмо для подтверждения регистрации отправлено на ваш email.',
      })
    }

    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        '[register] SMTP is not configured. Verification email for new user (id=%d, nickname=%s) was NOT sent. Verification URL: %s',
        userId,
        nickname,
        verificationUrl
      )
    }
    return NextResponse.json({
      success: true,
      message:
        'Регистрация прошла успешно. Письмо для подтверждения будет отправлено после настройки почтового сервера.',
    })
  } catch (error: any) {
    if (
      error.code === '23505' ||
      error.code === 'SQLITE_CONSTRAINT' ||
      (error.message && error.message.includes('UNIQUE constraint failed'))
    ) {
      return NextResponse.json(
        { error: 'Никнейм или Email уже зарегистрированы.' },
        { status: 400 }
      )
    }
    console.error('Registration API error:', error)
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 })
  }
}
