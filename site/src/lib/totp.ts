import crypto from 'crypto';

/**
 * TOTP verification (RFC 6238)
 * Time-based, SHA-1, 6 digits, 30s window.
 */
const usedCodes = new Map<string, number>();

function isCodeUsed(secret: string, code: string, counter: number): boolean {
  const key = `${crypto.createHash('sha256').update(secret).digest('hex')}:${counter}:${code}`;
  const now = Date.now();
  
  // Clean up old entries
  for (const [k, exp] of usedCodes.entries()) {
    if (now > exp) {
      usedCodes.delete(k);
    }
  }

  if (usedCodes.has(key)) {
    return true;
  }
  
  usedCodes.set(key, now + 180000); // 3 minutes expiration
  return false;
}

export function verifyTotp(secret: string, code: string, window = 1): boolean {
  if (!/^\d{6}$/.test(code)) return false;

  const base32chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  
  for (const char of secret.toUpperCase()) {
    const idx = base32chars.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  
  if (bytes.length === 0) return false;
  const keyBuffer = Buffer.from(bytes);
  const now = Math.floor(Date.now() / 1000);
  
  for (let i = -window; i <= window; i++) {
    const counter = Math.floor((now + i * 30) / 30);
    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeUInt32BE(0, 0);
    counterBuffer.writeUInt32BE(counter, 4);

    const hmac = crypto.createHmac('sha1', keyBuffer).update(counterBuffer).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const otp = ((hmac[offset] & 0x7f) << 24 |
                 (hmac[offset + 1] & 0xff) << 16 |
                 (hmac[offset + 2] & 0xff) << 8 |
                 (hmac[offset + 3] & 0xff)) % 1000000;

    const otpStr = otp.toString().padStart(6, '0');
    if (crypto.timingSafeEqual(Buffer.from(otpStr), Buffer.from(code))) {
      if (isCodeUsed(secret, code, counter)) {
        return false;
      }
      return true;
    }
  }
  
  return false;
}

const ALGORITHM = 'aes-256-cbc';
const getEncryptionKey = () => {
  const secret = process.env.JWT_ACCESS_SECRET || 'fallback-secure-encryption-key-2026';
  return crypto.createHash('sha256').update(secret).digest();
};

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

export function decrypt(text: string): string | null {
  if (!text) return null;
  if (!text.includes(':')) return null; // Reject unencrypted tokens
  try {
    const [ivHex, encryptedHex] = text.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (e) {
    console.error('[MFA] Decryption failed:', e);
    return null;
  }
}
