import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes } from '@noble/ciphers/utils.js';

type Session = { userId: string; key: Uint8Array; storage: Storage };
let session: Session | null = null;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function unlockBrowserStorage(userId: string, keyHex: string, storage: Storage = window.localStorage) {
  lockBrowserStorage();
  const key = hexToBytes(keyHex);
  if (!/^user_[a-zA-Z0-9]+$/.test(userId) || key.length !== 32) throw new Error('Invalid storage session');
  session = { userId, key, storage };
}
export function lockBrowserStorage() {
  session?.key.fill(0);
  session = null;
}
function current() {
  if (!session) throw new Error('Sign in to access saved data');
  return session;
}
function prefix(userId: string) { return `levelr:v1:${userId}:`; }

// Existing synchronous callers use this account-scoped, authenticated-encryption
// adapter. Legacy plaintext records have unknown ownership and are not imported.
export const browserStorage = {
  getItem(key: string): string | null {
    const s = current();
    const name = prefix(s.userId) + key;
    const stored = s.storage.getItem(name);
    if (!stored) return null;
    const envelope = JSON.parse(stored) as { v: number; nonce: string; data: string };
    if (envelope.v !== 1) throw new Error('Unsupported saved data format');
    return decoder.decode(gcm(s.key, hexToBytes(envelope.nonce), encoder.encode(name)).decrypt(hexToBytes(envelope.data)));
  },
  setItem(key: string, value: string) {
    const s = current();
    const name = prefix(s.userId) + key;
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const data = gcm(s.key, nonce, encoder.encode(name)).encrypt(encoder.encode(value));
    s.storage.setItem(name, JSON.stringify({ v: 1, nonce: bytesToHex(nonce), data: bytesToHex(data) }));
  },
  removeItem(key: string) {
    const s = current();
    s.storage.removeItem(prefix(s.userId) + key);
  },
  key(index: number): string | null { return keys()[index] ?? null; },
  get length() { return keys().length; },
};
function keys() {
  const s = current();
  const p = prefix(s.userId);
  const result: string[] = [];
  for (let i = 0; i < s.storage.length; i++) {
    const key = s.storage.key(i);
    if (key?.startsWith(p)) result.push(key.slice(p.length));
  }
  return result;
}

export function legacyHistoryKeys(): string[] {
  const { storage } = current();
  const result: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && /^(analysis_|rfp_|project_|changeorder_|levelr_variance_cache_|mock_data_enabled$)/.test(key)) result.push(key);
  }
  return result;
}

// Only called after the user explicitly assigns their old, unowned history to
// this account. Keep all originals if any encrypted write fails (e.g. quota).
export function importLegacyHistory() {
  const { storage } = current();
  const legacyKeys = legacyHistoryKeys();
  for (const key of legacyKeys) {
    const value = storage.getItem(key);
    if (value === null) continue;
    const existing = browserStorage.getItem(key);
    if (existing && existing !== value) {
      const oldValue = JSON.parse(value);
      const newValue = JSON.parse(existing);
      if (!Array.isArray(oldValue) || !Array.isArray(newValue)) throw new Error('Conflicting saved records. Export your history before importing.');
      browserStorage.setItem(key, JSON.stringify([...new Set([...newValue, ...oldValue])]));
    } else {
      browserStorage.setItem(key, value);
    }
  }
  legacyKeys.forEach(key => storage.removeItem(key));
}

// Atomic at the adapter level: roll back every affected ciphertext on failure.
export function updateBrowserRecords(records: Record<string, string>, remove: string[] = []) {
  const s = current();
  const affected = new Set([...Object.keys(records), ...remove]);
  const originals = new Map([...affected].map(key => [key, s.storage.getItem(prefix(s.userId) + key)]));
  try {
    for (const key of remove) browserStorage.removeItem(key);
    for (const [key, value] of Object.entries(records)) browserStorage.setItem(key, value);
  } catch (error) {
    for (const key of affected) s.storage.removeItem(prefix(s.userId) + key);
    for (const [key, value] of originals) if (value !== null) s.storage.setItem(prefix(s.userId) + key, value);
    throw error;
  }
}
export function replaceBrowserWorkspace(records: Record<string, string>) {
  updateBrowserRecords(records, keys());
}
