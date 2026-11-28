import { NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import type { UserId } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import type { Category, RecurringTemplate, Transaction } from '@/lib/types';

export function getBrazilTodayDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function calculateNextDate(
  currentDate: string,
  interval: string,
  recurrenceDay?: number | null
): string {
  const parts = currentDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return currentDate;
  }
  const [y, m, d] = parts;

  switch (interval) {
    case 'daily': {
      const dt = new Date(Date.UTC(y, m - 1, d + 1));
      return dt.toISOString().split('T')[0];
    }
    case 'weekly': {
      const dt = new Date(Date.UTC(y, m - 1, d + 7));
      return dt.toISOString().split('T')[0];
    }
    case 'yearly': {
      const targetYear = y + 1;
      const targetDay = Math.min(recurrenceDay ?? d, daysInMonth(targetYear, m));
      return `${targetYear}-${pad2(m)}-${pad2(targetDay)}`;
    }
    case 'monthly':
    default: {
      const nextMonthTotal = m; // 1-based m -> 0-based m is next month
      const targetYear = y + Math.floor(nextMonthTotal / 12);
      const targetMonth = (nextMonthTotal % 12) + 1;
      const targetDay = Math.min(
        recurrenceDay ?? d,
        daysInMonth(targetYear, targetMonth)
      );
      return `${targetYear}-${pad2(targetMonth)}-${pad2(targetDay)}`;
    }
  }
}

function normalizeKey(description: string, type: string, interval?: string | null): string {
  return `${type}::${description.trim().toLowerCase()}::${interval || 'monthly'}`;
}

function txDayKey(description: string, type: string, date: string): string {
  return `${type}::${description.trim().toLowerCase()}::${date}`;
}

/**
 * Ensures every recurring transaction has a matching recurring_template
 * and materializes any due active templates whose next_date <= today.
 * Returns the user's current active recurring templates.
 */
