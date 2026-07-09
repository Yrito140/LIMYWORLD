import jwt, { JwtPayload } from 'jsonwebtoken';
import argon2 from 'argon2';
import crypto from 'crypto';

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
import { query } from './db';
import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from './ip';

let ACCESS_SECRET: string | null = null;
let REFRESH_SECRET: string | null = null;

function requireSecret(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`FATAL: ${name} must be set in the environment.`);
  }
  return value;
}

function isStrongSecret(secret: string): boolean {
  if (!secret) return false;
  const lower = secret.toLowerCase();
  const blacklist = [
    'change_me',
    'changeme',
    'replace_with_long_random_string',
    'replace_with_strong_password',
    'fallback-secure-encryption-key-2026',
    'dev-only-insecure-key-change-me-in-prod',
  ];
  for (const item of blacklist) {
    if (lower.includes(item.toLowerCase())) {
      return false;
    }
  }
  const isHex = /^[0-9a-fA-F]+$/.test(secret);
  if (isHex && secret.length < 64) {
    return false;
  }
  if (secret.length < 32) {
    return false;
  }
  const uniqueChars = new Set(secret).size;
  if (uniqueChars < 8) {
    return false;
  }
  return true;
}

// Enforce strong BACKUP_CODES_PEPPER at startup
const STARTUP_PEPPER = process.env.BACKUP_CODES_PEPPER;
if (!STARTUP_PEPPER) {
  throw new Error('FATAL: BACKUP_CODES_PEPPER must be set in the environment.');
}
if (!isStrongSecret(STARTUP_PEPPER)) {
  throw new Error('FATAL: BACKUP_CODES_PEPPER must be cryptographically strong and not use weak/default values.');
}

// Enforce strong TOTP_ENCRYPTION_KEY at startup
const STARTUP_TOTP_KEY = process.env.TOTP_ENCRYPTION_KEY;
if (!STARTUP_TOTP_KEY) {
  throw new Error('FATAL: TOTP_ENCRYPTION_KEY must be set in the environment.');
}
if (!isStrongSecret(STARTUP_TOTP_KEY)) {
  throw new Error('FATAL: TOTP_ENCRYPTION_KEY must be cryptographically strong and not use weak/default values.');
}

function getSecrets() {
  if (!ACCESS_SECRET || !REFRESH_SECRET) {
    ACCESS_SECRET = requireSecret('JWT_ACCESS_SECRET');
    REFRESH_SECRET = requireSecret('JWT_REFRESH_SECRET');

    if (ACCESS_SECRET === REFRESH_SECRET) {
      throw new Error(
        'FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different values.'
      );
    }

    if (!isStrongSecret(ACCESS_SECRET) || !isStrongSecret(REFRESH_SECRET)) {
      throw new Error(
        'FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be cryptographically strong (e.g. generated via crypto.randomBytes(32).toString("hex")) and not use weak/default values.'
      );
    }
  }
  return { accessSecret: ACCESS_SECRET, refreshSecret: REFRESH_SECRET };
}

export interface UserPayload {
  userId: number;
  nickname: string;
  role: string;
}

export async function hashPassword(password: string): Promise<string> {
  // Hash with Argon2id parameters (m=65536, t=3, p=4) - highly secure
  return await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    // If the hash starts with $2a$ or $2b$, it's BCrypt (LimboAuth hashed it in-game)
    if (hash.startsWith('$2a$') || hash.startsWith('$2b$')) {
      const bcrypt = require('bcryptjs'); // we can dynamic import or require
      return await bcrypt.compare(password, hash);
    }
    // Otherwise verify with Argon2
    return await argon2.verify(hash, password);
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}

export function generateAccessToken(user: UserPayload): string {
  const { accessSecret } = getSecrets();
  return jwt.sign(user, accessSecret, { expiresIn: '15m' });
}

export function generateRefreshToken(user: UserPayload): string {
  const { refreshSecret } = getSecrets();
  return jwt.sign(user, refreshSecret, { expiresIn: '7d' });
}

type AccessPayload = JwtPayload & { userId?: number; nickname?: string; role?: string };

