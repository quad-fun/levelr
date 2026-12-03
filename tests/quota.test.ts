import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reserveCall, type Counter, type CounterStore } from '../src/lib/ai/quota-core';
function memory() {
  const data = new Map<string, { value: Counter; version: string }>(); let version = 0;
  const store: CounterStore = {
    async read(key) { const current = data.get(key); return current ? { value: { ...current.value }, version: current.version } : null; },
    async write(key, value, previous) { if ((data.get(key)?.version ?? null) !== previous) return false; data.set(key, { value, version: String(++version) }); return true; },
  };
  return { store, data };
}
test('atomic counters cap simultaneous requests, not per-process approximations', async () => {
  const { store, data } = memory();
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => reserveCall(store, 'user', 5, 5, 100000)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 5);
  assert.equal(data.get('user')!.value.count, 5);
});
test('minute limit resets while daily budget remains enforced', async () => {
  const { store } = memory();
  await reserveCall(store, 'user', 2, 1, 100000);
  await assert.rejects(() => reserveCall(store, 'user', 2, 1, 100001), /wait a minute/);
  await reserveCall(store, 'user', 2, 1, 160000);
  await assert.rejects(() => reserveCall(store, 'user', 2, 1, 220000), /Today/);
});
test('storage errors do not silently allow unmetered AI work', async () => {
  await assert.rejects(() => reserveCall({ read: async () => { throw new Error('offline'); }, write: async () => true }, 'user', 10, 3), /offline/);
});
