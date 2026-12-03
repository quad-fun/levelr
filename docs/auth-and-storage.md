# Authentication and browser-first storage

Levelr remains a browser app. Project editing, comparisons, history, and PDF/Excel exports run locally. It is not an offline-only app: Clerk manages identity, Vercel runs authenticated APIs, and Anthropic processes document content. API keys never belong in the browser bundle.

## Authentication

The existing Clerk application is used; there is no shared password or authentication feature flag. Add the Clerk provider keys in `.env.example`. The `/analyze` and `/projects` server layouts require a session. Every API handler independently authenticates the session before accessing resources. Upload-completion webhooks are the sole cookie-free path and are signature-verified by the Blob SDK. Write requests with a different Origin are rejected.

Configure Clerk account creation according to your intended audience (e.g. invitations for a private pilot). Existing Clerk sign-in methods, verification and recovery controls apply. Before releasing, test sign-in, reload, sign-out, and account switching against the configured application. A build with placeholder keys does not verify Clerk configuration.

## Saved analyses, projects, RFPs and caches

Records stay in localStorage on the current browser/device. Each account gets a separate namespace and a 256-bit AES-GCM key. The server derives that key with HMAC-SHA256 from `STORAGE_ENCRYPTION_SECRET` and the authenticated Clerk user ID. The key endpoint returns only the current account's key with `Cache-Control: no-store`; the key stays in JavaScript memory and is cleared on sign-out. Account switches reload the app to discard in-flight work and old UI state.

Generate `STORAGE_ENCRYPTION_SECRET` once with `openssl rand -hex 32`, store it only in server environment settings, and back it up. Use separate secrets for production and preview/development. Do not rotate this secret casually: without the original secret, existing encrypted history cannot be recovered. The encryption protects saved data at rest; a compromised browser or script running inside an authenticated session can still read unlocked data.

Clearing site data loses the history. Signing in on another device does not sync history. Export important work. Storage quota and decryption errors are surfaced instead of silently reporting a successful save.

Older plaintext records have unknown ownership and are not automatically assigned to whoever signs in next. An authenticated user can explicitly import their own older history through the workspace notice. Originals are removed only after encrypted copies of every record have been written successfully.

## Temporary documents

Small uploads (up to 2 MiB) are processed in the browser and sent directly to an authenticated analysis endpoint. Larger uploads go directly from the browser to a **private** Vercel Blob store, using a short-lived, authenticated upload token. `PRIVATE_BLOB_READ_WRITE_TOKEN` must point to a private store; the app deliberately does not fall back to the legacy public `BLOB_READ_WRITE_TOKEN`.

The private store created for this change is `levelr-private-documents` (`store_4OMP5gtLbFAzh9yx`, Frankfurt). It is connected in Development, Preview and Production with the custom environment-variable prefix `PRIVATE_BLOB`, yielding `PRIVATE_BLOB_READ_WRITE_TOKEN`. The old public store and its token are not changed. Before production rollout, review any old public uploads separately; this change does not silently delete existing files.

Upload pathnames contain the Clerk user ID plus a random filename. The server rejects URLs, traversal, and paths belonging to another user before reading or deleting anything. Files are limited to 75 MiB. Word documents must be exported as PDF; the old plain-text Word parsing was unreliable.

The shared analysis handler removes private uploads in a `finally` block on success or failure, including missing AI configuration and failed file reads. Upload tokens also impose `ttlDays: 1`: Blob evaluates expiration daily at UTC midnight, so abandoned uploads can remain for roughly 24–48 hours. This is a safety net, not immediate deletion. AI-provider retention is governed by the provider's service settings/policy and is not controlled by local file deletion.

Retries upload a new copy because the previous temporary file is deleted. Spreadsheet extraction works for both small browser uploads and large private uploads.

## Dependencies and verification

Next.js 16 uses `src/proxy.ts`; authorization is still enforced at resources. React stays on the 19.2 release line supported by the installed Clerk SDK. SheetJS uses its official 0.20.3 tarball because the npm `xlsx` package is obsolete. The Zod override updates a vulnerable version pinned by `@vercel/cli-config` under the Blob SDK.

Use Node.js 22.13 or newer on the 22.x line, matching the Vercel project. Run `npm ci`, `npm test`, `npm run type-check`, `npm run lint`, `npm run build`, and `npm audit`.

Before deploying: configure the two new server variables (`STORAGE_ENCRYPTION_SECRET`, `PRIVATE_BLOB_READ_WRITE_TOKEN`), verify the existing Clerk application's allowed origins, and test actual login and private upload/read/delete. Preview hosts may require development Clerk keys or satellite/origin configuration; do not broaden production Clerk access just to make arbitrary previews work.

## Verified during this change

- Unit/integration suite: account encryption, tampering, lock/unlock, legacy import, upload ownership, unauthenticated document requests, cleanup after success and failure.
- Real development Clerk: two disposable users and sessions, stable per-user storage key derivation, account isolation, and cross-origin rejection.
- Real private Blob: client token issuance and upload of synthetic text, authenticated read, public-read rejection, cross-account write/delete rejection, owner deletion, and unsigned-webhook rejection. Test users and temporary file were removed.
- All eleven API POST routes returned 401 when signed out. The local browser completed email-code sign-in, unlocked the workspace, saved eight disposable demo projects, restored them after reload, and returned to sign-in after sign-out. The browser test account was removed afterward.
- Existing Vercel Clerk variables currently contain **development** keys in all environments. Replace the production values with the existing Clerk application's live-instance keys before a public production launch. This change does not create or migrate a Clerk instance.
