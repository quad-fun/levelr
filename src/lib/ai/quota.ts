import 'server-only';
import { createHmac } from 'node:crypto';
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { privateBlobToken } from '../private-uploads';
import { reserveCall, type Counter, type CounterStore } from './quota-core';
import { AnalysisServiceError } from './errors';
const store: CounterStore = {
  async read(key) {
    const result = await get(key, { access: 'private', token: privateBlobToken(), useCache: false });
    if (!result) return null;
    if (result.statusCode !== 200) throw new Error('Counter unavailable');
    const value = await new Response(result.stream).json() as Counter;
    if (![value.count, value.minute, value.minuteCount].every(Number.isSafeInteger)) throw new Error('Invalid counter');
    return { value, version: result.blob.etag };
  },
  async write(key, value, version) {
    try {
      await put(key, JSON.stringify(value), { token: privateBlobToken(), access: 'private', addRandomSuffix: false, allowOverwrite: version !== null, ...(version ? { ifMatch: version } : {}), contentType: 'application/json', ttlDays: 2, cacheControlMaxAge: 60 });
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError || (error instanceof Error && /already exists/i.test(error.message))) return false;
      throw error;
    }
  },
};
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

export function reserveAIUsage(userId: string) { return reserveUsage(userId, 'ai'); }
export function reserveUploadUsage(userId: string) { return reserveUsage(userId, 'uploads'); }
