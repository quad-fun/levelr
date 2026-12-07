# Operating costs and launch setup

Checked 3 December 2026. Estimates in USD before tax, domain costs and payment fees; these are illustrative usage estimates, not actual account bills.

## Where content goes

Levelr is browser-first, with authenticated server APIs. History and projects stay encrypted on the current device. Small files go to the server directly; larger files go to the private Vercel Blob store `levelr-private-documents` in Frankfurt (`fra1`). The server reads only the signed-in user's owned path and sends document content (PDF/image bytes or extracted text/Excel cells) to Anthropic's Messages API with the server-side API key. Claude does not fetch a public Blob link. Cleanup runs after processing; interrupted uploads expire within roughly 24–48 hours. Provider retention/location follows the Anthropic account's service policy; Frankfurt Blob storage does not imply EU-only AI processing.

## Illustrative costs

Sonnet 4.6 standard API rates are $3/million input tokens and $15/million output tokens. A 10,000-input / 2,000-output extraction is $0.06; 40,000 input / 10,000 output is $0.27 before any provider schema overhead. Failed paid generation and manual retries can cost money. A consumer Claude subscription does not pay for this API usage. Comparisons and exports use local deterministic code.

| Monthly bid extractions | Typical model assumption | Larger-document assumption |
| --- | ---: | ---: |
| 100 | $6 | $27 |
| 1,000 | $60 | $270 |

Vercel Pro starts at $20/month with $20 infrastructure usage credit. Small pilot traffic should usually fit within that infrastructure credit, but actual function/transfer/build usage is billed by the plan. Clerk Hobby is free up to 50,000 monthly retained users per app; paid features/add-ons are separate. Temporary Blob storage should be small at pilot volume because files are deleted. Storage, read/write operations and transfer are metered; region and private-read/function transfer affect rates. Allow a few dollars of contingency and check both Vercel and Anthropic usage dashboards.

Thus an illustrative pilot with one Pro developer seat, free Clerk and 100 typical extractions is about $26/month plus tax/domain/overages; 1,000 typical extractions about $80/month. Larger extractions can instead reach about $47/$290 respectively. Current default daily limits (25/user, 100/global) are request controls, not a billing subscription or exact dollar cap.

Sources: [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Vercel pricing](https://vercel.com/pricing), [Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing), [Clerk pricing](https://clerk.com/pricing).

## Clerk production setup

The existing Vercel project still has development Clerk keys. Production deliberately returns HTTP 503 until both live keys are configured.

1. Open the existing Levelr application in the [Clerk dashboard](https://dashboard.clerk.com). Select Development, then Create production instance (or select its existing production instance). Clone settings if appropriate.
2. Configure the real domain `www.levelr.app`, add the DNS records shown under Domains at the domain provider, and complete Clerk's domain/certificate verification.
3. Set the intended sign-in methods and registration policy. For a private pilot use restricted/invited users. Configure your own OAuth credentials if enabling social login. Recheck paths and allowlisted origins/redirects for the production domain.
4. Copy the matching production publishable/secret key pair into Vercel **Production** as `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. Keep development keys for development/preview. Redeploy.
5. Create or invite your own user in the production instance, then visit `/sign-in`. Development users do not automatically exist in production. Test sign-in/out, recovery, account isolation and a real reviewed bid before inviting pilot users.

See [Clerk production deployment](https://clerk.com/docs/guides/development/deployment/production) and [Clerk on Vercel](https://clerk.com/docs/guides/development/deployment/vercel). Never paste secret keys into chat or commit them.

## Stripe status

The deployed environment variable names contain no Stripe secret key or price ID. Payments are disabled in `vercel.json`. A checkout route exists but is incomplete: no verified webhook, account-linked customer/subscription lifecycle, entitlement enforcement or customer billing portal. Pricing-page values are placeholders. This app is not ready to charge customers. A connected Stripe account was not available for inspecting products, balances, subscriptions or payout readiness; absence of app configuration does not prove the Stripe account is empty.
