import 'server-only';
import Stripe from 'stripe';
import { clerkClient } from '@clerk/nextjs/server';
import { createHmac } from 'node:crypto';
import { AnalysisServiceError } from '../ai/errors';
import { paidPeriod, validProjectPrice, reserveAvailableExtraction, type Allowance } from './policy';
import { blobCounterStore } from '../ai/blob-counter-store';
import { STARTER_PLAN } from './plan';
import { paidProjectPacks } from './project-packs';
export function billingEnabled() { return process.env.BILLING_ENABLED === 'true'; }
export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || (process.env.VERCEL_ENV === 'production' && !key.startsWith('sk_live_') && !key.startsWith('rk_live_'))) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Billing is not available yet. Try the free demo.', 503);
  return new Stripe(key, { maxNetworkRetries: 1, timeout: 15000 });
}
export function billingOrigin() {
  const url = new URL(process.env.APP_URL || 'https://www.levelr.app');
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password || (url.protocol !== 'https:' && !(process.env.NODE_ENV !== 'production' && url.hostname === 'localhost'))) throw new Error('Invalid app origin');
  return url.origin;
}
export async function configuredPrice() {
  const id = process.env.STRIPE_PROJECT_PRICE_ID;
  if (!id) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Project Packs are not available yet. Try the free demo.', 503);
  const stripe = stripeClient(); const price = await stripe.prices.retrieve(id);
  if (!validProjectPrice(price)) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Project Pack pricing needs operator attention.', 503);
  return { stripe, price };
}
export async function customerFor(userId: string, create = false) {
  const clerk = await clerkClient(); const user = await clerk.users.getUser(userId);
  const metadataKey = process.env.STRIPE_SECRET_KEY?.includes('_live_') ? 'levelrStripeCustomerLive' : 'levelrStripeCustomerTest';
  const existing = user.privateMetadata[metadataKey];
  const stripe = stripeClient();
  if (typeof existing === 'string') {
    const customer = await stripe.customers.retrieve(existing);
    if (customer.deleted || customer.metadata.clerk_user_id !== userId) throw new Error('Billing account mismatch');
    return { stripe, customerId: customer.id };
  }
  if (!create) return { stripe, customerId: null };
  const email = user.emailAddresses.find(item => item.id === user.primaryEmailAddressId)?.emailAddress;
  if (!email) throw new AnalysisServiceError('BILLING_EMAIL', 'Add a verified primary email before subscribing.', 400);
  const primary = user.emailAddresses.find(item => item.id === user.primaryEmailAddressId);
  if (primary?.verification?.status !== 'verified') throw new AnalysisServiceError('BILLING_EMAIL', 'Verify your primary email before subscribing.', 400);
  const customer = await stripe.customers.create({ email, metadata: { clerk_user_id: userId, app: 'levelr' } }, { idempotencyKey: `levelr-customer-v1:${userId}` });
  await clerk.users.updateUserMetadata(userId, { privateMetadata: { [metadataKey]: customer.id } });
  return { stripe, customerId: customer.id };
}
export async function entitlement(userId: string) {
  if (!billingEnabled()) return { mode: 'pilot' as const, period: null, used: 0, limit: null, allocations: [] as Allowance[], legacy: null, packs: null };
  const { customerId, stripe } = await customerFor(userId);
  if (!customerId) throw new AnalysisServiceError('PURCHASE_REQUIRED', 'Choose a Project Pack to extract your own bids. The interactive demo is free.', 402);
  // Grandfather the original subscription price. Never silently migrate a customer's charge.
  const legacyPriceId = process.env.STRIPE_PRICE_ID;
  const subscriptions = legacyPriceId ? await stripe.subscriptions.list({ customer: customerId, price: legacyPriceId, status: 'active', limit: 100 }) : null;
  const period = subscriptions && legacyPriceId ? paidPeriod(subscriptions.data, legacyPriceId) : null;
  const packPriceId = process.env.STRIPE_PROJECT_PRICE_ID;
  if (packPriceId) await configuredPrice();
  const grants = packPriceId ? await paidProjectPacks(stripe, customerId, userId, packPriceId) : [];
  if (!period && !grants.length) throw new AnalysisServiceError('PURCHASE_REQUIRED', 'No paid Project Pack or active legacy subscription was found. Check a pending payment in billing, or buy a Project Pack.', 402);
  const secret = process.env.STORAGE_ENCRYPTION_SECRET;
  if (!secret) throw new Error('Usage storage unavailable');
  const hash = createHmac('sha256', secret).update(userId).digest('hex');
  const allocations: Allowance[] = [];
  const readUsed = async (key: string, persistent: boolean) => {
    const count = (await blobCounterStore(persistent ? null : 45).read(key))?.value.count ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid billing counter');
    return count;
  };
  let legacy = null;
  if (period) {
    // Keep the existing key unchanged so deployment cannot reset a paid-period counter.
    const key = `system/billing/usage/${hash}/${period.start}.json`;
    const used = await readUsed(key, false);
    allocations.push({ key, used, limit: STARTER_PLAN.extractions, persistent: false });
    legacy = { name: STARTER_PLAN.name, used, limit: STARTER_PLAN.extractions, renewsAt: period.end };
  }
  let packUsed = 0;
  for (const grant of grants) {
    const key = `system/billing/packs/${hash}/${grant.id}.json`;
    const used = await readUsed(key, true);
    allocations.push({ key, used, limit: grant.limit, persistent: true });
    packUsed += used;
  }
  const packLimit = grants.reduce((sum, grant) => sum + grant.limit, 0);
  return { mode: 'paid' as const, period, allocations, legacy, packs: { used: packUsed, limit: packLimit, remaining: Math.max(0, packLimit - packUsed) }, used: allocations.reduce((sum, allowance) => sum + allowance.used, 0), limit: allocations.reduce((sum, allowance) => sum + allowance.limit, 0) };
}
export async function reserveBilledExtraction(userId: string, operation: string, reserveService: () => Promise<void>) {
  const state = await entitlement(userId);
  await reserveService();
  if (state.mode === 'paid') {
    if (operation.startsWith('extract_')) await reserveAvailableExtraction(state.allocations, persistent => blobCounterStore(persistent ? null : 45));
    else if (!state.legacy && !state.allocations.some(allowance => allowance.used < allowance.limit)) throw new AnalysisServiceError('PLAN_LIMIT', 'An available extraction allowance is required for new AI work. Your saved bids and exports remain available.', 429);
  }
}
export function billingError(error: unknown) {
  if (error instanceof AnalysisServiceError) return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: { 'Cache-Control': 'no-store' } });
  console.error('Billing operation failed', error instanceof Error ? error.name : 'UnknownError');
  return Response.json({ error: 'Billing is temporarily unavailable. Please try again later.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
