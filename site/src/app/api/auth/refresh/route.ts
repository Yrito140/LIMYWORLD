import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth';
import { query } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
    if (!user) {
      return NextResponse.json({ error: 'Сессия истекла. Войдите заново.' }, { status: 401 });
    }

    // Load full user details from DB
    const userRes = await query(
      'SELECT nickname, email, role FROM users WHERE id = $1',
      [user.userId]
    );

    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const dbUser = userRes.rows[0];

    const response = NextResponse.json({
      success: true,
      user: {
        nickname: dbUser.nickname,
        email: dbUser.email,
        role: dbUser.role,
      },
    });

    if (newTokens) {
      setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
    }

    return response;
  } catch (error) {
    console.error('Refresh API error:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 });
  }
}
