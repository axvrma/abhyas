# Security Architecture

Abhyas is engineered as a private, single-user self-hosted application with defense-in-depth controls.

## Authentication & Sessions
- **First-Run Setup Only**: Account creation is strictly locked once the owner user exists (`409 Conflict` on subsequent `/api/auth/setup` calls). Zero hardcoded default credentials.
- **Password Hashing**: `Argon2id` (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- **Cookies & CSRF**: HTTP-only `abhyas_session` cookie (`SameSite=Lax`, `Secure` in HTTPS/proxy mode) backed by SHA-256 hashed session tokens in SQLite. State-changing `/api/*` requests require matching `X-CSRF-Token` header verified against the active session.
- **Rate Limiting**: Global and strict auth endpoint throttling via `@nestjs/throttler`.

## Data & Integration Hardening
- **CSP & Headers**: Configured via `helmet` restricting script/connect/frame origins (allowing optional YouTube `youtube-nocookie.com` embeds).
- **Encrypted Integration Secrets**: AI API keys and GitHub PATs are encrypted at rest with `AES-256-GCM` derived from `SESSION_SECRET` and never returned raw to the frontend.
- **SSRF Protection**: `validateSafeExternalEndpoint` blocks link-local (`169.254.*`), cloud metadata (`metadata.google.internal`), and RFC1918 private IPs (localhost permitted only for explicit local Ollama when `AI_ALLOW_LOCALHOST=true`).
- **Untrusted Code Execution**: Main NestJS process never executes submitted user code and never mounts the Docker socket. Optional execution runs only in an isolated `abhyas-runner` container.
- **Secure File Uploads**: Extension allowlist, 25 MB cap, randomized filenames, `basename` traversal guards, and authenticated-only download streaming.
- **PWA Privacy**: Logout clears offline mutation queues and browser caches (`caches.delete`).
