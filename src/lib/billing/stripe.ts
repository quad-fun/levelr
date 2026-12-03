import 'server-only';
import Stripe from 'stripe';
import { clerkClient } from '@clerk/nextjs/server';
import { createHmac } from 'node:crypto';
import { AnalysisServiceError } from '../ai/errors';
import { paidPeriod, validPrice, reserveMonthlyExtraction } from './policy';
import { blobCounterStore } from '../ai/blob-counter-store';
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
  const id = process.env.STRIPE_PRICE_ID;
  if (!id) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Subscriptions are not available yet. Try the free demo.', 503);
  const stripe = stripeClient(); const price = await stripe.prices.retrieve(id);
  if (!validPrice(price)) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Subscription pricing needs operator attention.', 503);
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
  if (!billingEnabled()) return { mode: 'pilot' as const, period: null, used: 0 };
  const { customerId, stripe } = await customerFor(userId);
  if (!customerId) throw new AnalysisServiceError('SUBSCRIPTION_REQUIRED', 'Subscribe to Starter to extract your own bids. The sample demo is free.', 402);
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) throw new AnalysisServiceError('BILLING_CONFIGURATION', 'Subscription setup is incomplete.', 503);
  const subscriptions = await stripe.subscriptions.list({ customer: customerId, price: priceId, status: 'active', limit: 100 });
  const period = paidPeriod(subscriptions.data, priceId);
  if (!period) throw new AnalysisServiceError('SUBSCRIPTION_REQUIRED', 'An active Starter subscription is required for new extractions. Manage billing to check payment or renewal.', 402);
  const secret = process.env.STORAGE_ENCRYPTION_SECRET;
  if (!secret) throw new Error('Usage storage unavailable');
  const hash = createHmac('sha256', secret).update(userId).digest('hex');
  // Account + billing-period start: cancel/resubscribe cannot reset the same period.
  const key = `system/billing/usage/${hash}/${period.start}.json`;
  const current = await blobCounterStore(45).read(key);
  return { mode: 'paid' as const, period, used: current?.value.count ?? 0, key };
}
export async function reserveBilledExtraction(userId: string, operation: string, reserveService: () => Promise<void>) {
  const state = await entitlement(userId);
  await reserveService();
  if (state.mode === 'paid' && operation.startsWith('extract_')) await reserveMonthlyExtraction(blobCounterStore(45), state.key!);
}
export function billingError(error: unknown) {
  if (error instanceof AnalysisServiceError) return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: { 'Cache-Control': 'no-store' } });
  console.error('Billing operation failed', error instanceof Error ? error.name : 'UnknownError');
  return Response.json({ error: 'Billing is temporarily unavailable. Please try again later.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
