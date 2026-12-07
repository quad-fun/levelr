import 'server-only';
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { privateBlobToken } from '../private-uploads';
import type { Counter, CounterStore } from './quota-core';
export function blobCounterStore(ttlDays: number | null = 2): CounterStore { return {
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
      await put(key, JSON.stringify(value), { token: privateBlobToken(), access: 'private', addRandomSuffix: false, allowOverwrite: version !== null, ...(version ? { ifMatch: version } : {}), contentType: 'application/json', ...(ttlDays === null ? {} : { ttlDays }), cacheControlMaxAge: 60 });
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError || (error instanceof Error && /already exists/i.test(error.message))) return false;
      throw error;
    }
  },
}; }
