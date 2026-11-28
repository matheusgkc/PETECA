import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import {
  syncAndMaterializeRecurring,
  projectRecurringForPeriod,
  registerRecurringTemplateForTransaction,
  deactivateMatchingRecurringTemplate,
} from '@/lib/recurring';
import { Transaction } from '@/lib/types';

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
    const source = searchParams.get('source');
    const search = searchParams.get('search');

    const activeTemplates = await syncAndMaterializeRecurring(user.id);

    const applyFilters = (list: Transaction[]) => {
      let filtered = list;
      if (startDate) filtered = filtered.filter((t) => t.date >= startDate);
      if (endDate) filtered = filtered.filter((t) => t.date <= endDate);
      if (type) filtered = filtered.filter((t) => t.type === type);
      if (category_id) filtered = filtered.filter((t) => t.category_id === category_id);
      if (source) filtered = filtered.filter((t) => t.source === source);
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
      const combined = applyFilters([...store.transactions, ...projected]);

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
    if (source) query = query.eq('source', source);
    if (search) {
      query = query.or(`description.ilike.%${search}%,merchant.ilike.%${search}%`);
    }

    const { data: rawTransactions, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const realTransactions: Transaction[] = (rawTransactions || []).map((t) => ({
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
    const transactions = [...realTransactions, ...projectedFiltered].sort((a, b) => {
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
    const { merchant, ...transactionData } = body;
    const cleanMerchant = typeof merchant === 'string' ? merchant.trim() : null;
    const isFixedNormalized =
      transactionData.type === 'expense' ? Boolean(transactionData.is_fixed) : false;
    const isRecurring = Boolean(transactionData.is_recurring);
    const interval = (transactionData.recurrence_interval || 'monthly') as
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'yearly';
    const txDate = transactionData.date || new Date().toISOString().split('T')[0];

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const cat = store.categories.find((c) => c.id === transactionData.category_id);
      const newTx: Transaction = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: transactionData.type,
        amount: Number(transactionData.amount),
        description: transactionData.description || cleanMerchant || 'Sem descrição',
        category_id: transactionData.category_id || '',
        category: cat,
        merchant: cleanMerchant,
        date: txDate,
        time: transactionData.time || new Date().toTimeString().split(' ')[0],
        is_fixed: isFixedNormalized,
        is_recurring: isRecurring,
        recurrence_interval: isRecurring ? interval : null,
        recurrence_day: isRecurring ? Number(txDate.split('-')[2]) : null,
        source: transactionData.source || 'manual',
        notes: transactionData.notes || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      store.transactions.unshift(newTx);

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
          type: newTx.type,
          amount: newTx.amount,
          description: newTx.description,
          category_id: newTx.category_id || null,
          date: newTx.date,
          recurrence_interval: interval,
        });
        await syncAndMaterializeRecurring(user.id);
      }

      return NextResponse.json(newTx, { status: 201 });
    }

    const supabase = createServerClient();
    const { data: transaction, error } = await supabase
      .from('transactions')
      .insert({
        ...transactionData,
        user_id: user.id,
        date: txDate,
        is_fixed: isFixedNormalized,
        is_recurring: isRecurring,
        recurrence_interval: isRecurring ? interval : null,
        recurrence_day: isRecurring ? Number(txDate.split('-')[2]) : null,
        merchant: cleanMerchant || null,
        category_id: transactionData.category_id || null,
      })
      .select('*, category:categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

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
        type: transaction.type,
        amount: Number(transaction.amount),
        description: transaction.description,
        category_id: transaction.category_id,
        date: transaction.date,
        recurrence_interval: interval,
      });
      await syncAndMaterializeRecurring(user.id);
    }

    return NextResponse.json(
      { ...transaction, amount: Number(transaction.amount) },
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
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'Transaction id is required' },
        { status: 400 }
      );
    }

    if (updates.type === 'income') {
      updates.is_fixed = false;
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) {
        const prevTx = store.transactions[idx];
        const cat = updates.category_id
          ? store.categories.find((c) => c.id === updates.category_id)
          : prevTx.category;
        store.transactions[idx] = {
          ...prevTx,
          ...updates,
          category: cat,
          updated_at: new Date().toISOString(),
        };
        const updated = store.transactions[idx];
        saveUserStores();

        if (updated.is_recurring && updated.recurrence_interval) {
          await registerRecurringTemplateForTransaction(user.id, {
            type: updated.type,
            amount: Number(updated.amount),
            description: updated.description,
            category_id: updated.category_id || null,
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
      .select('id, type, description, is_recurring, recurrence_interval')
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

    if (transaction.is_recurring && transaction.recurrence_interval) {
      await registerRecurringTemplateForTransaction(user.id, {
        type: transaction.type,
        amount: Number(transaction.amount),
        description: transaction.description,
        category_id: transaction.category_id,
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

    if (!id) {
      return NextResponse.json(
        { error: 'Transaction id is required' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) {
        const [removed] = store.transactions.splice(idx, 1);
        saveUserStores();
        if (removed?.is_recurring && removed.source !== 'recurring') {
          await deactivateMatchingRecurringTemplate(user.id, removed);
        }
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { data: existing } = await supabase
      .from('transactions')
      .select('id, type, description, is_recurring, recurrence_interval, source')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (existing?.is_recurring && existing.source !== 'recurring') {
      await deactivateMatchingRecurringTemplate(user.id, existing);
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
