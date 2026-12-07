type Entry = { count: number; expiresAt: number };

export class ApiKeyRateLimiter {
  private readonly entries = new Map<string, Entry>();
  private readonly timer: NodeJS.Timeout;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxEntries: number = 10000
  ) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      !Number.isSafeInteger(windowMs) ||
      windowMs < 1 ||
      !Number.isSafeInteger(maxEntries) ||
      maxEntries < 1
    ) {
      throw new Error('Invalid rate limiter configuration');
    }
    this.timer = setInterval(() => {
      this.cleanup();
    }, windowMs);
    this.timer.unref();
  }

  public consume(identifier: string, now = Date.now()): number | null {
    let entry = this.entries.get(identifier);
    if (entry && entry.expiresAt <= now) {
      this.entries.delete(identifier);
      entry = undefined;
    }
    if (!entry) {
      if (this.entries.size >= this.maxEntries) {
        this.cleanup(now);
        if (this.entries.size >= this.maxEntries) {
          // Fail closed when the limiter cannot track another identifier.
          return Math.max(1, Math.ceil(this.windowMs / 1000));
        }
      }
      entry = { count: 0, expiresAt: now + this.windowMs };
      this.entries.set(identifier, entry);
    }
    if (entry.count >= this.limit) {
      return Math.max(1, Math.ceil((entry.expiresAt - now) / 1000));
    }
    entry.count += 1;
    return null;
  }

  public cleanup(now = Date.now()): void {
    for (const [identifier, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(identifier);
    }
  }

  public close(): void {
    clearInterval(this.timer);
    this.entries.clear();
  }
}
