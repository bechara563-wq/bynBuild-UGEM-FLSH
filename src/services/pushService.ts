import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import dotenv from 'dotenv';
import { and, eq } from 'drizzle-orm';
import * as webpushNs from 'web-push';
import { db } from '../db/index.ts';
import { pushSubscriptions } from '../db/schema.ts';

const webpush = (
  (webpushNs as unknown as { default?: typeof webpushNs }).default ?? webpushNs
) as typeof webpushNs;

export type VapidErrorCode = 'VAPID_CONFIG_MISSING' | 'VAPID_CONFIG_INVALID';

export class VapidConfigurationError extends Error {
  readonly code: VapidErrorCode;
  readonly statusCode: number;

  constructor(message: string, code: VapidErrorCode = 'VAPID_CONFIG_INVALID') {
    super(message);
    this.name = 'VapidConfigurationError';
    this.code = code;
    this.statusCode = 503;
  }
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  dedupeKey?: string;
  allowDuplicates?: boolean;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  expiredDeactivated: number;
  deduplicated?: boolean;
}

const DEFAULT_DEDUPE_TTL_MS = 15 * 60 * 1000;
const SHORT_CONTENT_DEDUPE_TTL_MS = 15 * 1000;
const MAX_RETRY_ATTEMPTS = 3; // 1 initial attempt + up to 2 retries on transient errors

let cachedVapid: VapidConfig | null = null;
let initPromise: Promise<VapidConfig> | null = null;

// In-memory idempotency cache + in-flight coalescing to prevent duplicate pushes
const recentPushDispatches = new Map<string, number>();
const inFlightPushDispatches = new Map<string, Promise<PushSendResult>>();

function pruneDedupeCache(now: number) {
  if (recentPushDispatches.size < 500) return;
  for (const [key, expiresAt] of recentPushDispatches.entries()) {
    if (expiresAt <= now) {
      recentPushDispatches.delete(key);
    }
  }
}

export function resetVapidConfigCacheForTesting() {
  cachedVapid = null;
  initPromise = null;
}

export function resetPushDedupeCacheForTesting() {
  recentPushDispatches.clear();
  inFlightPushDispatches.clear();
}

function normalizeSubject(rawSubject?: string | null): string {
  const trimmed = String(rawSubject || '').trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.includes('@') && !trimmed.startsWith('mailto:') && !trimmed.startsWith('http')) {
    return `mailto:${trimmed}`;
  }
  return trimmed;
}

