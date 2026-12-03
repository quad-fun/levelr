import { AnalysisServiceError } from '../ai/errors';
import type { CounterStore } from '../ai/quota-core';
import { STARTER_PLAN } from './plan';
type Subscription = { id: string; status: string; pause_collection?: unknown; items: { data: Array<{ quantity?: number | null; price: { id: string }; current_period_start: number; current_period_end: number }> } };
export function paidPeriod(subscriptions: Subscription[], priceId: string, now = Date.now()) {
  const valid = subscriptions.filter(sub => sub.status === 'active' && !sub.pause_collection).flatMap(sub => sub.items.data.filter(item => item.price.id === priceId && item.quantity === 1 && item.current_period_start * 1000 <= now && item.current_period_end * 1000 > now).map(item => ({ subscriptionId: sub.id, start: item.current_period_start, end: item.current_period_end })));
  return valid.sort((a, b) => b.start - a.start)[0] ?? null;
}
export function validPrice(price: { active: boolean; currency: string; unit_amount: number | null; type: string; metadata?: Record<string,string>; recurring: { interval: string; interval_count: number; usage_type: string } | null }) {
  return price.metadata?.included_extractions === String(STARTER_PLAN.extractions) && price.active && price.currency === 'usd' && price.unit_amount === STARTER_PLAN.monthlyPrice * 100 && price.type === 'recurring' && price.recurring?.interval === 'month' && price.recurring.interval_count === 1 && price.recurring.usage_type === 'licensed';
}
export async function reserveMonthlyExtraction(store: CounterStore, key: string, now = Date.now()) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await store.read(key);
    const count = previous?.value.count ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid billing counter');
    if (count >= STARTER_PLAN.extractions) throw new AnalysisServiceError('PLAN_LIMIT', `You have used this billing month’s ${STARTER_PLAN.extractions} bid extractions. Your saved bids, comparisons and exports remain available.`, 429);
    if (await store.write(key, { count: count + 1, minute: Math.floor(now / 60000), minuteCount: 0 }, previous?.version ?? null)) return;
  }
  throw new AnalysisServiceError('BUSY', 'Usage is busy. Please retry shortly.', 503, 5);
}
