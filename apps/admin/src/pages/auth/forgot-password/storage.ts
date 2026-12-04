export type ResetProgress =
  | { stage: 'otp'; email: string }
  | { stage: 'password'; email: string; token: string; expiresAt: string };
export type RestoredProgress =
  ResetProgress | { stage: 'expired'; email: string };

const key = 'admin.password-reset';

export function clearProgress() {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage may be unavailable. */
  }
}

export function saveProgress(progress: ResetProgress) {
  try {
    localStorage.setItem(key, JSON.stringify(progress));
  } catch {
    /* Continue in memory. */
  }
}

export function readProgress(): RestoredProgress | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === 'object') {
      const item = value as Record<string, unknown>;
      if (typeof item.email === 'string' && item.email.trim()) {
        if (item.stage === 'otp') return { stage: 'otp', email: item.email };
        if (
          item.stage === 'password' &&
          typeof item.expiresAt === 'string' &&
          Number.isFinite(Date.parse(item.expiresAt)) &&
          Date.parse(item.expiresAt) <= Date.now()
        ) {
          return { stage: 'expired', email: item.email };
        }
        if (
          item.stage === 'password' &&
          typeof item.token === 'string' &&
          item.token &&
          typeof item.expiresAt === 'string' &&
          Number.isFinite(Date.parse(item.expiresAt)) &&
          Date.parse(item.expiresAt) > Date.now()
        ) {
          return {
            stage: 'password',
            email: item.email,
            token: item.token,
            expiresAt: item.expiresAt,
          };
        }
      }
    }
    clearProgress();
  } catch {
    clearProgress();
  }
  return null;
}
