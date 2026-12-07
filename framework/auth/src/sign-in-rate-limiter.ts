import { AppError } from '@complete-web-app-boilerplate/core';
import type { AppConfig } from '@complete-web-app-boilerplate/core';

type FailureState = { attempts: number[]; blockedUntil: number };

/** Per-process sign-in limits. Entries are removed as their windows expire. */
export class SignInRateLimiter {
  private readonly requests = new Map<string, number[]>();
  private readonly failures = new Map<string, FailureState>();
  private readonly queues = new Map<string, Promise<void>>();

  constructor(private readonly config: AppConfig['auth']['signInRateLimit']) {}

  public checkIp(ip: string, now = Date.now()): void {
    this.cleanup(now);
    const attempts = this.requests.get(ip) ?? [];
    if (attempts.length >= this.config.ipMaxRequests) this.reject();
    attempts.push(now);
    this.requests.set(ip, attempts);
  }

  public checkAccount(ip: string, email: string, now = Date.now()): void {
    const state = this.failures.get(this.key(ip, email));
    if (state && state.blockedUntil > now) this.reject();
  }

  public async runForAccount<T>(
    ip: string,
    email: string,
    operation: () => Promise<T>
  ): Promise<T> {
    const key = this.key(ip, email);
    const previous = this.queues.get(key);
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.queues.set(key, current);
    try {
      if (previous) await previous;
      this.checkAccount(ip, email);
      return await operation();
    } finally {
      if (this.queues.get(key) === current) this.queues.delete(key);
      release();
    }
  }

  public recordFailure(ip: string, email: string, now = Date.now()): void {
    const key = this.key(ip, email);
    const state = this.failures.get(key) ?? { attempts: [], blockedUntil: 0 };
    state.attempts = state.attempts.filter(
      (time) => time > now - this.config.ipEmailWindowMs
    );
    state.attempts.push(now);
    if (state.attempts.length >= this.config.ipEmailMaxFailures) {
      state.blockedUntil = Math.max(
        state.blockedUntil,
        now + this.config.ipEmailBlockMs
      );
      state.attempts = [];
    }
    this.failures.set(key, state);
  }

  public reset(ip: string, email: string): void {
    this.failures.delete(this.key(ip, email));
  }

  private key(ip: string, email: string): string {
    return JSON.stringify([ip, email.trim().toLowerCase()]);
  }

  private cleanup(now: number): void {
    for (const [ip, attempts] of this.requests) {
      const active = attempts.filter(
        (time) => time > now - this.config.ipWindowMs
      );
      if (active.length) this.requests.set(ip, active);
      else this.requests.delete(ip);
    }
    for (const [key, state] of this.failures) {
      state.attempts = state.attempts.filter(
        (time) => time > now - this.config.ipEmailWindowMs
      );
      if (!state.attempts.length && state.blockedUntil <= now)
        this.failures.delete(key);
    }
  }

  private reject(): never {
    throw new AppError('Too many sign-in attempts', 429, {
      code: 'SIGN_IN_RATE_LIMITED',
    });
  }
}