function isValidVapidSubject(subject: string): boolean {
  if (!subject) return false;
  try {
    const parsed = new URL(subject);
    return parsed.protocol === 'mailto:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function decodeBase64Flexible(raw: string): Buffer {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return Buffer.alloc(0);
  const base64urlPattern = /^[A-Za-z0-9_-]+={0,2}$/;
  const base64StdPattern = /^[A-Za-z0-9+/]+={0,2}$/;
  if (base64urlPattern.test(cleaned)) {
    return Buffer.from(cleaned.replace(/=+$/, ''), 'base64url');
  }
  if (base64StdPattern.test(cleaned)) {
    return Buffer.from(cleaned, 'base64');
  }
  return Buffer.alloc(0);
}

export function validateVapidPair(input: {
  publicKey?: string | null;
  privateKey?: string | null;
  subject?: string | null;
}): VapidConfig {
  const publicKey = String(input.publicKey || '').trim();
  const privateKey = String(input.privateKey || '').trim();
  const subject = normalizeSubject(input.subject);

  if (!publicKey || !privateKey || !subject) {
    throw new VapidConfigurationError(
      'إعدادات مفاتيح الإشعارات الفورية (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT) غير مكتملة على الخادم.',
      'VAPID_CONFIG_MISSING'
    );
  }

  if (!isValidVapidSubject(subject)) {
    throw new VapidConfigurationError(
      'صيغة VAPID_SUBJECT غير صالحة؛ يجب أن تبدأ بـ mailto: أو https://.',
      'VAPID_CONFIG_INVALID'
    );
  }

  const pubBuf = decodeBase64Flexible(publicKey);
  const privBuf = decodeBase64Flexible(privateKey);

  if (pubBuf.length !== 65 || pubBuf[0] !== 0x04) {
    throw new VapidConfigurationError(
      'مفتاح VAPID_PUBLIC_KEY غير صالح (يجب أن يكون مفتاح P-256 غير مضغوط بطول 65 بايت).',
      'VAPID_CONFIG_INVALID'
    );
  }

  if (privBuf.length !== 32) {
    throw new VapidConfigurationError(
      'مفتاح VAPID_PRIVATE_KEY غير صالح (يجب أن يكون بطول 32 بايت).',
      'VAPID_CONFIG_INVALID'
    );
  }

  try {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.setPrivateKey(privBuf);
    const derivedPubBuf = ecdh.getPublicKey(null, 'uncompressed');
    if (derivedPubBuf.length !== pubBuf.length || !crypto.timingSafeEqual(derivedPubBuf, pubBuf)) {
      throw new VapidConfigurationError(
        'مفتاح VAPID_PUBLIC_KEY لا يطابق مفتاح VAPID_PRIVATE_KEY المضبوط على الخادم.',
        'VAPID_CONFIG_INVALID'
      );
    }
  } catch (err) {
    if (err instanceof VapidConfigurationError) {
      throw err;
    }
    throw new VapidConfigurationError(
      'تعذر التحقق من صلاحية زوج مفاتيح VAPID.',
      'VAPID_CONFIG_INVALID'
    );
  }

  const canonicalPublicKey = pubBuf.toString('base64url');
  const canonicalPrivateKey = privBuf.toString('base64url');

  try {
    webpush.setVapidDetails(subject, canonicalPublicKey, canonicalPrivateKey);
  } catch {
    throw new VapidConfigurationError(
      'تعذر تهيئة خدمة Web Push بمفاتيح VAPID الحالية.',
      'VAPID_CONFIG_INVALID'
    );
  }

  return {
    publicKey: canonicalPublicKey,
    privateKey: canonicalPrivateKey,
    subject,
  };
}

function readLocalDotEnvFile(): Record<string, string> | null {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) {
      return null;
    }
    return dotenv.parse(fs.readFileSync(envPath, 'utf8'));
  } catch {
    return null;
  }
}