export function verifyAccessToken(token: string): UserPayload | null {
  try {
    const { accessSecret } = getSecrets();
    const payload = jwt.verify(token, accessSecret) as AccessPayload;
    if (typeof payload.userId !== 'number' || typeof payload.nickname !== 'string' || typeof payload.role !== 'string') {
      return null;
    }
    return { userId: payload.userId, nickname: payload.nickname, role: payload.role };
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): UserPayload | null {
  try {
    const { refreshSecret } = getSecrets();
    const payload = jwt.verify(token, refreshSecret) as AccessPayload;
    if (typeof payload.userId !== 'number' || typeof payload.nickname !== 'string' || typeof payload.role !== 'string') {
      return null;
    }
    return { userId: payload.userId, nickname: payload.nickname, role: payload.role };
  } catch {
    return null;
  }
}

export async function createSession(userId: number, refreshToken: string, ip: string, userAgent: string) {
  // Hash token before saving in DB for protection against DB leaks (using fast SHA-256)
  const tokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await query(
    `INSERT INTO user_sessions (user_id, token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, ip, userAgent, expiresAt]
  );
}

export interface RotationResult {
  accessToken: string;
  refreshToken: string;
  user: UserPayload;
}

/**
 * Validate a refresh token, rotate the session, and return fresh tokens.
 *
 * IMPORTANT: This function MUST be called from an explicit refresh endpoint
 * where a `NextResponse` is available to set the new cookies. Calling it from
 * `getAuthenticatedUser` (which has no response) would silently discard the
 * new tokens, leaving the user with an expired access token but a deleted
 * session in the DB - effectively logging them out on every request.
 */
export async function validateSessionAndRotate(
  refreshToken: string,
  ip: string,
  userAgent: string
): Promise<RotationResult | null> {
  // Clean up expired sessions in background
  query('DELETE FROM user_sessions WHERE expires_at < $1', [new Date()]).catch((err) => {
    console.error('[Session Cleanup Error]', err);
  });

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) return null;

  const tokenHash = hashToken(refreshToken);

  // Find session by token_hash directly (O(1) lookup, no Argon2 iteration DoS)
  const res = await query(
    `SELECT s.id, s.token_hash, s.ip_address, s.user_agent, s.expires_at, u.nickname, u.role
     FROM user_sessions s
     JOIN users u ON s.user_id = u.id
     WHERE s.token_hash = $1 AND s.expires_at > $2`,
    [tokenHash, new Date()]
  );

  if (res.rowCount === 0) return null;
  const validSession = res.rows[0];

  // Update old session to expire in 15 seconds instead of immediate deletion.
  // This prevents 401 logouts during concurrent page requests.
  await query(
    `UPDATE user_sessions SET expires_at = $1 WHERE id = $2`,
    [new Date(Date.now() + 15 * 1000), validSession.id]
  );

  // Generate new tokens
  const user: UserPayload = { userId: payload.userId, nickname: validSession.nickname, role: validSession.role };
  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);

  // Save new session
  await createSession(payload.userId, newRefreshToken, ip, userAgent);

  return { accessToken: newAccessToken, refreshToken: newRefreshToken, user };
}

export function setTokenCookies(response: NextResponse, accessToken: string, refreshToken: string) {
  const isSecure = process.env.USE_SECURE_COOKIES === 'true' || process.env.NODE_ENV === 'production';
  
  // Access Token: HttpOnly, SameSite Strict, 15m
  response.cookies.set('access_token', accessToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: 15 * 60, // 15 mins
    path: '/',
  });

  // Refresh Token: HttpOnly, SameSite Strict, 7d
  response.cookies.set('refresh_token', refreshToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60, // 7 days
    path: '/',
  });
}

export function clearTokenCookies(response: NextResponse) {
  response.cookies.delete('access_token');
  response.cookies.delete('refresh_token');
}

/**
 * Return the authenticated user from the request's access token, or `null`
 * if no valid access token is present.
 *
 * Rotation is intentionally NOT performed here. Rotation requires writing new
 * cookies to a response, which this helper does not have access to. Doing
 * rotation silently inside a generic auth helper would either:
 *   1. Mutate a `NextResponse` that the caller never sees (losing the new
 *      tokens), or
 *   2. Delete the current session in the DB while leaving the browser's old
 *      cookies in place, effectively logging the user out.
 *
 * Callers that need to refresh should invoke `validateSessionAndRotate`
 * explicitly from a refresh endpoint where they can attach the result to a
 * `NextResponse.cookies`.
 */
export async function getAuthenticatedUser(req: NextRequest): Promise<UserPayload | null> {
  const accessToken = req.cookies.get('access_token')?.value;
  if (!accessToken) {
    return null;
  }
  return verifyAccessToken(accessToken);
}

export interface AuthResult {
  user: UserPayload | null;
  newTokens?: { accessToken: string; refreshToken: string };
}

export async function getAuthenticatedUserOrRefresh(req: NextRequest): Promise<AuthResult> {
  const accessToken = req.cookies.get('access_token')?.value;
  if (accessToken) {
    const user = verifyAccessToken(accessToken);
    if (user) {
      return { user };
    }
  }

  // Access token expired/missing, check refresh token
  const refreshToken = req.cookies.get('refresh_token')?.value;
  if (refreshToken) {
    const ip = getClientIp(req);
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const rotation = await validateSessionAndRotate(refreshToken, ip, userAgent);
    if (rotation) {
      return {
        user: rotation.user,
        newTokens: {
          accessToken: rotation.accessToken,
          refreshToken: rotation.refreshToken,
        },
      };
    }
  }

  return { user: null };
}

// Re-export so existing call sites keep working if they imported it from auth.
export { getClientIp };
