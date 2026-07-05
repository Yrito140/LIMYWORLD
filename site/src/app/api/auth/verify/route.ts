import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getClientIp } from '@/lib/ip';
import { rateLimit } from '@/lib/rate-limiter';
import crypto from 'crypto';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get('token');
  const ip = getClientIp(req);

  // Rate limit verification attempts: 10 requests per 15 minutes per IP.
  // Prevents token-guessing abuse while tolerating legitimate retries
  // (e.g. user re-clicking the confirmation email from a different device).
  const limitResult = await rateLimit(`verify_ip:${ip}`, 10, 900);
  if (!limitResult.success) {
    return NextResponse.json(
      { error: 'Слишком много попыток подтверждения. Пожалуйста, подождите 15 минут.' },
      { status: 429 }
    );
  }

  if (!token) {
    return NextResponse.json({ error: 'Токен подтверждения не указан.' }, { status: 400 });
  }

  try {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Find verification token
    const verificationRes = await query(
      `SELECT v.id, v.user_id, v.expires_at, u.nickname
       FROM email_verifications v
       JOIN users u ON v.user_id = u.id
       WHERE v.token_hash = $1`,
      [tokenHash]
    );

    if (verificationRes.rowCount === 0) {
      return NextResponse.json({ error: 'Неверный или просроченный токен.' }, { status: 400 });
    }

    const verification = verificationRes.rows[0];

    // Check expiration
    if (new Date() > new Date(verification.expires_at)) {
      await query('DELETE FROM email_verifications WHERE id = $1', [verification.id]);
      return NextResponse.json({ error: 'Срок действия токена истек.' }, { status: 400 });
    }

    // Update user status
    await query(
      'UPDATE users SET email_verified = TRUE WHERE id = $1',
      [verification.user_id]
    );

    // Delete verification token
    await query('DELETE FROM email_verifications WHERE id = $1', [verification.id]);

    // Log security audit
    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [verification.user_id, 'email_verified', ip, req.headers.get('user-agent'), JSON.stringify({ nickname: verification.nickname })]
    );

    // Redirect to login page with a success message
    const response = NextResponse.redirect(new URL('/login?verified=true', req.url));
    return response;

  } catch (error) {
    console.error('Email verification API error:', error);
    return NextResponse.json({ error: 'Произошла внутренняя ошибка сервера.' }, { status: 500 });
  }
}
