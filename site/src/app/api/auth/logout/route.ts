import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { clearTokenCookies, verifyRefreshToken } from '@/lib/auth';
import { getClientIp } from '@/lib/ip';
import argon2 from 'argon2';

export async function POST(req: NextRequest) {
  const refreshToken = req.cookies.get('refresh_token')?.value;
  const ip = getClientIp(req);

  const response = NextResponse.json({ success: true, message: 'Вы успешно вышли из системы.' });
  clearTokenCookies(response);

  if (!refreshToken) {
    return response;
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    if (payload) {
      const crypto = require('crypto');
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await query('DELETE FROM user_sessions WHERE user_id = $1 AND token_hash = $2', [payload.userId, tokenHash]);

      // Log logout event
      await query(
        `INSERT INTO security_logs (user_id, action, ip_address, user_agent)
         VALUES ($1, $2, $3, $4)`,
        [payload.userId, 'logout', ip, req.headers.get('user-agent')]
      );
    }
  } catch (error) {
    console.error('Logout API error:', error);
  }

  return response;
}
