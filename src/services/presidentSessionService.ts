import crypto from 'node:crypto';

const FALLBACK_ADMIN_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_PREFIX = 'ugem_pres.';

function getAdminSigningSecret(): string {
  return process.env['ADMIN_SESSION_SECRET'] || FALLBACK_ADMIN_SECRET;
}

export function hashSecretCode(rawCode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawCode, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifySecretCodeHash(rawCode: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(rawCode, saltHex, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface PresidentTokenPayload {
  adminId: number;
  profileId: number;
  role: 'super_admin';
  tokenVersion: number;
  exp: number;
}

export function signPresidentSessionToken(
  adminId: number,
  profileId: number,
  tokenVersion: number
): string {
  const payload: PresidentTokenPayload = {
    adminId,
    profileId,
    role: 'super_admin',
    tokenVersion,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${TOKEN_PREFIX}${encoded}.${sig}`;
}

export function isPresidentSessionToken(token: string): boolean {
  return token.startsWith(TOKEN_PREFIX);
}

export function verifyPresidentSessionToken(token: string): PresidentTokenPayload | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const body = token.slice(TOKEN_PREFIX.length);
  const parts = body.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAdminSigningSecret())
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as PresidentTokenPayload;

    if (
      decoded.role !== 'super_admin' ||
      !Number.isInteger(decoded.adminId) ||
      !Number.isInteger(decoded.profileId) ||
      !Number.isInteger(decoded.tokenVersion) ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now()
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const attemptBuckets = new Map<string, RateBucket>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;

export function checkPresidentLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const bucket = attemptBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    attemptBuckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetPresidentLoginRateLimit(key: string): void {
  attemptBuckets.delete(key);
}
