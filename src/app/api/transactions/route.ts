import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import {
  calculateNextDate,
  syncAndMaterializeRecurring,
  projectRecurringForPeriod,
  registerRecurringTemplateForTransaction,
  deactivateMatchingRecurringTemplate,
  deleteRecurringSeries,
} from '@/lib/recurring';
import type { Transaction, Wallet } from '@/lib/types';

function splitInstallments(totalAmount: number, count: number): number[] {
  const totalCents = Math.round(totalAmount * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, i) => {
    const cents = baseCents + (i < remainder ? 1 : 0);
    return cents / 100;
  });
}

function attachWallets(list: Transaction[], wallets: Wallet[]): Transaction[] {
  if (!wallets || wallets.length === 0) return list;
  const walletMap = new Map(wallets.map((w) => [w.id, w]));
  return list.map((t) =>
    t.wallet_id && !t.wallet ? { ...t, wallet: walletMap.get(t.wallet_id) } : t
  );
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const type = searchParams.get('type');
    const category_id = searchParams.get('category_id');
    const wallet_id = searchParams.get('wallet_id');
    const source = searchParams.get('source');
    const search = searchParams.get('search');
    const needsReview = searchParams.get('needs_review');

    const activeTemplates = await syncAndMaterializeRecurring(user.id);

    const applyFilters = (list: Transaction[]) => {
      let filtered = list;
      if (startDate) filtered = filtered.filter((t) => t.date >= startDate);
      if (endDate) filtered = filtered.filter((t) => t.date <= endDate);
      if (type) filtered = filtered.filter((t) => t.type === type);
      if (category_id) filtered = filtered.filter((t) => t.category_id === category_id);
      if (wallet_id) filtered = filtered.filter((t) => t.wallet_id === wallet_id);
      if (source) filtered = filtered.filter((t) => t.source === source);
      if (needsReview === 'true') filtered = filtered.filter((t) => Boolean(t.needs_review));
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(
          (t) =>
            t.description.toLowerCase().includes(q) ||
            (t.merchant && t.merchant.toLowerCase().includes(q))
        );
      }
      return filtered;
    };

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const projected = projectRecurringForPeriod(
        activeTemplates,
        store.transactions,
        startDate,
        endDate
      );
      const combined = applyFilters(
        attachWallets([...store.transactions, ...projected], store.wallets)
      );

      combined.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        return (b.time || '').localeCompare(a.time || '');
      });

      const totalIncome = combined
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + Number(t.amount), 0);
      const totalExpense = combined
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + Number(t.amount), 0);
      const balance = totalIncome - totalExpense;

      return NextResponse.json({
        transactions: combined,
        summary: { totalIncome, totalExpense, balance },
      });
    }

    const supabase = createServerClient();
    let query = supabase
      .from('transactions')
      .select('*, category:categories(*)')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .order('time', { ascending: false });

    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);
    if (type) query = query.eq('type', type);
    if (category_id) query = query.eq('category_id', category_id);
    if (wallet_id) query = query.eq('wallet_id', wallet_id);
    if (source) query = query.eq('source', source);
    if (needsReview === 'true') query = query.eq('needs_review', true);
    if (search) {
      query = query.or(`description.ilike.%${search}%,merchant.ilike.%${search}%`);
    }

    const [txRes, walletsRes] = await Promise.all([
      query,
      supabase.from('wallets').select('*').eq('user_id', user.id),
    ]);

    if (txRes.error) {
      return NextResponse.json({ error: txRes.error.message }, { status: 500 });
    }

    const wallets: Wallet[] = walletsRes.error ? [] : (walletsRes.data || []);

    const realTransactions: Transaction[] = (txRes.data || []).map((t) => ({
      ...t,
      amount: Number(t.amount),
    }));

    const projectedAll = projectRecurringForPeriod(
      activeTemplates,
      realTransactions,
      startDate,
      endDate
    );
    const projectedFiltered = applyFilters(projectedAll);
    const transactions = attachWallets(
      [...realTransactions, ...projectedFiltered],
      wallets
    ).sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (b.time || '').localeCompare(a.time || '');
    });

    const totalIncome = transactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = transactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalIncome - totalExpense;

    return NextResponse.json({
      transactions,
      summary: { totalIncome, totalExpense, balance },
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      merchant,
      installments: rawInstallments,
      installment_amount_mode,
      wallet_id,
      is_shared,
      needs_review,
      ...transactionData
    } = body;

    const cleanMerchant = typeof merchant === 'string' ? merchant.trim() : null;
    const isFixedNormalized =
      transactionData.type === 'expense' ? Boolean(transactionData.is_fixed) : false;

    const totalInstallments =
      Number.isFinite(Number(rawInstallments)) && Number(rawInstallments) > 1
        ? Math.min(60, Math.floor(Number(rawInstallments)))
        : 1;

    const isRecurring =
      totalInstallments > 1 ? false : Boolean(transactionData.is_recurring);
    const interval = (transactionData.recurrence_interval || 'monthly') as
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'yearly';
    const txDate = transactionData.date || new Date().toISOString().split('T')[0];
    const baseAmount = Number(transactionData.amount);
    const cleanWalletId = typeof wallet_id === 'string' && wallet_id ? wallet_id : null;
    const isSharedFlag = Boolean(is_shared);

    const installmentAmounts =
      totalInstallments > 1
        ? installment_amount_mode === 'total'
          ? splitInstallments(baseAmount, totalInstallments)
          : Array.from({ length: totalInstallments }, () => baseAmount)
        : [baseAmount];

    const installmentGroupId = totalInstallments > 1 ? uuidv4() : null;
    const anchorDay = Number(txDate.split('-')[2]) || 1;

    const installmentDates: string[] = [txDate];
    for (let i = 1; i < totalInstallments; i++) {
      installmentDates.push(
        calculateNextDate(installmentDates[i - 1], 'monthly', anchorDay)
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const cat = store.categories.find((c) => c.id === transactionData.category_id);
      const wallet = cleanWalletId
        ? store.wallets.find((w) => w.id === cleanWalletId)
        : undefined;

      const createdList: Transaction[] = [];
      for (let i = 0; i < totalInstallments; i++) {
        const newTx: Transaction = {
          id: `tx-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: user.id,
          type: transactionData.type,
          amount: installmentAmounts[i],
          description: transactionData.description || cleanMerchant || 'Sem descrição',
          category_id: transactionData.category_id || '',
          category: cat,
          wallet_id: cleanWalletId,
          wallet,
          merchant: cleanMerchant,
          date: installmentDates[i],
          time: transactionData.time || new Date().toTimeString().split(' ')[0],
          is_fixed: isFixedNormalized,
          is_recurring: isRecurring,
          recurrence_interval: isRecurring ? interval : null,
          recurrence_day: isRecurring ? anchorDay : null,
          installment_group_id: installmentGroupId,
          installment_number: totalInstallments > 1 ? i + 1 : null,
          installment_total: totalInstallments > 1 ? totalInstallments : null,
          is_shared: isSharedFlag,
          shared_paid_by: isSharedFlag ? user.id : null,
          shared_split_ratio: 0.5,
          needs_review: Boolean(needs_review),
          source: transactionData.source || 'manual',
          notes: transactionData.notes || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        store.transactions.unshift(newTx);
        createdList.push(newTx);
      }

      if (cleanMerchant && transactionData.category_id) {
        const existing = store.merchantCategories.find(
          (m) => m.merchant_name.toLowerCase() === cleanMerchant.toLowerCase()
        );
        if (existing) {
          existing.usage_count++;
          existing.category_id = transactionData.category_id;
        } else {
          store.merchantCategories.push({
            id: `mc-${Date.now()}`,
            merchant_name: cleanMerchant,
            category_id: transactionData.category_id,
            usage_count: 1,
          });
        }
      }

      saveUserStores();

      if (isRecurring) {
        await registerRecurringTemplateForTransaction(user.id, {
          type: createdList[0].type,
          amount: createdList[0].amount,
          description: createdList[0].description,
          category_id: createdList[0].category_id || null,
          wallet_id: cleanWalletId,
          date: createdList[0].date,
          recurrence_interval: interval,
        });
        await syncAndMaterializeRecurring(user.id);
      }

      return NextResponse.json(createdList[0], { status: 201 });
    }

    const supabase = createServerClient();
    const rowsToInsert = installmentDates.map((d, i) => ({
      type: transactionData.type,
      amount: installmentAmounts[i],
      description: transactionData.description || cleanMerchant || 'Sem descrição',
      category_id: transactionData.category_id || null,
      wallet_id: cleanWalletId,
      merchant: cleanMerchant || null,
      date: d,
      time: transactionData.time || undefined,
      is_fixed: isFixedNormalized,
      is_recurring: isRecurring,
      recurrence_interval: isRecurring ? interval : null,
      recurrence_day: isRecurring ? anchorDay : null,
      installment_group_id: installmentGroupId,
      installment_number: totalInstallments > 1 ? i + 1 : null,
      installment_total: totalInstallments > 1 ? totalInstallments : null,
      is_shared: isSharedFlag,
      shared_paid_by: isSharedFlag ? user.id : null,
      shared_split_ratio: 0.5,
      needs_review: Boolean(needs_review),
      source: transactionData.source || 'manual',
      notes: transactionData.notes || null,
      user_id: user.id,
    }));

    const { data: insertedRows, error } = await supabase
      .from('transactions')
      .insert(rowsToInsert)
      .select('*, category:categories(*)');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const firstTx = insertedRows[0];

    if (cleanMerchant && transactionData.category_id) {
      const { data: existing } = await supabase
        .from('merchant_categories')
        .select('*')
        .eq('user_id', user.id)
        .ilike('merchant_name', cleanMerchant)
        .limit(1)
        .maybeSingle();

      if (existing) {
        await supabase
          .from('merchant_categories')
          .update({
            usage_count: existing.usage_count + 1,
            category_id: transactionData.category_id,
          })
          .eq('id', existing.id)
          .eq('user_id', user.id);
      } else {
        await supabase.from('merchant_categories').insert({
          user_id: user.id,
          merchant_name: cleanMerchant,
          category_id: transactionData.category_id,
          usage_count: 1,
        });
      }
    }

    if (isRecurring) {
      await registerRecurringTemplateForTransaction(user.id, {
        type: firstTx.type,
        amount: Number(firstTx.amount),
        description: firstTx.description,
        category_id: firstTx.category_id,
        wallet_id: firstTx.wallet_id || null,
        date: firstTx.date,
        recurrence_interval: interval,
      });
      await syncAndMaterializeRecurring(user.id);
    }

    return NextResponse.json(
      { ...firstTx, amount: Number(firstTx.amount) },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      id,
      installments: _unusedInstallments,
      installment_amount_mode: _unusedMode,
      ...updates
    } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'Transaction id is required' },
        { status: 400 }
      );
    }

    if (updates.type === 'income') {
      updates.is_fixed = false;
    }
    if ('wallet_id' in updates && !updates.wallet_id) {
      updates.wallet_id = null;
    }
    if ('is_shared' in updates) {
      updates.is_shared = Boolean(updates.is_shared);
      updates.shared_paid_by = updates.is_shared ? user.id : null;
    }
    if (!('needs_review' in updates)) {
      updates.needs_review = false;
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) {
        const prevTx = store.transactions[idx];
        const cat = updates.category_id
          ? store.categories.find((c) => c.id === updates.category_id)
          : prevTx.category;
        const wallet =
          'wallet_id' in updates
            ? updates.wallet_id
              ? store.wallets.find((w) => w.id === updates.wallet_id)
              : undefined
            : prevTx.wallet;
        store.transactions[idx] = {
          ...prevTx,
          ...updates,
          category: cat,
          wallet,
          updated_at: new Date().toISOString(),
        };
        const updated = store.transactions[idx];

        const merchantName = updated.merchant || prevTx.merchant;
        if (merchantName && updated.category_id) {
          const mc = store.merchantCategories.find(
            (m) => m.merchant_name.toLowerCase() === merchantName.toLowerCase()
          );
          if (mc) {
            mc.category_id = updated.category_id;
          } else {
            store.merchantCategories.push({
              id: `mc-${Date.now()}`,
              merchant_name: merchantName,
              category_id: updated.category_id,
              usage_count: 1,
            });
          }
        }

        saveUserStores();

        if (updated.is_recurring && updated.recurrence_interval) {
          await registerRecurringTemplateForTransaction(user.id, {
            type: updated.type,
            amount: Number(updated.amount),
            description: updated.description,
            category_id: updated.category_id || null,
            wallet_id: updated.wallet_id || null,
            date: updated.date,
            recurrence_interval: updated.recurrence_interval,
          });
        } else if (prevTx.is_recurring && updates.is_recurring === false) {
          await deactivateMatchingRecurringTemplate(user.id, prevTx);
        }

        return NextResponse.json(updated);
      }
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const supabase = createServerClient();
    const { data: prevTx } = await supabase
      .from('transactions')
      .select('id, type, description, merchant, is_recurring, recurrence_interval')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    const { data: transaction, error } = await supabase
      .from('transactions')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*, category:categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const merchantName = transaction.merchant || prevTx?.merchant;
    if (merchantName && transaction.category_id) {
      const { data: existingMc } = await supabase
        .from('merchant_categories')
        .select('id')
        .eq('user_id', user.id)
        .ilike('merchant_name', merchantName)
        .limit(1)
        .maybeSingle();

      if (existingMc) {
        await supabase
          .from('merchant_categories')
          .update({ category_id: transaction.category_id })
          .eq('id', existingMc.id)
          .eq('user_id', user.id);
      } else {
        await supabase.from('merchant_categories').insert({
          user_id: user.id,
          merchant_name: merchantName,
          category_id: transaction.category_id,
          usage_count: 1,
        });
      }
    }

    if (transaction.is_recurring && transaction.recurrence_interval) {
      await registerRecurringTemplateForTransaction(user.id, {
        type: transaction.type,
        amount: Number(transaction.amount),
        description: transaction.description,
        category_id: transaction.category_id,
        wallet_id: transaction.wallet_id || null,
        date: transaction.date,
        recurrence_interval: transaction.recurrence_interval,
      });
    } else if (prevTx?.is_recurring && updates.is_recurring === false) {
      await deactivateMatchingRecurringTemplate(user.id, prevTx);
    }

    return NextResponse.json({
      ...transaction,
      amount: Number(transaction.amount),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const scope = searchParams.get('scope') || 'single';

    if (!id) {
      return NextResponse.json(
        { error: 'Transaction id is required' },
        { status: 400 }
      );
    }

    // Support deleting a projected future recurring item directly
    if (id.startsWith('projected:')) {
      const parts = id.split(':');
      const tplId = parts[1];
      if (tplId) {
        await deleteRecurringSeries(user.id, { templateId: tplId });
      }
      return NextResponse.json({ success: true });
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const target = store.transactions.find((t) => t.id === id);
      if (!target) {
        return NextResponse.json({ success: true });
      }

      if (scope === 'all' && target.installment_group_id) {
        store.transactions = store.transactions.filter(
          (t) => t.installment_group_id !== target.installment_group_id
        );
        saveUserStores();
      } else if (scope === 'all' && target.is_recurring) {
        await deleteRecurringSeries(user.id, {
          type: target.type,
          description: target.description,
          recurrence_interval: target.recurrence_interval,
        });
      } else {
        store.transactions = store.transactions.filter((t) => t.id !== id);
        saveUserStores();
        if (target.is_recurring && target.source !== 'recurring') {
          await deactivateMatchingRecurringTemplate(user.id, target);
        }
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { data: existing } = await supabase
      .from('transactions')
      .select(
        'id, type, description, is_recurring, recurrence_interval, source, installment_group_id'
      )
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ success: true });
    }

    if (scope === 'all' && existing.installment_group_id) {
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('user_id', user.id)
        .eq('installment_group_id', existing.installment_group_id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (scope === 'all' && existing.is_recurring) {
      await deleteRecurringSeries(user.id, {
        type: existing.type,
        description: existing.description,
        recurrence_interval: existing.recurrence_interval,
      });
      return NextResponse.json({ success: true });
    }

    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (existing.is_recurring && existing.source !== 'recurring') {
      await deactivateMatchingRecurringTemplate(user.id, existing);
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
