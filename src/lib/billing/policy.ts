import { AnalysisServiceError } from '../ai/errors';
import type { CounterStore } from '../ai/quota-core';
import { STARTER_PLAN, PROJECT_PACK } from './plan';
type Subscription = { id: string; status: string; pause_collection?: unknown; items: { data: Array<{ quantity?: number | null; price: { id: string }; current_period_start: number; current_period_end: number }> } };
export function paidPeriod(subscriptions: Subscription[], priceId: string, now = Date.now()) {
  const valid = subscriptions.filter(sub => sub.status === 'active' && !sub.pause_collection).flatMap(sub => sub.items.data.filter(item => item.price.id === priceId && item.quantity === 1 && item.current_period_start * 1000 <= now && item.current_period_end * 1000 > now).map(item => ({ subscriptionId: sub.id, start: item.current_period_start, end: item.current_period_end })));
  return valid.sort((a, b) => b.start - a.start)[0] ?? null;
}
export function validPrice(price: { active: boolean; currency: string; unit_amount: number | null; type: string; metadata?: Record<string,string>; recurring: { interval: string; interval_count: number; usage_type: string } | null }) {
  return price.metadata?.included_extractions === String(STARTER_PLAN.extractions) && price.active && price.currency === 'usd' && price.unit_amount === STARTER_PLAN.monthlyPrice * 100 && price.type === 'recurring' && price.recurring?.interval === 'month' && price.recurring.interval_count === 1 && price.recurring.usage_type === 'licensed';
}
export function validProjectPrice(price: Parameters<typeof validPrice>[0]) {
  return price.active && price.currency === 'usd' && price.unit_amount === PROJECT_PACK.price * 100 && price.type === 'one_time' && price.recurring === null && price.metadata?.app === 'levelr' && price.metadata.plan === 'project' && price.metadata.included_extractions === String(PROJECT_PACK.extractions);
}
export async function reserveAllowance(store: CounterStore, key: string, limit: number, message: string, now = Date.now()) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await store.read(key);
    const count = previous?.value.count ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid billing counter');
    if (count >= limit) throw new AnalysisServiceError('PLAN_LIMIT', message, 429);
    if (await store.write(key, { count: count + 1, minute: Math.floor(now / 60000), minuteCount: 0 }, previous?.version ?? null)) return;
  }
  throw new AnalysisServiceError('BUSY', 'Usage is busy. Please retry shortly.', 503, 5);
}

export async function reserveMonthlyExtraction(store: CounterStore, key: string, now = Date.now()) {
  return reserveAllowance(store, key, STARTER_PLAN.extractions, `You have used this billing month’s ${STARTER_PLAN.extractions} bid extractions. Your saved bids, comparisons and exports remain available.`, now);
}
export type Allowance = { key: string; limit: number; used: number; persistent: boolean };
export async function reserveAvailableExtraction(allowances: Allowance[], storeFor: (persistent: boolean) => CounterStore) {
  for (const allowance of allowances) {
    try {
      await reserveAllowance(storeFor(allowance.persistent), allowance.key, allowance.limit, 'This allowance has been used.');
      return;
    } catch (error) {
      if (!(error instanceof AnalysisServiceError) || error.code !== 'PLAN_LIMIT') throw error;
    }
  }
  throw new AnalysisServiceError('PLAN_LIMIT', 'You have used your available bid extractions. Buy another Project Pack to extract more. Saved bids, comparisons and exports remain available.', 429);
}
