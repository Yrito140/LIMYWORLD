import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserOrRefresh, setTokenCookies, verifyPassword, hashPassword } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limiter';
import { getClientIp } from '@/lib/ip';

export async function PUT(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
  if (!user) {
    return NextResponse.json({ error: 'Не авторизован.' }, { status: 401 });
  }

  const response = await handlePut(req, user);
  if (newTokens) {
    setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
  }
  return response;
}

async function handlePut(req: NextRequest, user: any) {

  const ip = getClientIp(req);
  const limitResult = await rateLimit(`password_change:${user.userId}`, 3, 3600);
  if (!limitResult.success) {
    return NextResponse.json(
      { error: 'Слишком много попыток. Подождите час.' },
      { status: 429 }
    );
  }

  try {
    const { currentPassword, newPassword } = await req.json();

    if (!currentPassword || !newPassword ||
        typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return NextResponse.json({ error: 'Заполните все поля.' }, { status: 400 });
    }

    if (newPassword.length < 8) {
      return NextResponse.json({ error: 'Пароль должен быть не менее 8 символов.' }, { status: 400 });
    }

    const hasLetter = /[a-zA-Z]/.test(newPassword);
    const hasNumber = /[0-9]/.test(newPassword);
    if (!hasLetter || !hasNumber) {
      return NextResponse.json({ error: 'Пароль должен содержать букву и цифру.' }, { status: 400 });
    }

    // Load current hash
    const userRes = await query(
      'SELECT password_hash FROM users WHERE id = $1',
      [user.userId]
    );
    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const currentHash = userRes.rows[0].password_hash;
    const matches = await verifyPassword(currentPassword, currentHash);
    if (!matches) {
      await query(
        `INSERT INTO security_logs (user_id, action, ip_address, user_agent)
         VALUES ($1, $2, $3, $4)`,
        [user.userId, 'password_change_failed', ip, req.headers.get('user-agent')]
      );
      return NextResponse.json({ error: 'Текущий пароль неверный.' }, { status: 401 });
    }

    const newHash = await hashPassword(newPassword);
    await query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [newHash, user.userId]
    );

    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4)`,
      [user.userId, 'password_changed', ip, req.headers.get('user-agent')]
    );

    return NextResponse.json({ success: true, message: 'Пароль успешно изменён.' });
  } catch (error) {
    console.error('Password change error:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 });
  }
}
