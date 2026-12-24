const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,40}$/;

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidEmail(email: string): boolean {
  return email.length <= 150 && EMAIL_REGEX.test(email.trim());
}

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username.trim());
}

export function parsePositiveNumber(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function parseNonNegativeNumber(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function parseFiniteTemp(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < -50 || num > 100) return null;
  return Math.round(num * 10) / 10;
}

export function isValidFutureOrIsoDate(
  expiryIso: string,
  receivedIso?: string,
): { valid: boolean; daysRemaining: number } {
  const expMs = Date.parse(expiryIso);
  if (Number.isNaN(expMs)) {
    return { valid: false, daysRemaining: 0 };
  }
  const baseMs = receivedIso ? Date.parse(receivedIso) : Date.now();
  const refMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  if (expMs <= refMs) {
    return { valid: false, daysRemaining: 0 };
  }
  const daysRemaining = Math.floor((expMs - refMs) / (1000 * 60 * 60 * 24));
  return { valid: true, daysRemaining };
}
