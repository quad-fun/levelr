# Bid review release and operating guide

## Scope

The main workflow is now: name a comparison, upload up to five bids, review source facts, select reviewed bids with matching currency/discipline, compare stated prices and exclusions, export an evidence workbook/PDF. RFP drafting and the project tracker are secondary tools. Analysis does not choose a winning bidder, estimate missing prices, or claim location-adjusted market pricing.

## AI pipeline

One server-only extraction pipeline handles construction/design/trade. `CLAUDE_MODEL` defaults to `claude-sonnet-4-6`, verified against the provider model list by the live evaluation harness. The SDK's `zodOutputFormat` adapts schema constraints to the API; Zod performs stricter local validation. Truncated, refused, malformed and empty results fail explicitly. Model input is counted before generation (40,000-token default); output is bounded and requests time out after 90 seconds. No automatic generation retries duplicate paid work.

All extractions start as `needs_review`. Unknown prices remain null, subtotals and alternates are excluded from deterministic included-cost sums, and unmatched source quotations are flagged. PDF/image quotations and page references are model-reported until a human checks the original. Source files are not retained in history; a SHA-256 digest supports reattaching the same file after reload. Original extraction facts are preserved alongside user corrections, reviewed values, notes and timestamps. Review is an acknowledgement by the user, not independent proof of accuracy.

Comparisons use reviewed structured facts, not generated summaries. Scope matching uses normalized exact wording: absent wording is a clarification opportunity, not proof of missing scope. Summaries are rendered from facts without another model call. Optional variance interpretations have bounded schema output and are labelled unverified; legacy exports no longer infer confidence from variance magnitude. Generic allocation guidelines are not market-price benchmarks.

## Storage and recovery

Browser-local history has no automatic count-based deletion. The Backups tab downloads a password-protected AES-GCM workspace backup using PBKDF2-SHA256 (310,000 iterations), independent of the server-derived local-storage key. A backup can be restored on another device/account by its password holder. Restore validates record keys, JSON values and history indexes, asks before replacing current data, and rolls storage back on write failure. Keep the password separately; it is not recoverable. Export a backup before replacing browser data or rotating the server's `STORAGE_ENCRYPTION_SECRET`.

## Shared usage controls

Private Blob counters use conditional writes (ETags) to reserve usage across concurrent server instances. They contain only HMAC-derived account identifiers, date/minute buckets and counters, no document contents. Counter failures fail closed. Reservations are conservative: failed requests still count, and a per-user rejection may consume a global reservation. Limits reset at UTC day boundaries.

Defaults:

| Setting | Default |
| --- | ---: |
| AI_USER_DAILY_LIMIT | 10 |
| AI_GLOBAL_DAILY_LIMIT | 100 |
| AI_MAX_INPUT_TOKENS | 40000 |
| UPLOAD_USER_DAILY_LIMIT | 10 |
| UPLOAD_GLOBAL_DAILY_LIMIT | 50 |

AI/upload token issuance is also limited to five per minute per user and thirty per minute globally. Upload tokens authorize a single non-overwritable random pathname for fifteen minutes, without random suffix reuse. Temporary uploads have automatic expiry and cleanup attempts. These call/token ceilings bound usage; they are not a precise currency-denominated spend guarantee. Monitor provider billing as model prices change.

Every provider request emits `ai_request` JSON with request ID, operation, model, outcome, error code, duration and token usage. Document names, quotations, prices and user IDs are excluded. Monitor these events in Vercel logs; configure your team's alerting on error rates, timeouts and daily reservations. GET `/api/health` is authenticated and checks configuration only, not extraction accuracy or upstream availability. External alert destinations have not been provisioned.

## Production guard

Production requests fail closed with HTTP 503 unless `CLERK_SECRET_KEY` is a live key. The existing project's production Clerk values were development keys during implementation. Before enabling production, configure the corresponding live publishable/secret key pair, production origins and your intended sign-up/invitation policy in Clerk. Do not copy real users into the development instance or enable Clerk test mode in production.

The private store and separate production/development history-encryption secrets were already configured. Never casually rotate the history-encryption secret; export restorable backups first.

## Verification

Run `npm test`, `npm run type-check`, `npm run lint`, `npm run build`, and `npm audit`.

Opt-in real service evaluation (uses three metered requests, localhost and development Clerk only):

```sh
EVAL_BASE_URL=http://localhost:3100 node --env-file=.env.local --import tsx scripts/evaluate-extraction.mts
```

The harness verifies model availability, creates a disposable account, submits human-authored synthetic TXT/PDF/XLSX bids, checks exact totals, priced items, exclusions, source quotes and page/cell locations, writes a report to `/private/tmp/levelr-evaluation-report.json`, and removes the account/session. Synthetic fixtures exercise formats and regressions; they do not establish accuracy on customer documents.

A public procurement release still needs a representative, consented customer-document evaluation corpus with human-reviewed ground truth and agreed acceptance thresholds for totals, scope omissions, exclusions, evidence accuracy and unsupported claims. Until then, use an invitation-only pilot with human review. Merging code or passing a build does not certify decision accuracy.
