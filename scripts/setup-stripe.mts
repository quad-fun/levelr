// Run with a sandbox key first. Never prints credentials or signing secrets.
import Stripe from 'stripe';
import { PROJECT_PACK, TEAM_PLAN } from '../src/lib/billing/plan';
import { validProjectPrice } from '../src/lib/billing/policy';
const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error('Set STRIPE_SECRET_KEY in an ignored environment file.');
if (key.includes('_live_') && !process.argv.includes('--live')) throw new Error('Live catalog creation requires --live. Use a sandbox key first.');
const stripe = new Stripe(key, { maxNetworkRetries: 1 });
for (const plan of [
  { id: 'project', name: PROJECT_PACK.name, price: PROJECT_PACK.price, extractions: PROJECT_PACK.extractions, lookupKey: PROJECT_PACK.lookupKey, recurring: false },
  { id: 'team', name: TEAM_PLAN.name, price: TEAM_PLAN.monthlyPrice, extractions: TEAM_PLAN.extractions, lookupKey: TEAM_PLAN.lookupKey, recurring: true },
]) {
  const prices = await stripe.prices.list({ lookup_keys: [plan.lookupKey], limit: 10 });
  let price = prices.data[0];
  if (!price) {
    const product = await stripe.products.create({ name: `Levelr ${plan.name}`, description: plan.recurring ? 'Team rollout by enquiry. Features and launch timing agreed before payment; self-service Team checkout is not enabled.' : 'One-time purchase of 20 bid extraction attempts. No subscription or automatic renewal. Credits do not expire. History remains on your device.', metadata: { app: 'levelr', plan: plan.id, included_extractions: String(plan.extractions), sales_motion: plan.recurring ? 'contact' : 'checkout' } }, { idempotencyKey: `levelr-${plan.id}-product-v1` });
    price = await stripe.prices.create({ product: product.id, currency: 'usd', unit_amount: plan.price * 100, ...(plan.recurring ? { recurring: { interval: 'month' as const } } : {}), tax_behavior: 'exclusive', metadata: { app: 'levelr', plan: plan.id, included_extractions: String(plan.extractions) }, lookup_key: plan.lookupKey }, { idempotencyKey: `levelr-${plan.id}-price-v1` });
  }
  if (plan.id === 'project' ? !validProjectPrice(price) : !(price.active && price.unit_amount === plan.price * 100 && price.currency === 'usd' && price.type === 'recurring' && price.recurring?.interval === 'month' && price.recurring.interval_count === 1 && price.metadata.plan === 'team' && price.metadata.included_extractions === '100')) throw new Error('Existing lookup key has different pricing. Review it in Stripe before continuing.');
  console.log(JSON.stringify({ plan: plan.id, mode: price.livemode ? 'live' : 'sandbox', productId: price.product, priceId: price.id, usd: plan.price, extractions: plan.extractions, selfServiceCheckout: !plan.recurring }));
}
