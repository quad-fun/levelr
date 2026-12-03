import { browserStorage } from '@/lib/browser-storage';
// src/lib/varianceExplain.ts
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export type VarianceExplanation = {
  key: string;          // hash of {division, scopePath/item, selectedBids, datasetVersion}
  short: string;        // 1–2 sentences (≤ 280 chars)
  long?: string;        // optional detailed text for future use
  at: string;           // ISO timestamp
  model?: string;
  evidenceStatus?: 'unverified_interpretation';       // provenance
};

// Browser-based cache with TTL (works across server instances)
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const CACHE_KEY_PREFIX = 'levelr_variance_cache_';

export function generateCacheKey(opts: {
  rows: Record<string, unknown>[];
  selectedBids: string[];
}): string {
  const payload = {
    rows: opts.rows.map(row => ({
      division: row.division,
      scopePath: row.scopePath || row.item,
      bids: row.bids
      // Exclude varianceAbs and variancePct as they're calculated values that may differ slightly
    })),
    selectedBids: opts.selectedBids.sort(), // normalize order
    v: 'v1' // version for cache invalidation
  };

  const key = bytesToHex(sha256(utf8ToBytes(JSON.stringify(payload)))).substring(0, 16);

  return key;
}

function getCachedExplanation(key: string): VarianceExplanation | null {
  // Check if we're in browser environment
  if (typeof window === 'undefined') return null;

  try {
    const cached = browserStorage.getItem(CACHE_KEY_PREFIX + key);
    if (!cached) return null;

    const parsedCache = JSON.parse(cached);

    // Check if expired
    if (Date.now() > parsedCache.expiry) {
      browserStorage.removeItem(CACHE_KEY_PREFIX + key);
      return null;
    }

    return parsedCache.data;
  } catch (error) {
    console.warn('Error reading from variance cache:', error);
    return null;
  }
}

export function setCachedExplanation(key: string, explanation: VarianceExplanation): void {
  // Check if we're in browser environment
  if (typeof window === 'undefined') return;

  try {
    const cacheEntry = {
      data: explanation,
      expiry: Date.now() + CACHE_TTL_MS
    };

    browserStorage.setItem(CACHE_KEY_PREFIX + key, JSON.stringify(cacheEntry));
    console.log(`💾 Cached variance explanation: ${key}`);
  } catch (error) {
    console.warn('Error writing to variance cache:', error);
  }
}

// Helper function for Excel exports to get cached explanations without triggering LLM calls
export async function getCachedVarianceExplanation(
  rows: Record<string, unknown>[],
  selectedBids: string[]
): Promise<VarianceExplanation | null> {
  const key = generateCacheKey({ rows, selectedBids });
  return getCachedExplanation(key);
}

// Utility function for cache statistics (useful for telemetry)
export function getCacheStats(): {
  size: number;
  entries: Array<{ key: string; at: string; chars: number }>;
} {
  // Check if we're in browser environment
  if (typeof window === 'undefined') {
    return { size: 0, entries: [] };
  }

  const entries: Array<{ key: string; at: string; chars: number }> = [];
  let size = 0;

  try {
    for (let i = 0; i < browserStorage.length; i++) {
      const key = browserStorage.key(i);
      if (key && key.startsWith(CACHE_KEY_PREFIX)) {
        const cached = browserStorage.getItem(key);
        if (cached) {
          try {
            const parsedCache = JSON.parse(cached);
            // Check if expired
            if (Date.now() <= parsedCache.expiry) {
              const shortKey = key.replace(CACHE_KEY_PREFIX, '');
              entries.push({
                key: shortKey,
                at: parsedCache.data.at,
                chars: parsedCache.data.short.length
              });
              size++;
            } else {
              // Clean up expired entries
              browserStorage.removeItem(key);
            }
          } catch {
            // Invalid cache entry, remove it
            browserStorage.removeItem(key);
          }
        }
      }
    }
  } catch (error) {
    console.warn('Error reading cache stats:', error);
  }

  return { size, entries };
}