export async function syncAndMaterializeRecurring(
  userId: UserId
): Promise<RecurringTemplate[]> {
  const today = getBrazilTodayDate();

  if (!isSupabaseConfigured()) {
    const store = getUserStore(userId);
    let dirty = false;

    const templateKeys = new Set(
      store.recurringTemplates.map((t) =>
        normalizeKey(t.description, t.type, t.recurrence_interval)
      )
    );

    // 1. Backfill missing templates from existing recurring transactions
    const recurringGroups = new Map<string, Transaction[]>();
    for (const tx of store.transactions) {
      if (!tx.is_recurring) continue;
      const key = normalizeKey(tx.description, tx.type, tx.recurrence_interval);
      if (!recurringGroups.has(key)) recurringGroups.set(key, []);
      recurringGroups.get(key)!.push(tx);
    }

    for (const [key, txs] of Array.from(recurringGroups.entries())) {
      if (templateKeys.has(key)) continue;
      txs.sort((a: Transaction, b: Transaction) => b.date.localeCompare(a.date));
      const latest = txs[0];
      const interval = latest.recurrence_interval || 'monthly';
      const recDay = latest.recurrence_day ?? Number(latest.date.split('-')[2]);
      const cat =
        latest.category ||
        store.categories.find((c) => c.id === latest.category_id);

      const created: RecurringTemplate = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: latest.type,
        amount: Number(latest.amount),
        description: latest.description,
        category_id: latest.category_id,
        category: cat,
        recurrence_interval: interval,
        recurrence_day: recDay,
        next_date: calculateNextDate(latest.date, interval, recDay),
        is_active: true,
      };
      store.recurringTemplates.push(created);
      templateKeys.add(key);
      dirty = true;
    }

    // 2. Materialize any due active templates up to today
    const existingKeys = new Set(
      store.transactions.map((t) => txDayKey(t.description, t.type, t.date))
    );

    for (const tpl of store.recurringTemplates) {
      if (!tpl.is_active) continue;
      let guard = 0;
      while (tpl.next_date <= today && guard < 120) {
        guard++;
        const k = txDayKey(tpl.description, tpl.type, tpl.next_date);
        if (!existingKeys.has(k)) {
          const cat =
            tpl.category ||
            store.categories.find((c) => c.id === tpl.category_id);
          store.transactions.unshift({
            id: `tx-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: tpl.type,
            amount: Number(tpl.amount),
            description: tpl.description,
            category_id: tpl.category_id,
            category: cat,
            merchant: null,
            date: tpl.next_date,
            time: '08:00:00',
            is_fixed: tpl.type === 'expense',
            is_recurring: true,
            recurrence_interval: tpl.recurrence_interval,
            recurrence_day: tpl.recurrence_day,
            source: 'recurring',
            notes: 'Lançamento recorrente',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          existingKeys.add(k);
        }
        tpl.next_date = calculateNextDate(
          tpl.next_date,
          tpl.recurrence_interval,
          tpl.recurrence_day
        );
        dirty = true;
      }
    }

    if (dirty) {
      saveUserStores();
    }

    return store.recurringTemplates.filter((t) => t.is_active);
  }

  // Supabase mode
  const supabase = createServerClient();

  const [tplRes, recTxRes] = await Promise.all([
    supabase
      .from('recurring_templates')
      .select('*, category:categories(*)')
      .eq('user_id', userId),
    supabase
      .from('transactions')
      .select('*, category:categories(*)')
      .eq('user_id', userId)
      .eq('is_recurring', true)
      .order('date', { ascending: false }),
  ]);

  if (tplRes.error) {
    return [];
  }

  const templates: RecurringTemplate[] = (tplRes.data || []).map((t) => ({
    ...t,
    amount: Number(t.amount),
  }));

  const recurringTxs: Transaction[] = (recTxRes.data || []).map((t) => ({
    ...t,
    amount: Number(t.amount),
  }));

  const templateKeys = new Set(
    templates.map((t) =>
      normalizeKey(t.description, t.type, t.recurrence_interval)
    )
  );

  // 1. Backfill missing templates from recurring transactions created in DB/app
  const recurringGroups = new Map<string, Transaction[]>();
  for (const tx of recurringTxs) {
    const key = normalizeKey(tx.description, tx.type, tx.recurrence_interval);
    if (!recurringGroups.has(key)) recurringGroups.set(key, []);
    recurringGroups.get(key)!.push(tx);
  }

  for (const [key, txs] of Array.from(recurringGroups.entries())) {
    if (templateKeys.has(key)) continue;
    txs.sort((a: Transaction, b: Transaction) => b.date.localeCompare(a.date));
    const latest = txs[0];
    const interval = latest.recurrence_interval || 'monthly';
    const recDay = latest.recurrence_day ?? Number(latest.date.split('-')[2]);
    const nextDate = calculateNextDate(latest.date, interval, recDay);

    const { data: insertedTpl } = await supabase
      .from('recurring_templates')
      .insert({
        user_id: userId,
        type: latest.type,
        amount: latest.amount,
        description: latest.description,
        category_id: latest.category_id || null,
        recurrence_interval: interval,
        recurrence_day: recDay,
        next_date: nextDate,
        is_active: true,
      })
      .select('*, category:categories(*)')
      .single();

    if (insertedTpl) {
      templates.push({ ...insertedTpl, amount: Number(insertedTpl.amount) });
      templateKeys.add(key);
    }
  }

  // 2. Materialize due active templates up to today
  const existingKeys = new Set(
    recurringTxs.map((t) => txDayKey(t.description, t.type, t.date))
  );

  for (const tpl of templates) {
    if (!tpl.is_active) continue;
    let cursor = tpl.next_date;
    let changed = false;
    let guard = 0;

    while (cursor <= today && guard < 120) {
      guard++;
      const k = txDayKey(tpl.description, tpl.type, cursor);
      if (!existingKeys.has(k)) {
        const { error: insErr } = await supabase.from('transactions').insert({
          user_id: userId,
          type: tpl.type,
          amount: tpl.amount,
          description: tpl.description,
          category_id: tpl.category_id || null,
          date: cursor,
          time: '08:00:00',
          is_fixed: tpl.type === 'expense',
          is_recurring: true,
          recurrence_interval: tpl.recurrence_interval,
          recurrence_day: tpl.recurrence_day,
          source: 'recurring',
          notes: 'Lançamento recorrente',
        });
        if (!insErr) {
          existingKeys.add(k);
        }
      }
      cursor = calculateNextDate(
        cursor,
        tpl.recurrence_interval,
        tpl.recurrence_day
      );
      changed = true;
    }

    if (changed) {
      tpl.next_date = cursor;
      await supabase
        .from('recurring_templates')
        .update({ next_date: cursor })
        .eq('id', tpl.id)
        .eq('user_id', userId);
    }
  }

  return templates.filter((t) => t.is_active);
}

/**
 * Generates virtual future recurring transactions within [startDate, endDate]
 * for dates strictly after today so future months reflect upcoming recurring items
 * without prematurely adding unearned income into today's accumulated balance.
 */
export function projectRecurringForPeriod(
  activeTemplates: RecurringTemplate[],
  existingTransactions: Transaction[],
  startDate?: string | null,
  endDate?: string | null
): Transaction[] {
  if (!endDate) return [];
  const today = getBrazilTodayDate();
  if (endDate <= today) return [];

  const minDate = startDate && startDate > today ? startDate : today;
  const existingKeys = new Set(
    existingTransactions.map((t) => txDayKey(t.description, t.type, t.date))
  );
  const projected: Transaction[] = [];

  for (const tpl of activeTemplates) {
    if (!tpl.is_active) continue;
    let cursor = tpl.next_date;
    let guard = 0;

    while (cursor <= today && guard < 240) {
      cursor = calculateNextDate(
        cursor,
        tpl.recurrence_interval,
        tpl.recurrence_day
      );
      guard++;
    }

    let count = 0;
    while (cursor <= endDate && count < 120) {
      count++;
      if (cursor >= minDate && cursor > today) {
        const k = txDayKey(tpl.description, tpl.type, cursor);
        if (!existingKeys.has(k)) {
          projected.push({
            id: `projected:${tpl.id}:${cursor}`,
            type: tpl.type,
            amount: Number(tpl.amount),
            description: tpl.description,
            category_id: tpl.category_id,
            category: tpl.category as Category | undefined,
            merchant: null,
            date: cursor,
            time: '08:00:00',
            is_fixed: tpl.type === 'expense',
            is_recurring: true,
            recurrence_interval: tpl.recurrence_interval,
            recurrence_day: tpl.recurrence_day,
            source: 'recurring',
            notes: 'Lançamento recorrente previsto',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          existingKeys.add(k);
        }
      }
      cursor = calculateNextDate(
        cursor,
        tpl.recurrence_interval,
        tpl.recurrence_day
      );
    }
  }

  return projected;
}

export async function registerRecurringTemplateForTransaction(
  userId: UserId,
  tx: {
    type: 'income' | 'expense';
    amount: number;
    description: string;
    category_id: string | null;
    date: string;
    recurrence_interval: 'daily' | 'weekly' | 'monthly' | 'yearly';
  }
): Promise<void> {
  const recDay = Number(tx.date.split('-')[2]) || 1;
  const nextDate = calculateNextDate(tx.date, tx.recurrence_interval, recDay);

  if (!isSupabaseConfigured()) {
    const store = getUserStore(userId);
    const existing = store.recurringTemplates.find(
      (t) =>
        t.type === tx.type &&
        t.description.trim().toLowerCase() === tx.description.trim().toLowerCase() &&
        t.recurrence_interval === tx.recurrence_interval
    );

    if (existing) {
      existing.amount = Number(tx.amount);
      existing.category_id = tx.category_id || '';
      existing.category = store.categories.find((c) => c.id === tx.category_id);
      existing.is_active = true;
      if (nextDate > existing.next_date) {
        existing.next_date = nextDate;
      }
    } else {
      store.recurringTemplates.push({
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: tx.type,
        amount: Number(tx.amount),
        description: tx.description,
        category_id: tx.category_id || '',
        category: store.categories.find((c) => c.id === tx.category_id),
        recurrence_interval: tx.recurrence_interval,
        recurrence_day: recDay,
        next_date: nextDate,
        is_active: true,
      });
    }
    saveUserStores();
    return;
  }

  const supabase = createServerClient();
  const { data: existingList } = await supabase
    .from('recurring_templates')
    .select('id, next_date')
    .eq('user_id', userId)
    .eq('type', tx.type)
    .ilike('description', tx.description.trim())
    .eq('recurrence_interval', tx.recurrence_interval)
    .limit(1);

  if (existingList && existingList.length > 0) {
    const target = existingList[0];
    await supabase
      .from('recurring_templates')
      .update({
        amount: tx.amount,
        category_id: tx.category_id || null,
        is_active: true,
        next_date: nextDate > target.next_date ? nextDate : target.next_date,
      })
      .eq('id', target.id)
      .eq('user_id', userId);
  } else {
    await supabase.from('recurring_templates').insert({
      user_id: userId,
      type: tx.type,
      amount: tx.amount,
      description: tx.description,
      category_id: tx.category_id || null,
      recurrence_interval: tx.recurrence_interval,
      recurrence_day: recDay,
      next_date: nextDate,
      is_active: true,
    });
  }
}

export async function deactivateMatchingRecurringTemplate(
  userId: UserId,
  tx: {
    type: 'income' | 'expense';
    description: string;
    recurrence_interval?: string | null;
  }
): Promise<void> {
  if (!isSupabaseConfigured()) {
    const store = getUserStore(userId);
    let changed = false;
    for (const tpl of store.recurringTemplates) {
      if (
        tpl.type === tx.type &&
        tpl.description.trim().toLowerCase() === tx.description.trim().toLowerCase() &&
        (!tx.recurrence_interval || tpl.recurrence_interval === tx.recurrence_interval)
      ) {
        tpl.is_active = false;
        changed = true;
      }
    }
    if (changed) saveUserStores();
    return;
  }

  const supabase = createServerClient();
  let q = supabase
    .from('recurring_templates')
    .update({ is_active: false })
    .eq('user_id', userId)
    .eq('type', tx.type)
    .ilike('description', tx.description.trim());

  if (tx.recurrence_interval) {
    q = q.eq('recurrence_interval', tx.recurrence_interval);
  }
  await q;
}

export async function processRecurringForUser(userId: UserId) {
  try {
    const today = getBrazilTodayDate();
    if (!isSupabaseConfigured()) {
      const store = getUserStore(userId);
      const beforeCount = store.transactions.length;
      await syncAndMaterializeRecurring(userId);
      const processed = Math.max(0, store.transactions.length - beforeCount);
      return NextResponse.json({ processed });
    }

    const supabase = createServerClient();
    const { count: beforeCount } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .lte('date', today);

    await syncAndMaterializeRecurring(userId);

    const { count: afterCount } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .lte('date', today);

    const processed = Math.max(0, (afterCount ?? 0) - (beforeCount ?? 0));
    return NextResponse.json({ processed });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
