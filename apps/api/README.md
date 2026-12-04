# API configuration

Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_SECRET`, and `COOKIE_SECRET` to non-empty secret values in the environment before starting the API. Use independently generated secrets and keep them private.

`TRUSTED_PROXIES` is an optional comma-separated list of trusted proxy IP addresses or CIDR ranges, for example `127.0.0.1,10.0.0.0/8`. Its default is empty, so forwarded client IP headers are ignored. Configure only proxies under your control and ensure the last trusted proxy sanitizes forwarded headers. Client IPs are used for IP blocking, sign-in limiting, and session metadata.

Sign-in limits are stored in memory per API process. They reset on restart and are not shared between workers or servers.

Browser origins are allowed only through the `allowed_origin` database table. Before the first browser login, insert an origin using a trusted database administration process (for example, `INSERT INTO allowed_origin (id, origin, allowed, disabled) VALUES (UUID(), 'https://admin.example.com', true, false);`). Use an exact origin without a trailing slash. Once access is configured, authorized users can manage origins through the security API. Configure each browser origin separately.

Allowed origins and blocked IPs are cached in each API process. Security API changes refresh the cache in that process. Changes made directly in the database or by another process require a restart or an explicit `securityModule.service.refreshCaches()` call in each affected process. If a cache refresh fails, security checks using that cache return 503 until it is reloaded successfully.

Only blocked-IP records with `status = 'blocked'` and `disabled = false` block requests. Creating a record requires an explicit status; changing its status through the security API refreshes the current process's cache.

For an existing database without the status column, add it as nullable, preserve existing blocking rules, and then make it required without a default before deploying this version:

```sql
ALTER TABLE core__blocked_ip ADD COLUMN status ENUM('blocked', 'unblocked') NULL;
UPDATE core__blocked_ip SET status = 'blocked' WHERE status IS NULL;
ALTER TABLE core__blocked_ip MODIFY COLUMN status ENUM('blocked', 'unblocked') NOT NULL;
```

If the optional blocked-IP reason column is also absent, add it:

```sql
ALTER TABLE core__blocked_ip ADD COLUMN reason TEXT NULL DEFAULT NULL;
```

Refresh tokens rotate on every refresh. Clients must serialize refresh requests for a session and use the latest cookie after acquiring their lock. Reusing a rotated token revokes the session; a lost refresh response can require signing in again.
