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
      const nextMonthTotal = m;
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

const syncInFlight = new Map<UserId, Promise<RecurringTemplate[]>>();

export async function syncAndMaterializeRecurring(
  userId: UserId
): Promise<RecurringTemplate[]> {
  const existing = syncInFlight.get(userId);
  if (existing) {
    return existing;
  }

  const run = runSyncAndMaterializeRecurring(userId).finally(() => {
    syncInFlight.delete(userId);
  });
  syncInFlight.set(userId, run);
  return run;
}

async function runSyncAndMaterializeRecurring(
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
        wallet_id: latest.wallet_id ?? null,
        recurrence_interval: interval,
        recurrence_day: recDay,
        next_date: calculateNextDate(latest.date, interval, recDay),
        is_active: true,
      };
      store.recurringTemplates.push(created);
      templateKeys.add(key);
      dirty = true;
    }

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
          const wallet = tpl.wallet_id
            ? store.wallets.find((w) => w.id === tpl.wallet_id)
            : undefined;
          store.transactions.unshift({
            id: `tx-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: tpl.type,
            amount: Number(tpl.amount),
            description: tpl.description,
            category_id: tpl.category_id,
            category: cat,
            wallet_id: tpl.wallet_id ?? null,
            wallet,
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

    return store.recurringTemplates;
  }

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

    const insertPayload: Record<string, unknown> = {
      user_id: userId,
      type: latest.type,
      amount: latest.amount,
      description: latest.description,
      category_id: latest.category_id || null,
      wallet_id: latest.wallet_id || null,
      recurrence_interval: interval,
      recurrence_day: recDay,
      next_date: nextDate,
      is_active: true,
    };

    let { data: insertedTpl, error: insTplErr } = await supabase
      .from('recurring_templates')
      .insert(insertPayload)
      .select('*, category:categories(*)')
      .single();

    if (insTplErr && insTplErr.message.toLowerCase().includes('wallet_id')) {
      delete insertPayload.wallet_id;
      const retry = await supabase
        .from('recurring_templates')
        .insert(insertPayload)
        .select('*, category:categories(*)')
        .single();
      insertedTpl = retry.data;
    }

    if (insertedTpl) {
      templates.push({ ...insertedTpl, amount: Number(insertedTpl.amount) });
      templateKeys.add(key);
    }
  }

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
        const txPayload: Record<string, unknown> = {
          user_id: userId,
          type: tpl.type,
          amount: tpl.amount,
          description: tpl.description,
          category_id: tpl.category_id || null,
          wallet_id: tpl.wallet_id || null,
          date: cursor,
          time: '08:00:00',
          is_fixed: tpl.type === 'expense',
          is_recurring: true,
          recurrence_interval: tpl.recurrence_interval,
          recurrence_day: tpl.recurrence_day,
          source: 'recurring',
          notes: 'Lançamento recorrente',
        };
        let { error: insErr } = await supabase.from('transactions').insert(txPayload);
        if (insErr && insErr.message.toLowerCase().includes('wallet_id')) {
          delete txPayload.wallet_id;
          const retry = await supabase.from('transactions').insert(txPayload);
          insErr = retry.error;
        }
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

  return templates;
}

export function markDisabledRecurringTransactions(
  allTemplates: RecurringTemplate[],
  transactions: Transaction[]
): Transaction[] {
  const today = getBrazilTodayDate();
  const activeKeys = new Set(
    allTemplates
      .filter((t) => t.is_active)
      .map((t) => normalizeKey(t.description, t.type, t.recurrence_interval))
  );
  const disabledKeys = new Set(
    allTemplates
      .filter((t) => !t.is_active)
      .map((t) => normalizeKey(t.description, t.type, t.recurrence_interval))
  );

  return transactions.map((tx) => {
    if (tx.is_disabled_recurring) return tx;
    if (!tx.is_recurring) return tx;
    const key = normalizeKey(tx.description, tx.type, tx.recurrence_interval);
    const isDisabled = !activeKeys.has(key) && disabledKeys.has(key);
    if (isDisabled && (tx.id.startsWith('projected:') || tx.date > today || tx.is_paid === false)) {
      return { ...tx, is_disabled_recurring: true };
    }
    return tx;
  });
}

/**
 * Generates virtual future recurring transactions within [startDate, endDate]
 * for dates strictly after today. Disabled recurring templates are still included
 * with `is_disabled_recurring: true` so they remain visible without counting in totals.
 */
export function projectRecurringForPeriod(
  allTemplates: RecurringTemplate[],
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

  for (const tpl of allTemplates) {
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
            wallet_id: tpl.wallet_id ?? null,
            merchant: null,
            date: cursor,
            time: '08:00:00',
            is_fixed: tpl.type === 'expense',
            is_recurring: true,
            is_disabled_recurring: !tpl.is_active,
            recurrence_interval: tpl.recurrence_interval,
            recurrence_day: tpl.recurrence_day,
            is_paid: false,
            payment_status: 'upcoming',
            source: 'recurring',
            notes: tpl.is_active ? 'Lançamento recorrente previsto' : 'Recorrência desativada',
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
    wallet_id?: string | null;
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
      existing.wallet_id = tx.wallet_id ?? existing.wallet_id ?? null;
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
        wallet_id: tx.wallet_id ?? null,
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
    const updPayload: Record<string, unknown> = {
      amount: tx.amount,
      category_id: tx.category_id || null,
      wallet_id: tx.wallet_id || null,
      is_active: true,
      next_date: nextDate > target.next_date ? nextDate : target.next_date,
    };
    const { error } = await supabase
      .from('recurring_templates')
      .update(updPayload)
      .eq('id', target.id)
      .eq('user_id', userId);
    if (error && error.message.toLowerCase().includes('wallet_id')) {
      delete updPayload.wallet_id;
      await supabase
        .from('recurring_templates')
        .update(updPayload)
        .eq('id', target.id)
        .eq('user_id', userId);
    }
  } else {
    const insPayload: Record<string, unknown> = {
      user_id: userId,
      type: tx.type,
      amount: tx.amount,
      description: tx.description,
      category_id: tx.category_id || null,
      wallet_id: tx.wallet_id || null,
      recurrence_interval: tx.recurrence_interval,
      recurrence_day: recDay,
      next_date: nextDate,
      is_active: true,
    };
    const { error } = await supabase.from('recurring_templates').insert(insPayload);
    if (error && error.message.toLowerCase().includes('wallet_id')) {
      delete insPayload.wallet_id;
      await supabase.from('recurring_templates').insert(insPayload);
    }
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

/**
 * Deletes a recurring series across ALL months (removes template + all matching recurring transactions).
 */
export async function deleteRecurringSeries(
  userId: UserId,
  opts: {
    templateId?: string;
    type?: 'income' | 'expense';
    description?: string;
    recurrence_interval?: string | null;
  }
): Promise<void> {
  let targetType = opts.type;
  let targetDesc = opts.description?.trim();
  let targetInterval = opts.recurrence_interval;

  if (!isSupabaseConfigured()) {
    const store = getUserStore(userId);
    if (opts.templateId) {
      const tpl = store.recurringTemplates.find((t) => t.id === opts.templateId);
      if (tpl) {
        targetType = tpl.type;
        targetDesc = tpl.description.trim();
        targetInterval = tpl.recurrence_interval;
      }
      store.recurringTemplates = store.recurringTemplates.filter(
        (t) => t.id !== opts.templateId
      );
    }

    if (targetType && targetDesc) {
      const lowerDesc = targetDesc.toLowerCase();
      store.recurringTemplates = store.recurringTemplates.filter(
        (t) =>
          !(
            t.type === targetType &&
            t.description.trim().toLowerCase() === lowerDesc &&
            (!targetInterval || t.recurrence_interval === targetInterval)
          )
      );
      store.transactions = store.transactions.filter(
        (t) =>
          !(
            t.is_recurring &&
            t.type === targetType &&
            t.description.trim().toLowerCase() === lowerDesc
          )
      );
    }
    saveUserStores();
    return;
  }

  const supabase = createServerClient();

  if (opts.templateId) {
    const { data: tpl } = await supabase
      .from('recurring_templates')
      .select('id, type, description, recurrence_interval')
      .eq('id', opts.templateId)
      .eq('user_id', userId)
      .maybeSingle();

    if (tpl) {
      targetType = tpl.type;
      targetDesc = tpl.description.trim();
      targetInterval = tpl.recurrence_interval;
    }

    await supabase
      .from('recurring_templates')
      .delete()
      .eq('id', opts.templateId)
      .eq('user_id', userId);
  }

  if (targetType && targetDesc) {
    let tplDel = supabase
      .from('recurring_templates')
      .delete()
      .eq('user_id', userId)
      .eq('type', targetType)
      .ilike('description', targetDesc);
    if (targetInterval) {
      tplDel = tplDel.eq('recurrence_interval', targetInterval);
    }
    await tplDel;

    await supabase
      .from('transactions')
      .delete()
      .eq('user_id', userId)
      .eq('is_recurring', true)
      .eq('type', targetType)
      .ilike('description', targetDesc);
  }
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
