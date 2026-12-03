import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { browserStorage, unlockBrowserStorage, lockBrowserStorage } from '../src/lib/browser-storage';
import { ownedUploadPath } from '../src/lib/upload-policy';

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
}
const alice = 'user_alice';
const bob = 'user_bob';
const akey = 'ab'.repeat(32);
const bkey = 'cd'.repeat(32);
afterEach(lockBrowserStorage);

test('account isolation persists across sign-out and unlock, with no plaintext on disk', () => {
  const disk = new MemoryStorage();
  unlockBrowserStorage(alice, akey, disk);
  browserStorage.setItem('analysis_index', JSON.stringify(['private-bid']));
  const encrypted = disk.getItem('levelr:v1:user_alice:analysis_index')!;
  assert.ok(!encrypted.includes('private-bid'));
  lockBrowserStorage();
  assert.throws(() => browserStorage.getItem('analysis_index'), /Sign in/);
  unlockBrowserStorage(bob, bkey, disk);
  assert.equal(browserStorage.getItem('analysis_index'), null);
  assert.equal(browserStorage.length, 0);
  browserStorage.setItem('analysis_index', 'bob-only');
  unlockBrowserStorage(alice, akey, disk);
  assert.equal(browserStorage.getItem('analysis_index'), '["private-bid"]');
  assert.equal(browserStorage.length, 1);
});

test('ciphertext tampering and moving a record to another key are rejected', () => {
  const disk = new MemoryStorage();
  unlockBrowserStorage(alice, akey, disk);
  browserStorage.setItem('project_one', 'secret');
  const name = 'levelr:v1:user_alice:project_one';
  const encrypted = disk.getItem(name)!;
  disk.setItem('levelr:v1:user_alice:project_two', encrypted);
  assert.throws(() => browserStorage.getItem('project_two'));
  const envelope = JSON.parse(encrypted);
  envelope.data = (envelope.data[0] === '0' ? '1' : '0') + envelope.data.slice(1);
  disk.setItem(name, JSON.stringify(envelope));
  assert.throws(() => browserStorage.getItem('project_one'));
});

test('legacy plaintext is not silently assigned to the next signed-in account', () => {
  const disk = new MemoryStorage();
  disk.setItem('analysis_index', '["legacy-bid"]');
  unlockBrowserStorage(alice, akey, disk);
  assert.equal(browserStorage.getItem('analysis_index'), null);
  assert.equal(browserStorage.length, 0);
  assert.equal(disk.getItem('analysis_index'), '["legacy-bid"]');
});

test('nonce changes on every write and deletion affects only the active user', () => {
  const disk = new MemoryStorage();
  unlockBrowserStorage(alice, akey, disk);
  browserStorage.setItem('rfp_one', 'same content');
  const first = disk.getItem('levelr:v1:user_alice:rfp_one');
  browserStorage.setItem('rfp_one', 'same content');
  assert.notEqual(first, disk.getItem('levelr:v1:user_alice:rfp_one'));
  unlockBrowserStorage(bob, bkey, disk);
  browserStorage.removeItem('rfp_one');
  unlockBrowserStorage(alice, akey, disk);
  assert.equal(browserStorage.getItem('rfp_one'), 'same content');
});

test('upload ownership rejects other users, URLs, traversal and encoded separators', () => {
  assert.equal(ownedUploadPath('temp/user_alice/uuid.pdf', alice), 'temp/user_alice/uuid.pdf');
  for (const path of ['temp/user_bob/uuid.pdf', 'https://example.com/file', 'https://a.private.blob.vercel-storage.com/temp/user_alice/file', 'temp/user_alice/../bob/file', 'temp/user_alice/a%2fb', 'temp/user_alice//file', 'temp/user_alice/a?x=1', null]) {
    assert.throws(() => ownedUploadPath(path, alice));
  }
});

test('legacy import needs an unlocked account and merges indexes without exposing another account', async () => {
  const { importLegacyHistory, legacyHistoryKeys } = await import('../src/lib/browser-storage');
  assert.throws(() => importLegacyHistory(), /Sign in/);
  const disk = new MemoryStorage();
  disk.setItem('analysis_index', '["old"]');
  disk.setItem('analysis_old', '{"total":123}');
  unlockBrowserStorage(alice, akey, disk);
  browserStorage.setItem('analysis_index', '["new"]');
  assert.equal(legacyHistoryKeys().length, 2);
  importLegacyHistory();
  assert.equal(disk.getItem('analysis_old'), null);
  assert.equal(browserStorage.getItem('analysis_old'), '{"total":123}');
  assert.deepEqual(JSON.parse(browserStorage.getItem('analysis_index')!), ['new', 'old']);
  unlockBrowserStorage(bob, bkey, disk);
  assert.equal(browserStorage.getItem('analysis_old'), null);
});

test('failed legacy import keeps original plaintext records intact', async () => {
  const { importLegacyHistory } = await import('../src/lib/browser-storage');
  const disk = new MemoryStorage();
  disk.setItem('analysis_index', '["old"]');
  disk.setItem('analysis_old', '{"total":123}');
  unlockBrowserStorage(alice, akey, disk);
  const originalSet = disk.setItem.bind(disk);
  disk.setItem = (key, value) => {
    if (key.endsWith(':analysis_old')) throw new Error('Storage quota exceeded');
    originalSet(key, value);
  };
  assert.throws(() => importLegacyHistory(), /quota/);
  assert.equal(disk.getItem('analysis_index'), '["old"]');
  assert.equal(disk.getItem('analysis_old'), '{"total":123}');
});

test('saved history retains more than the former silent fifty-record cap', async () => {
  const { saveAnalysis, getSavedAnalyses, getAnalysis } = await import('../src/lib/storage');
  const disk = new MemoryStorage(); unlockBrowserStorage('user_retention', 'ef'.repeat(32), disk);
  const first = saveAnalysis({ contractor_name: 'First', total_amount: 100, discipline: 'construction', csi_divisions: {} });
  for (let i=0;i<55;i++) saveAnalysis({ contractor_name: `Bid ${i}`, total_amount: 100+i, discipline: 'construction', csi_divisions: {} });
  assert.equal(getSavedAnalyses().length,56); assert.equal(getAnalysis(first)?.result.contractor_name,'First');
});
