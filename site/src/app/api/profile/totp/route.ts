import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserOrRefresh, setTokenCookies, verifyPassword } from '@/lib/auth';
import { query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limiter';
import { getClientIp } from '@/lib/ip';
import crypto from 'crypto';
import { verifyTotp, encrypt, decrypt } from '@/lib/totp';

/**
 * POST - Generate TOTP secret and return it (user must verify before activation).
 * PUT  - Verify TOTP code and activate 2FA.
 * DELETE - Disable 2FA (requires password confirmation).
 */

function generateBase32Secret(length = 20): string {
  const bytes = crypto.randomBytes(length);
  const base32chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let result = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += base32chars[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    result += base32chars[(value << (5 - bits)) & 31];
  }
  return result.substring(0, 32);
}

export async function POST(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
  if (!user) {
    return NextResponse.json({ error: 'Не авторизован.' }, { status: 401 });
  }

  const response = await handlePost(user);
  if (newTokens) {
    setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
  }
  return response;
}

async function handlePost(user: any) {
  const limitResult = await rateLimit(`totp_setup:${user.userId}`, 5, 3600);
  if (!limitResult.success) {
    return NextResponse.json({ error: 'Слишком много попыток.' }, { status: 429 });
  }

  try {
    const userRes = await query('SELECT totp_token FROM users WHERE id = $1', [user.userId]);
    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const totpToken = userRes.rows[0].totp_token ? decrypt(userRes.rows[0].totp_token) : null;
    if (totpToken && !totpToken.startsWith('pending:')) {
      return NextResponse.json({ error: '2FA уже включена.' }, { status: 400 });
    }

    const secret = generateBase32Secret();
    const otpauthUri = `otpauth://totp/LIMYWORLD:${encodeURIComponent(user.nickname)}?secret=${secret}&issuer=LIMYWORLD&digits=6&period=30`;
    const qrCodeUrl = `https://chart.googleapis.com/chart?chs=200x200&chld=M|0&cht=qr&chl=${encodeURIComponent(otpauthUri)}`;

    await query('UPDATE users SET totp_token = $1 WHERE id = $2', [encrypt(`pending:${secret}`), user.userId]);

    return NextResponse.json({
      success: true,
      secret,
      otpauthUri,
      qrCodeUrl,
      message: 'Отсканируйте QR-код или введите ключ в приложение аутентификации.',
    });
  } catch (error) {
    console.error('TOTP setup error:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 });
  }
}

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
  const limitResult = await rateLimit(`totp_verify:${user.userId}`, 10, 900);
  if (!limitResult.success) {
    return NextResponse.json({ error: 'Слишком много попыток.' }, { status: 429 });
  }

  try {
    const { code } = await req.json();
    if (!code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Введите код подтверждения.' }, { status: 400 });
    }

    const userRes = await query('SELECT totp_token FROM users WHERE id = $1', [user.userId]);
    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const storedEncrypted = userRes.rows[0].totp_token;
    const stored = storedEncrypted ? decrypt(storedEncrypted) : null;
    if (!stored || !stored.startsWith('pending:')) {
      return NextResponse.json({ error: '2FA не была инициирована.' }, { status: 400 });
    }

    const secret = stored.replace('pending:', '');
    if (!verifyTotp(secret, code)) {
      return NextResponse.json({ error: 'Неверный код. Попробуйте снова.' }, { status: 400 });
    }

    // Generate 8 hex backup codes of length 8
    const backupCodes: string[] = [];
    for (let i = 0; i < 8; i++) {
      backupCodes.push(crypto.randomBytes(4).toString('hex'));
    }

    const pepper = process.env.BACKUP_CODES_PEPPER || '';
    const hashedBackups = backupCodes.map(c =>
      crypto.createHmac('sha256', pepper).update(c.toLowerCase()).digest('hex')
    );

    // Store in JSON object: { secret: string, backups: string[] }
    const payload = JSON.stringify({ secret, backups: hashedBackups });
    await query('UPDATE users SET totp_token = $1 WHERE id = $2', [encrypt(payload), user.userId]);

    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4)`,
      [user.userId, '2fa_enabled', getClientIp(req), req.headers.get('user-agent')]
    );

    return NextResponse.json({
      success: true,
      message: '2FA успешно активирована!',
      backups: backupCodes,
    });
  } catch (error) {
    console.error('TOTP verify error:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, newTokens } = await getAuthenticatedUserOrRefresh(req);
  if (!user) {
    return NextResponse.json({ error: 'Не авторизован.' }, { status: 401 });
  }

  const response = await handleDelete(req, user);
  if (newTokens) {
    setTokenCookies(response, newTokens.accessToken, newTokens.refreshToken);
  }
  return response;
}

async function handleDelete(req: NextRequest, user: any) {
  try {
    const { password, code } = await req.json();
    if (!password || typeof password !== 'string' || !code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Введите пароль и код 2FA для подтверждения.' }, { status: 400 });
    }

    const userRes = await query('SELECT password_hash, totp_token FROM users WHERE id = $1', [user.userId]);
    if (userRes.rowCount === 0) {
      return NextResponse.json({ error: 'Пользователь не найден.' }, { status: 404 });
    }

    const totpTokenStr = userRes.rows[0].totp_token ? decrypt(userRes.rows[0].totp_token) : null;
    if (!totpTokenStr || totpTokenStr.startsWith('pending:')) {
      return NextResponse.json({ error: '2FA не активирована.' }, { status: 400 });
    }

    const matches = await verifyPassword(password, userRes.rows[0].password_hash);
    if (!matches) {
      return NextResponse.json({ error: 'Неверный пароль.' }, { status: 401 });
    }

    // Verify TOTP code before disabling
    let secret = totpTokenStr;
    let backups: string[] = [];
    try {
      const parsed = JSON.parse(totpTokenStr);
      secret = parsed.secret;
      backups = parsed.backups || [];
    } catch {}

    const pepper = process.env.BACKUP_CODES_PEPPER || '';
    const hashedInput = crypto.createHmac('sha256', pepper).update(code.toLowerCase()).digest('hex');
    const isBackupUsed = backups.includes(hashedInput);
    if (!verifyTotp(secret, code) && !isBackupUsed) {
      return NextResponse.json({ error: 'Неверный код 2FA.' }, { status: 400 });
    }

    await query('UPDATE users SET totp_token = NULL WHERE id = $1', [user.userId]);
    await query(
      `INSERT INTO security_logs (user_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4)`,
      [user.userId, '2fa_disabled', getClientIp(req), req.headers.get('user-agent')]
    );

    return NextResponse.json({ success: true, message: '2FA отключена.' });
  } catch (error) {
    console.error('TOTP disable error:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера.' }, { status: 500 });
  }
}
