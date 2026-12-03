import 'server-only';
import { createHmac } from 'node:crypto';
import { reserveCall } from './quota-core';
import { AnalysisServiceError } from './errors';
import { blobCounterStore } from './blob-counter-store';
import { entitlement, reserveBilledExtraction } from '../billing/stripe';
const store = blobCounterStore();
function limit(name: string, fallback: number) {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(n) || n < 1 || n > 10000) throw new Error('Invalid usage configuration');
  return n;
}
async function reserveUsage(userId: string, category: 'ai' | 'uploads') {
  try {
    const secret = process.env.STORAGE_ENCRYPTION_SECRET;
    if (!secret) throw new Error('Missing secret');
    const day = new Date().toISOString().slice(0, 10);
    const user = createHmac('sha256', secret).update(userId).digest('hex');
    await reserveCall(store, `system/usage/${category}/${day}/global.json`, limit(category === 'ai' ? 'AI_GLOBAL_DAILY_LIMIT' : 'UPLOAD_GLOBAL_DAILY_LIMIT', category === 'ai' ? 100 : 50), 30);
    await reserveCall(store, `system/usage/${category}/${day}/${user}.json`, limit(category === 'ai' ? 'AI_USER_DAILY_LIMIT' : 'UPLOAD_USER_DAILY_LIMIT', 10), 5);
  } catch (error) {
    if (error instanceof AnalysisServiceError) throw error;
    throw new AnalysisServiceError('USAGE_UNAVAILABLE', 'Usage protection is temporarily unavailable. Please try again later.', 503);
  }
}

export async function reserveAIUsage(userId: string, operation: string) { await reserveBilledExtraction(userId, operation, () => reserveUsage(userId, 'ai')); }
export async function reserveUploadUsage(userId: string) { await entitlement(userId); await reserveUsage(userId, 'uploads'); }
