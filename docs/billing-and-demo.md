# Public demo and Starter billing

## Public pages

`/` is the public introduction; `/demo` is an interactive, synthetic comparison. Visitors can select optional services, enter a common custom allowance, inspect sample quotations and download the real reviewed-workbook format. No documents are uploaded, no AI calls are made and no demo history is saved. The sample uses the same deterministic service pricing and workbook generator as the private workspace. `/pricing` displays one plan: Starter at $19 USD/month for 10 document extraction attempts per Stripe billing period. There are no automatic overage charges or rollover credits. Daily safety limits still apply.

Public pages render independently of Clerk. The Clerk provider is limited to sign-in, sign-up and authenticated workspaces. Authentication and resource-level authorization remain enforced on private pages and APIs. Signed Stripe webhooks are independently verified and do not require a Clerk session.

## Clerk production

All six Clerk DNS records supplied by the operator were found in Vercel DNS on 3 December 2026:

| Type | Host on levelr.app | Target |
| --- | --- | --- |
| CNAME | clerk | frontend-api.clerk.services |
| CNAME | accounts | accounts.clerk.services |
| CNAME | clkmail | mail.22ibjtfees88.clerk.services |
| CNAME | clk._domainkey | dkim1.22ibjtfees88.clerk.services |
| CNAME | clk2._domainkey | dkim2.22ibjtfees88.clerk.services |
| TXT | _dmarc | v=DMARC1; p=none; |

The Frontend API answered successfully over HTTPS. Leave the existing app routing and Google mail records in place. Clerk must show production deployment/certificates ready; production keys must be set in Vercel Production and applied by a new deployment. Enable the desired production sign-up methods so the new `/sign-up` page can register visitors. Production Google/Microsoft login needs the provider's own OAuth credentials. New development users are not production users.

## Stripe setup

Paid checkout remains **off** until `BILLING_ENABLED=true` is explicitly configured. Existing pilot access continues while billing is off. Before activation, verify the payment flow in a sandbox or obtain the operator’s explicit readiness decision. The older `NEXT_PUBLIC_ENABLE_PAYMENTS` flag is for unused legacy UI and does not control this integration.

