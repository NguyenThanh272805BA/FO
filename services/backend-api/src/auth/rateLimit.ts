import type { NextFunction, Request, Response } from 'express';

interface AttemptBucket {
  failures: number;
  firstFailureMs: number;
  lockedUntilMs: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILURES = 6;
const LOCK_DURATION_MS = 5 * 60 * 1000; // 5 minutes lock after 6 failed attempts

const buckets = new Map<string, AttemptBucket>();

function buildKey(req: Request, identifier: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}::${identifier.trim().toLowerCase()}`;
}

export function checkLoginRateLimit(
  req: Request,
  identifier: string,
): { allowed: boolean; retryAfterSec: number } {
  const key = buildKey(req, identifier);
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.lockedUntilMs > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntilMs - now) / 1000)),
    };
  }
  if (now - bucket.firstFailureMs > WINDOW_MS) {
    buckets.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(req: Request, identifier: string): void {
  const key = buildKey(req, identifier);
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now - existing.firstFailureMs > WINDOW_MS) {
    buckets.set(key, {
      failures: 1,
      firstFailureMs: now,
      lockedUntilMs: 0,
    });
    return;
  }
  existing.failures += 1;
  if (existing.failures >= MAX_FAILURES) {
    existing.lockedUntilMs = now + LOCK_DURATION_MS;
  }
}

export function resetLoginAttempts(req: Request, identifier: string): void {
  buckets.delete(buildKey(req, identifier));
}

export function clearAllRateLimits(): void {
  buckets.clear();
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
}
