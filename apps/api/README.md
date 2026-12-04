# API configuration

## API keys

API keys are intended for server integrations. An administrator registers an eligible module using `POST /api-key/modules` with `{ "moduleId": "<module-uuid>" }`; `GET /api-key/modules` lists registrations and `DELETE /api-key/modules/<id>` disables a registration. Only modules with a route explicitly configured to accept API keys can be registered. No modules are registered automatically.

With a session bearer token, call `GET /api-key/available-modules` to see registered modules and the current user's permission limits. Create a key with `POST /api-key`:

```json
{
  "name": "Automation",
  "expiresAt": null,
  "permissions": [
    {
      "apiKeyModuleId": "<registration-uuid>",
      "canCreate": false,
      "canRead": true,
      "canUpdate": false,
      "canDelete": false
    }
  ]
}
```

The response contains the complete secret only once and is marked `Cache-Control: no-store`. Store it securely. Use `X-API-Key: sk_<keyId>_<secret>` on a route that accepts API keys. List and inspect your keys with `GET /api-key` and `GET /api-key/<id>`, update with `PATCH /api-key/<id>`, and permanently revoke with `POST /api-key/<id>/revoke`. Logout does not revoke keys. Revoked or expired keys and keys belonging to disabled or deleted users are rejected.

Effective access requires an eligible route, an active registry entry, the owner's current module permission, and the key's permission; business data checks still apply. To enable a business route, declare `auth: ['session', 'api-key']` on that route. CRUD permissions follow HTTP methods; set `permission` explicitly for custom actions whose required permission differs. Existing `protected: true` routes remain session-only. Management routes always require a session.

API key rate limits are in memory: by default 120 attempts per IP per minute, 600 requests per key per minute, and five key creations per user per hour. `API_KEY_IP_MAX`, `API_KEY_IP_WINDOW_MS`, `API_KEY_KEY_MAX`, `API_KEY_KEY_WINDOW_MS`, `API_KEY_CREATE_MAX`, `API_KEY_CREATE_WINDOW_MS`, and `API_KEY_MAX_ENTRIES` configure them. Limits are per process, reset on restart, and are not shared across workers or instances. `Retry-After` is returned when limited. Client IP uses the configured trusted proxies.

In development, registered module entities are synchronized by the existing development startup. This adds the API key tables and route metadata; no migration is provided. Do not reset existing data.

Run `npm run test:api-key` for the API key checks. To include the MySQL integration tests, set `RUN_API_KEY_DB_TESTS=true` and run the same command from `apps/api`; they use `.env.development`. Transactional tests roll back their fixtures. The cross-process test commits uniquely named fixtures and removes them after stopping its workers. The HTTP integration test skips if the post module already has an API key registration, to preserve that registration. Run `npm run test:openapi` to check both configured OpenAPI environments.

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
