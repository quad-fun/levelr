// Run with a Stripe sandbox key first. Never prints API keys or webhook secrets.
import Stripe from 'stripe';
import { STARTER_PLAN } from '../src/lib/billing/plan';
import { validPrice } from '../src/lib/billing/policy';
const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error('Set STRIPE_SECRET_KEY in an ignored environment file.');
if (key.includes('_live_') && !process.argv.includes('--live')) throw new Error('Live catalog creation requires --live. Use a sandbox key first.');
const stripe = new Stripe(key, { maxNetworkRetries: 1 });
const prices = await stripe.prices.list({ lookup_keys: [STARTER_PLAN.lookupKey], limit: 10 });
let price = prices.data[0];
if (price && !validPrice(price)) throw new Error('Existing lookup key has different pricing. Review it in Stripe before continuing.');
if (!price) {
  const product = await stripe.products.create({ name: 'Levelr Starter', description: `${STARTER_PLAN.extractions} bid extraction attempts per monthly billing period. Unlimited local comparisons and exports of saved bids.`, metadata: { app: 'levelr', plan: 'starter', included_extractions: String(STARTER_PLAN.extractions) } }, { idempotencyKey: 'levelr-starter-10-product-v2' });
  price = await stripe.prices.create({ product: product.id, currency: 'usd', unit_amount: STARTER_PLAN.monthlyPrice * 100, recurring: { interval: 'month' }, tax_behavior: 'exclusive', metadata: { included_extractions: String(STARTER_PLAN.extractions) }, lookup_key: STARTER_PLAN.lookupKey }, { idempotencyKey: 'levelr-starter-10-monthly-price-v2' });
}
console.log(JSON.stringify({ mode: price.livemode ? 'live' : 'sandbox', productId: price.product, STRIPE_PRICE_ID: price.id, monthlyUSD: STARTER_PLAN.monthlyPrice, includedExtractions: STARTER_PLAN.extractions }));
