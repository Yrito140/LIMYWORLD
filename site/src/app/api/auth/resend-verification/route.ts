import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getClientIp } from '@/lib/ip';
import { rateLimit } from '@/lib/rate-limiter';
import crypto from 'crypto';
import nodemailer from 'nodemailer';

const WEBSITE_URL = process.env.WEBSITE_URL || 'http://localhost:3000';
const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10);
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const EMAIL_FROM = process.env.EMAIL_FROM || '"LIMYWORLD Support" <noreply@limyworld.ru>';
const SMTP_TLS_REJECT_UNAUTHORIZED = process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  // Rate limit: max 5 resend requests per 15 minutes per IP
  const limitResult = await rateLimit(`resend_verification_ip:${ip}`, 5, 900);
  if (!limitResult.success) {
    return NextResponse.json(
      { error: 'Слишком много запросов. Пожалуйста, подождите 15 минут.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const { target } = body; // target can be email or nickname

    if (!target || typeof target !== 'string') {
      return NextResponse.json({ error: 'Не указан email или никнейм.' }, { status: 400 });
    }

    const trimmedTarget = target.trim();

    // Look up user
    const userRes = await query(
      `SELECT id, nickname, email, email_verified FROM users 
       WHERE LOWER(email) = $1 OR LOWER(nickname) = $2`,
      [trimmedTarget.toLowerCase(), trimmedTarget.toLowerCase()]
    );

    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const user = userRes.rows[0];

    if (user.email_verified) {
      return NextResponse.json({ error: 'Ваша почта уже подтверждена.' }, { status: 400 });
    }

    // Generate new token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
    const tokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Remove older tokens and insert new one
    await query('DELETE FROM email_verifications WHERE user_id = $1', [user.id]);
    await query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, tokenHash, tokenExpires]
    );

    const verificationUrl = `${WEBSITE_URL}/api/auth/verify?token=${verificationToken}`;

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
      tls: {
        rejectUnauthorized: SMTP_TLS_REJECT_UNAUTHORIZED,
      },
    });

    const mailOptions = {
      from: EMAIL_FROM,
      to: user.email,
      subject: 'Подтверждение регистрации на LIMYWORLD',
      html: `
        <div style="background-color: #050505; color: #ffffff; padding: 40px; font-family: sans-serif; text-align: center; border-radius: 10px;">
          <h1 style="color: #22d3ee; margin-bottom: 20px;">Подтверждение почты LIMYWORLD</h1>
          <p style="font-size: 16px; color: #a1a1aa; margin-bottom: 30px;">
            Приветствуем, ${escapeHtml(user.nickname)}! Вы запросили повторную отправку письма для подтверждения почты.
            Пожалуйста, подтвердите вашу регистрацию, нажав на кнопку ниже:
          </p>
          <a href="${verificationUrl}" style="background-color: #22d3ee; color: #000000; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block; margin-bottom: 30px;">
            Подтвердить Email
          </a>
          <p style="font-size: 12px; color: #52525b;">
            Ссылка действительна в течение 24 часов. Если вы не запрашивали это письмо, просто проигнорируйте его.
          </p>
        </div>
      `,
    };

    const isSmtpConfigured =
      SMTP_USER &&
      SMTP_PASS &&
      SMTP_USER !== 'your-email@gmail.com' &&
      SMTP_PASS !== 'your-app-password';

    if (!isSmtpConfigured) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn(
          '[resend-verification] SMTP is not configured. Verification URL: %s',
          verificationUrl
        );
        return NextResponse.json({
          success: true,
          message: 'Режим разработки: токен сгенерирован и залогирован в консоль сервера.',
        });
      }
      return NextResponse.json(
        { error: 'Сервис отправки писем временно недоступен. Пожалуйста, обратитесь в поддержку.' },
        { status: 500 }
      );
    }

    try {
      await transporter.sendMail(mailOptions);
    } catch (mailError) {
      console.error('[resend-verification] SMTP delivery failed:', mailError);
      return NextResponse.json(
        { error: 'Не удалось отправить письмо. Пожалуйста, попробуйте позже.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Письмо для подтверждения почты успешно отправлено.',
    });
  } catch (error) {
    console.error('Resend verification API error:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 });
  }
}
