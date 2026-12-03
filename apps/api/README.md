# API configuration

Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_SECRET`, and `COOKIE_SECRET` to non-empty secret values in the environment before starting the API. Use independently generated secrets and keep them private.

`TRUSTED_PROXIES` is an optional comma-separated list of trusted proxy IP addresses or CIDR ranges, for example `127.0.0.1,10.0.0.0/8`. Its default is empty, so forwarded client IP headers are ignored. Configure only proxies under your control and ensure the last trusted proxy sanitizes forwarded headers. Client IPs are used for IP blocking, sign-in limiting, and session metadata.

Sign-in limits are stored in memory per API process. They reset on restart and are not shared between workers or servers.