1. In a sandbox, provide `STRIPE_SECRET_KEY` in an ignored environment file. Run `node --env-file=.env.local --import tsx scripts/setup-stripe.mts`. The script idempotently creates/reuses the Levelr Starter product and a $19/month USD price with lookup key `levelr_starter_10_monthly_v2`. It prints only non-secret product and price IDs. It refuses to modify the live catalog without `--live`.
2. Set `STRIPE_PRICE_ID` to the returned price. The server validates amount, currency, active state and monthly interval before Checkout, so an old $299 price cannot be charged accidentally.
3. Set `APP_URL` to the canonical deployment URL. Checkout and portal redirects come from this server setting, never an untrusted request origin or client-supplied URL.
4. Configure the Stripe customer portal: payment method updates, invoice history and cancellation at period end. Keep plan switching disabled for this single-plan catalog.
5. Create a webhook for `/api/stripe/webhook` and set `STRIPE_WEBHOOK_SECRET`. Select `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `customer.subscription.created`, `.updated`, `.deleted`. Use Stripe's endpoint API-version default compatible with the installed SDK. Webhook payloads are size-limited, signature-verified raw bytes; replayed/out-of-order notifications fetch current Stripe state. Only the server-controlled customer/user association is synchronized, not a client-writable entitlement flag.
6. Configure tax settings appropriate to the business. `STRIPE_AUTOMATIC_TAX=true` enables Stripe Tax only after its registrations/settings have been configured. Prices are exclusive of applicable tax; collect billing address and tax ID in Checkout.
7. On a non-production staging deployment using development Clerk and Stripe sandbox keys, set `BILLING_ENABLED=true`. Test successful payment, duplicate checkout, failed payment, portal cancellation, access through period end, renewal, monthly quota, invalid webhook signatures and saved-history access after cancellation. Reconcile invoices and fees in Stripe. No live payment is required for this test.
8. Create/reuse the live catalog using the live key and `--live`, configure the live price/webhook values in Vercel Production, and then enable `BILLING_ENABLED=true` and redeploy. Production refuses Stripe test keys.

## Account and usage model

Stripe customer ownership is stored in Clerk **private metadata**, separately for live and test mode; email or customer IDs supplied by a browser are never trusted. Customer creation and Checkout use Stripe idempotency keys, open sessions are reused, and an existing subscription directs the user toward billing management. The Checkout return URL alone never grants access.

AI/upload authorization reads current Stripe subscription state and requires the configured Starter price, an active single-seat subscription, no paused collection and a current paid period. Past-due, unpaid, incomplete, canceled and expired subscriptions do not authorize new AI work. Cancellation scheduled at period end retains access until that point. Reviews, saved history, local comparisons and exports remain available without a subscription.

Monthly extraction attempts use conditional private Blob counters keyed by HMAC account identifier plus billing-period start, with 45-day expiry so counters do not disappear during a monthly period. Concurrent requests cannot exceed 10. The counter resets for a new paid period. Failed attempts and manual retries count; this is disclosed on the pricing page. RFP/variance calls remain protected by the subscription and daily safety limits; the 10-document allowance applies to extraction operations only. No documents or card details are stored in billing metadata.

## Verification and limits

Automated tests cover subscription statuses/price/period, accidental incorrect pricing, concurrent monthly reservations, signed/tampered/stale webhook payloads, and sample option totals/source evidence. Browser QA checks the public sample and exported workbook. A connected Stripe sandbox is required to verify actual Checkout, webhook delivery, portal behavior and invoice lifecycle. Do not describe those live integration checks as complete until performed.

Verified in this change: 35 automated tests, TypeScript, lint and a production build; development Clerk sign-in and encrypted workspace unlock after moving the provider; public registration form; browser demo option/custom-price/source interactions; actual browser-downloaded Excel totals of 43,300 and 44,300; and a local production-mode HTTP check with synthetic Stripe fixtures (public pages 200, private billing fails closed under development Clerk keys, unsigned/tampered webhooks 400, correctly signed no-op webhook 200). No real Stripe subscription or payment was created in these checks.

The richer demo now has separate AIA design/engineering and HVAC trade samples with three proposals each, stated phase/system fee rows, page-referenced review flags, bidder questions, per-bid custom adjustments and downloadable synthetic proposals. Demo findings are prepared examples rather than live model output. Exports add phase/scope detail and structured review flags. Starter was revised to $19/10 attempts before paid checkout activation; its new lookup key and required price metadata prevent accidental reuse of the earlier 30-attempt catalog entry.

Demo/application parity: the public sample and real design/trade comparisons render the same `ReviewedBidComparison` component. Real bids use reviewed source facts, selected services and persisted reviewer notes; sample proposals use prepared data. Real extraction now requests structured review flags (type, observation, bidder question and exact source evidence). Quotes are included in source-match checks and visible before review. No demo price, visit limit or proposal qualification is copied into real bids. Exact wording is the only automatic service match; a missing quote is never labelled included. Original PDF/image quotes still require human visual verification. Live synthetic TXT/PDF/XLSX evaluation passed with five referenced findings per document. Authenticated browser persistence re-verification was interrupted when local browser use was disabled; adapter/persistence regression tests pass.

## Live configuration verified 3 December 2026

The operator supplied live Stripe credentials through Vercel. Narrow read-only checks confirmed account authentication, charges enabled, payouts disabled, the legacy referenced price at $299/month, no existing portal configuration, an apex-domain webhook URL and incomplete event coverage. The legacy price was preserved.

Created/reused live Levelr Starter: product `prod_VkCyIrE0fvJHyj`, price `price_1UiiYqKCweTmoNRj8omgL0Ut`, $19 USD/month, exclusive tax behavior, metadata `included_extractions=10`. Vercel Production now has the expected server variable `STRIPE_PRICE_ID`, rather than using the older public `NEXT_PUBLIC_STRIPE_PRICE_ID_PRO`. The legacy variable is unused by this integration.

Created Levelr-specific customer portal `bpc_1UiiYrKCweTmoNRj3fMJzVBp` with payment-method changes, invoice history and cancellation at paid-period end; the portal endpoint selects this configuration explicitly. Updated existing webhook `we_1SJKfCKCweTmoNRjSlFFe6ah` to the canonical www URL, preserving its signing secret. Subscribed events are checkout completion/async success, subscription creation/update/deletion, invoice paid/payment failed, charge refund/dispute and Radar early fraud warning. Existing Clover snapshot events are supported; fresh resource reads use the current SDK. Risk signals are resolved through charge/payment/invoice/subscription references and logged as `billing_review_required` for operator review; they never automatically refund money or reinstate access.

Production `BILLING_ENABLED=true` was enabled on 3 December 2026 at the operator’s explicit request after they reported prior payment testing and automatic payout setup, with Stripe payout verification still pending. The deployment and public subscription CTA were verified; the agent did not independently complete a payment cycle. No customer subscription or actual payment was created in this setup. Stripe Tax settings were active, but there were no active registrations; automatic tax was not enabled and no legal registration choice was made. The operator is completing payout setup and adding isolated Development sandbox credentials. Preview and production live keys must not be used for sandbox payment simulations.


## CM insurance demo (7 December 2026)

The homepage and `/demo` now open on a CM / insurance tab; AIA design and HVAC remain available. Three synthetic $50m hard-cost proposals demonstrate how Harbor’s $52.2m base excludes a quoted $1.75m project liability premium. Selecting insurance adds it once, making Harbor $53.95m and leaving Northbank at $53.5m. Northbank and Summit already include their premiums. The demo shows the same service selection, source inspection, review notes and workbook/PDF exports as the workspace.

Real construction comparisons now use that same detailed component too, replacing the former totals-only construction view. The highlighted case study is sample-only; actual proposals retain their own extracted facts and qualifications.

The sample rates of 3%, 3.5% and 4% are stated illustrative assumptions, not market estimates. The sensitivity explains $1.5m–$2m premiums on $50m versus $3m–$4m on $100m, without silently repricing any bid. Source-linked flags distinguish GL/umbrella, deductible differences, rate denominator, final-value reconciliation, and owner-provided unpriced builders risk. A lower adjusted price is not a recommendation or verification of equivalent coverage. The extraction prompt now explicitly asks for evidenced insurance qualifications while retaining unknown prices and avoiding assumed default rates.