export async function getOrInitVapidConfig(): Promise<VapidConfig> {
  if (cachedVapid) {
    return cachedVapid;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const envAttempt = {
      publicKey: process.env['VAPID_PUBLIC_KEY'],
      privateKey: process.env['VAPID_PRIVATE_KEY'],
      subject: process.env['VAPID_SUBJECT'],
    };

    try {
      const cfg = validateVapidPair(envAttempt);
      cachedVapid = cfg;
      return cfg;
    } catch (primaryError) {
      // In non-production dev environments, allow a valid local .env file to resolve missing or malformed inherited secrets
      if (process.env['NODE_ENV'] !== 'production') {
        const localEnv = readLocalDotEnvFile();
        if (localEnv) {
          const fallbackCfg = validateVapidPair({
            publicKey: localEnv['VAPID_PUBLIC_KEY'] ?? envAttempt.publicKey,
            privateKey: localEnv['VAPID_PRIVATE_KEY'] ?? envAttempt.privateKey,
            subject: localEnv['VAPID_SUBJECT'] ?? envAttempt.subject,
          });
          cachedVapid = fallbackCfg;
          return fallbackCfg;
        }
      }
      throw primaryError;
    }
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

export async function getVapidPublicKey(): Promise<string> {
  const cfg = await getOrInitVapidConfig();
  return cfg.publicKey;
}

export async function getSafeVapidStatus(): Promise<{
  configured: boolean;
  publicKey?: string;
  subject?: string;
  errorCode?: VapidErrorCode;
  errorMessage?: string;
}> {
  try {
    const cfg = await getOrInitVapidConfig();
    return {
      configured: true,
      publicKey: cfg.publicKey,
      subject: cfg.subject,
    };
  } catch (err) {
    if (err instanceof VapidConfigurationError) {
      return {
        configured: false,
        errorCode: err.code,
        errorMessage: err.message,
      };
    }
    return {
      configured: false,
      errorCode: 'VAPID_CONFIG_INVALID',
      errorMessage: 'تعذر التحقق من إعدادات الإشعارات الفورية على الخادم.',
    };
  }
}

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === 'ip6-localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipType = net.isIP(lower);
  if (ipType === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  } else if (ipType === 6) {
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export function validatePushSubscriptionInput(input: {
  endpoint: unknown;
  p256dh: unknown;
  auth: unknown;
}):
  | { valid: true; endpoint: string; p256dh: string; auth: string }
  | { valid: false; error: string } {
  const endpoint = String(input.endpoint || '').trim();
  const p256dh = String(input.p256dh || '').trim();
  const auth = String(input.auth || '').trim();

  if (!endpoint || endpoint.length > 2048 || !p256dh || !auth) {
    return { valid: false, error: 'بيانات اشتراك الإشعارات الفورية غير مكتملة.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpoint);
  } catch {
    return { valid: false, error: 'رابط استقبال الإشعارات (Endpoint) غير صالح.' };
  }

  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password || isDisallowedHost(parsedUrl.hostname)) {
    return { valid: false, error: 'رابط استقبال الإشعارات يجب أن يكون HTTPS عاماً وموثوقاً.' };
  }

  const p256dhBuf = decodeBase64Flexible(p256dh);
  if (p256dhBuf.length !== 65 || p256dhBuf[0] !== 0x04) {
    return { valid: false, error: 'مفتاح التشفير p256dh غير صالح لاشتراك المتصفح.' };
  }

  const authBuf = decodeBase64Flexible(auth);
  if (authBuf.length !== 16) {
    return { valid: false, error: 'مفتاح المصادقة auth غير صالح لاشتراك المتصفح.' };
  }

  return {
    valid: true,
    endpoint,
    p256dh,
    auth,
  };
}

export async function upsertStudentPushSubscription(input: {
  profileId: number;
  studentId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}) {
  const now = new Date();
  const [row] = await db
    .insert(pushSubscriptions)
    .values({
      profileId: input.profileId,
      studentId: input.studentId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      userAgent: input.userAgent || null,
      isActive: true,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        profileId: input.profileId,
        studentId: input.studentId,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent: input.userAgent || null,
        isActive: true,
        updatedAt: now,
      },
    })
    .returning();

  return row;
}

export async function deactivateStudentPushSubscription(profileId: number, endpoint?: string) {
  if (endpoint) {
    await db
      .update(pushSubscriptions)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(eq(pushSubscriptions.profileId, profileId), eq(pushSubscriptions.endpoint, endpoint))
      );
  } else {
    await db
      .update(pushSubscriptions)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(pushSubscriptions.profileId, profileId));
  }
}

export async function countActivePushSubscriptions(profileId: number): Promise<number> {
  const rows = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.profileId, profileId), eq(pushSubscriptions.isActive, true)));
  return rows.length;
}

function isExpiredSubscriptionStatus(statusCode?: number): boolean {
  return statusCode === 404 || statusCode === 410;
}

function isTransientPushError(err: unknown): boolean {
  const statusCode = (err as { statusCode?: number })?.statusCode;
  if (statusCode === 429 || (typeof statusCode === 'number' && statusCode >= 500 && statusCode < 600)) {
    return true;
  }
  const code = String((err as { code?: string })?.code || '');
  return ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'EPIPE'].includes(
    code
  );
}

