import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getAuthenticatedUserOrRefresh, setTokenCookies } from '@/lib/auth';
import crypto from 'crypto';

export async function GET(req: NextRequest) {
  try {
    const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
    if (!user) {
      return NextResponse.json({ error: 'Не авторизован' }, { status: 401 });
    }

    // Generate token
    const token = crypto.randomBytes(16).toString('hex');
    
    // Insert into db (expires in 10 minutes)
    await query(
      `INSERT INTO telegram_link_tokens (token, user_id, expires_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP + INTERVAL '10 minutes')`,
      [token, user.userId]
    );

    const link = `https://t.me/limyworld_bot?start=${token}`;
    
    const response = NextResponse.json({ link });
    if (newTokens) {
      setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
    }
    return response;
  } catch (error) {
    console.error('Error generating telegram link:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}
