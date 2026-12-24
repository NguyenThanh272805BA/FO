import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const COOKIE_NAME = 'fo_session';
const DEFAULT_MAX_AGE_SEC = 60 * 60 * 12; // 12 hours
const REMEMBER_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

const SESSION_SECRET: string = (() => {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  return crypto.randomBytes(32).toString('hex');
})();

export interface SessionPayload {
  uid: string;
  ver: number;
  exp: number;
}

function sign(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(
  userId: string,
  sessionVersion = 1,
  rememberMe = false,
): {
  token: string;
  maxAgeSec: number;
} {
  const maxAgeSec = rememberMe ? REMEMBER_MAX_AGE_SEC : DEFAULT_MAX_AGE_SEC;
  const payload: SessionPayload = {
    uid: userId,
    ver: sessionVersion,
    exp: Math.floor(Date.now() / 1000) + maxAgeSec,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const signature = sign(encodedPayload);
  return {
    token: `${encodedPayload}.${signature}`,
    maxAgeSec,
  };
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSig = sign(encodedPayload);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const raw = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw) as Partial<SessionPayload>;
    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      uid: parsed.uid,
      ver: typeof parsed.ver === 'number' ? parsed.ver : 1,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieHeader(header: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!header) {
    return map;
  }
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    try {
      map.set(key, decodeURIComponent(rawVal));
    } catch {
      map.set(key, rawVal);
    }
  }
  return map;
}

export function getVerifiedSession(req: Request): SessionPayload | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies.get(COOKIE_NAME);
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export function setSessionCookie(
  res: Response,
  userId: string,
  sessionVersion = 1,
  rememberMe = false,
): void {
  const { token, maxAgeSec } = createSessionToken(userId, sessionVersion, rememberMe);
  const isProd = process.env.NODE_ENV === 'production';
  const segments = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProd) {
    segments.push('Secure');
  }
  res.setHeader('Set-Cookie', segments.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  const segments = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProd) {
    segments.push('Secure');
  }
  res.setHeader('Set-Cookie', segments.join('; '));
}
