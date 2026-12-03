import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { encryptBackup, decryptBackup, restoreBackup } from '../src/lib/workspace-backup';
import { browserStorage, unlockBrowserStorage, lockBrowserStorage } from '../src/lib/browser-storage';
class MemoryStorage implements Storage {
  data = new Map<string,string>(); get length() { return this.data.size; } key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; } setItem(k: string,v: string) { this.data.set(k,v); } removeItem(k: string) { this.data.delete(k); } clear() { this.data.clear(); }
}
afterEach(lockBrowserStorage);
const records = { analysis_index: '["one"]', analysis_one: '{"result":{"total_amount":150}}' };
test('password-protected backups round-trip and can be restored under another account key', async () => {
  const backup = await encryptBackup(records, 'a strong backup password');
  assert.ok(!backup.includes('total_amount'));
  const decoded = await decryptBackup(backup, 'a strong backup password'); assert.deepEqual(decoded, records);
  const disk = new MemoryStorage(); unlockBrowserStorage('user_destination', 'ab'.repeat(32), disk); restoreBackup(decoded);
  assert.equal(browserStorage.getItem('analysis_one'), records.analysis_one);
  assert.ok(![...disk.data.values()].join('').includes('total_amount'));
});
test('wrong passwords, tampering, foreign keys and broken indexes are rejected', async () => {
  const backup = await encryptBackup(records, 'a strong backup password');
  await assert.rejects(() => decryptBackup(backup, 'another wrong password'), /incorrect/);
  const envelope = JSON.parse(backup); envelope.data = 'AAAA' + envelope.data.slice(4);
  await assert.rejects(() => decryptBackup(JSON.stringify(envelope), 'a strong backup password'));
  await assert.rejects(() => encryptBackup({ __protoevil: '{}' }, 'a strong backup password'));
  const bad = await encryptBackup({ analysis_index: '["missing"]' }, 'a strong backup password');
  await assert.rejects(() => decryptBackup(bad, 'a strong backup password'));
});
test('failed restore rolls existing workspace back', () => {
  const disk = new MemoryStorage(); unlockBrowserStorage('user_destination', 'ab'.repeat(32), disk);
  browserStorage.setItem('analysis_index', '["original"]'); browserStorage.setItem('analysis_original', '{"retained":true}');
  const original = disk.setItem.bind(disk); let failed = false;
  disk.setItem = (key,value) => { if (!failed && key.endsWith(':analysis_one')) { failed = true; throw new Error('quota'); } original(key,value); };
  assert.throws(() => restoreBackup(records), /quota/);
  assert.equal(browserStorage.getItem('analysis_original'), '{"retained":true}'); assert.equal(browserStorage.getItem('analysis_index'), '["original"]'); assert.equal(browserStorage.getItem('analysis_one'), null);
});
