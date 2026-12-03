# Levelr

A browser-first bid review and comparison workspace for a private pilot.

## Workflow

1. Name a comparison and upload up to five construction, design or trade bids.
2. Extract stated costs, scope, exclusions and assumptions with source quotations.
3. Check the original document. Correct the contractor, currency, total or line items and record your review notes.
4. Select two to five reviewed bids using the same currency and discipline.
5. Compare stated prices and exclusions, then export an evidence workbook or PDF with clarification questions.

Unknown prices stay unknown. Totals are not scope-adjusted and the app does not recommend a winning bidder. Scope matching uses normalized exact wording, so absent wording requires clarification rather than proving missing scope. PDF/image evidence is model-reported until reviewed.

RFP drafting and the project tracker are available under More tools. The main workflow does not depend on these secondary tools.

## Browser and server responsibilities

- Browser: editing, encrypted account-isolated history, deterministic comparison, source review, and PDF/Excel exports.
- Server: Clerk session checks, bounded AI calls, private temporary uploads, usage reservations and operational metadata.
- Provider: Anthropic processes document content. Provider retention follows its service policy.

There is no cloud history sync. Clearing browser site data loses the local history. Use the Backups tab to download a restorable password-encrypted workspace backup; store its password separately. History is never silently removed because of a record-count limit.

## Local development

Use Node.js 22.13+ on the 22.x release line. Copy `.env.example` to `.env.local` and supply the existing Clerk development keys, Claude key, private Blob token and stable history encryption secret.

```sh
npm ci
npm run dev
```

Supported documents: PDF, XLSX/XLS, PNG/JPEG and text. Export Word documents as PDF. Large documents may need splitting to fit the server's input-token limit.

## Verification

```sh
npm test
npm run type-check
npm run lint
npm run build
npm audit
```

An opt-in live evaluation uses three metered requests against localhost, with disposable development accounts and synthetic text/PDF/Excel bids:

```sh
EVAL_BASE_URL=http://localhost:3000 node --env-file=.env.local --import tsx scripts/evaluate-extraction.mts
```

GitHub Actions runs tests, types, lint, build and the production dependency audit with nonfunctional build-only auth placeholders. Live provider evaluation is deliberately not run automatically in CI.

## Release requirements

Production fails closed unless live Clerk credentials are configured. Configure the matching live key pair, production origins and your invitation/sign-up policy before launch. The project previously used development keys in Production; merging code does not perform that credential migration.

The extraction model is configurable (`CLAUDE_MODEL`, default `claude-sonnet-4-6`). Shared server-side limits bound AI requests, token counts and upload issuance; they fail closed if usage storage is unavailable. Logs contain operational metadata, not document contents. GET `/api/health` requires authentication and checks configuration only.

Passing the synthetic corpus is not proof of accuracy on customer documents. A public release still needs a representative, consented corpus with human-reviewed ground truth and agreed error thresholds. Use an invitation-only pilot with human review until then.

- [Production readiness and operating guide](docs/production-readiness.md)
- [Authentication and storage setup](docs/auth-and-storage.md)