function computeRetryDelayMs(attemptIndex: number, err: unknown): number {
  const headers = (err as { headers?: Record<string, string | string[] | undefined> })?.headers;
  const retryAfterRaw = headers?.['retry-after'] ?? headers?.['Retry-After'];
  const retryAfterSec = Number(Array.isArray(retryAfterRaw) ? retryAfterRaw[0] : retryAfterRaw);
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.min(retryAfterSec * 1000, 2000);
  }
  return attemptIndex === 1 ? 300 : 900;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function deliverWithRetryAndDeactivate(
  sub: { id: number; endpoint: string; p256dh: string; auth: string },
  jsonPayload: string,
  cfg: VapidConfig,
  sendFn: typeof webpush.sendNotification = webpush.sendNotification.bind(webpush)
): Promise<{ delivered: boolean; expired: boolean; attempts: number }> {
  let attempts = 0;

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    attempts = attempt;
    try {
      await sendFn(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        jsonPayload,
        {
          TTL: 3600,
          vapidDetails: {
            subject: cfg.subject,
            publicKey: cfg.publicKey,
            privateKey: cfg.privateKey,
          },
        }
      );
      return { delivered: true, expired: false, attempts };
    } catch (err: unknown) {
      const statusCode = (err as { statusCode?: number })?.statusCode;

      if (isExpiredSubscriptionStatus(statusCode)) {
        await db
          .update(pushSubscriptions)
          .set({ isActive: false, updatedAt: new Date() })
          .where(eq(pushSubscriptions.id, sub.id))
          .catch(() => undefined);
        return { delivered: false, expired: true, attempts };
      }

      if (attempt < MAX_RETRY_ATTEMPTS && isTransientPushError(err)) {
        const delayMs = computeRetryDelayMs(attempt, err);
        await sleep(delayMs);
        continue;
      }

      const safeCode = statusCode ?? (err as { code?: string })?.code ?? 'UNKNOWN';
      console.warn(`[WebPush] Failed delivery for subscription #${sub.id} (status/code: ${safeCode}, attempts: ${attempts})`);
      return { delivered: false, expired: false, attempts };
    }
  }

  return { delivered: false, expired: false, attempts };
}

function buildDedupeSignature(profileId: number, payload: PushPayload): {
  key: string;
  ttlMs: number;
} {
  if (payload.dedupeKey) {
    return {
      key: `${profileId}:dedupe:${payload.dedupeKey}`,
      ttlMs: DEFAULT_DEDUPE_TTL_MS,
    };
  }
  if (payload.tag && payload.tag !== 'ugem-duty-reminder') {
    return {
      key: `${profileId}:tag:${payload.tag}`,
      ttlMs: DEFAULT_DEDUPE_TTL_MS,
    };
  }
  const digest = crypto
    .createHash('sha256')
    .update(`${payload.title}|${payload.body}|${payload.url || ''}`)
    .digest('hex')
    .slice(0, 16);
  return {
    key: `${profileId}:content:${digest}`,
    ttlMs: SHORT_CONTENT_DEDUPE_TTL_MS,
  };
}

export async function sendPushToProfile(
  profileId: number,
  payload: PushPayload
): Promise<PushSendResult> {
  const now = Date.now();
  pruneDedupeCache(now);

  const { key: dedupeSignature, ttlMs } = buildDedupeSignature(profileId, payload);
  if (!payload.allowDuplicates) {
    const existingExpiry = recentPushDispatches.get(dedupeSignature);
    if (existingExpiry && existingExpiry > now) {
      return { sent: 0, failed: 0, expiredDeactivated: 0, deduplicated: true };
    }
    const inFlight = inFlightPushDispatches.get(dedupeSignature);
    if (inFlight) {
      return inFlight;
    }
  }

  const runPromise = (async (): Promise<PushSendResult> => {
    const subs = await db
      .select()
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.profileId, profileId), eq(pushSubscriptions.isActive, true)));

    if (subs.length === 0) {
      return { sent: 0, failed: 0, expiredDeactivated: 0 };
    }

    const cfg = await getOrInitVapidConfig();
    const jsonPayload = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || '/student/notifications',
      tag: payload.tag || 'ugem-duty-reminder',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    });

    let sent = 0;
    let failed = 0;
    let expiredDeactivated = 0;

    for (const sub of subs) {
      const outcome = await deliverWithRetryAndDeactivate(sub, jsonPayload, cfg);
      if (outcome.delivered) {
        sent += 1;
      } else {
        failed += 1;
        if (outcome.expired) {
          expiredDeactivated += 1;
        }
      }
    }

    if (!payload.allowDuplicates && sent > 0) {
      recentPushDispatches.set(dedupeSignature, Date.now() + ttlMs);
    }

    return { sent, failed, expiredDeactivated };
  })();

  if (!payload.allowDuplicates) {
    inFlightPushDispatches.set(dedupeSignature, runPromise);
  }

  try {
    return await runPromise;
  } finally {
    if (!payload.allowDuplicates) {
      inFlightPushDispatches.delete(dedupeSignature);
    }
  }
}
