'use client';

import type { Transaction } from './types';

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const descriptionCategoryMap = new Map<string, string>();

export function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  return entry ? (entry.data as T) : null;
}

export function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { data, updatedAt: Date.now() });
}

export function recordCategorySuggestions(transactions: Transaction[]): void {
  for (const tx of transactions) {
    if (!tx.category_id) continue;
    const descKey = tx.description.trim().toLowerCase();
    if (descKey) {
      descriptionCategoryMap.set(`${tx.type}::${descKey}`, tx.category_id);
    }
    const merchKey = tx.merchant?.trim().toLowerCase();
    if (merchKey) {
      descriptionCategoryMap.set(`${tx.type}::${merchKey}`, tx.category_id);
    }
  }
}

export function suggestCategoryForDescription(
  type: 'income' | 'expense',
  description: string
): string | null {
  const query = description.trim().toLowerCase();
  if (query.length < 2) return null;

  const exact = descriptionCategoryMap.get(`${type}::${query}`);
  if (exact) return exact;

  if (query.length >= 3) {
    for (const [key, catId] of Array.from(descriptionCategoryMap.entries())) {
      if (!key.startsWith(`${type}::`)) continue;
      const storedDesc = key.slice(type.length + 2);
      if (storedDesc.includes(query) || query.includes(storedDesc)) {
        return catId;
      }
    }
  }

  return null;
}
