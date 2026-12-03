import { z } from 'zod';
import { browserStorage, replaceBrowserWorkspace } from './browser-storage';
const envelopeSchema = z.strictObject({ format: z.literal('levelr-workspace'), version: z.literal(1), iterations: z.literal(310000), salt: z.string().max(100), iv: z.string().max(100), data: z.string().max(20000000) });
const recordsSchema = z.record(z.string().regex(/^(analysis_|rfp_|project_|changeorder_|levelr_variance_cache_|mock_data_enabled$|comparison_|workspace_|usage_)/).max(512), z.string().max(5000000));
function encode(bytes: Uint8Array) { let text = ''; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text); }
function decode(text: string) { return Uint8Array.from(atob(text), char => char.charCodeAt(0)); }
async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12 || password.length > 200) throw new Error('Use a backup password between 12 and 200 characters.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, key, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export function workspaceSnapshot(): Record<string, string> {
  const records: Record<string, string> = {};
  for (let i = 0; i < browserStorage.length; i++) {
    const name = browserStorage.key(i)!;
    const value = browserStorage.getItem(name);
    if (value !== null) records[name] = value;
  }
  return recordsSchema.parse(records);
}
export async function encryptBackup(records: Record<string, string>, password: string): Promise<string> {
  const validated = recordsSchema.parse(records);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(password, salt);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('levelr-workspace:v1') }, key, new TextEncoder().encode(JSON.stringify(validated)));
  return JSON.stringify({ format: 'levelr-workspace', version: 1, iterations: 310000, salt: encode(salt), iv: encode(iv), data: encode(new Uint8Array(data)) });
}
export async function decryptBackup(text: string, password: string): Promise<Record<string, string>> {
  if (text.length > 20000000) throw new Error('Backup is too large.');
  const envelope = envelopeSchema.parse(JSON.parse(text));
  const salt = decode(envelope.salt); const iv = decode(envelope.iv);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Invalid backup format.');
  try {
    const key = await keyFor(password, salt);
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('levelr-workspace:v1') }, key, decode(envelope.data));
    const records = recordsSchema.parse(JSON.parse(new TextDecoder().decode(data)));
    validateBackupIndexes(records);
    return records;
  } catch { throw new Error('The password is incorrect or the backup is damaged. Nothing has been restored.'); }
}
export function validateBackupIndexes(records: Record<string, string>) {
  for (const [key, value] of Object.entries(records)) {
    // All Levelr record values are JSON, including primitive demo flags.
    JSON.parse(value);
    if (['analysis_index', 'rfp_index', 'project_index'].includes(key)) {
      const ids: unknown = JSON.parse(value);
      if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !records[`${key.slice(0, -6)}_${id}`])) throw new Error('Backup contains a broken history index.');
    }
  }
}
export function restoreBackup(records: Record<string, string>) {
  const validated = recordsSchema.parse(records); validateBackupIndexes(validated); replaceBrowserWorkspace(validated);
}
