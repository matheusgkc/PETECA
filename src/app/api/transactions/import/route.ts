import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import type { Transaction } from '@/lib/types';

interface ImportRow {
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category_id?: string | null;
  wallet_id?: string | null;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const rows = Array.isArray(body?.rows) ? (body.rows as ImportRow[]) : [];
    const defaultWalletId =
      typeof body?.wallet_id === 'string' && body.wallet_id ? body.wallet_id : null;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: 'Nenhuma transação válida para importar.' },
        { status: 400 }
      );
    }

    const cleanRows = rows
      .filter(
        (r) =>
          typeof r.date === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
          typeof r.description === 'string' &&
          r.description.trim().length > 0 &&
          Number.isFinite(Number(r.amount)) &&
          Number(r.amount) > 0
      )
      .slice(0, 500);

    if (cleanRows.length === 0) {
      return NextResponse.json(
        { error: 'Formato inválido nos lançamentos importados.' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const fallbackExpense =
        store.categories.find((c) => c.type === 'expense' && c.name === 'Outros') ||
        store.categories.find((c) => c.type === 'expense');
      const fallbackIncome =
        store.categories.find((c) => c.type === 'income') || fallbackExpense;

      const wallet = defaultWalletId
        ? store.wallets.find((w) => w.id === defaultWalletId)
        : undefined;

      for (const r of cleanRows) {
        const desc = r.description.trim();
        let catId = r.category_id || null;
        if (!catId) {
          const mc = store.merchantCategories.find((m) =>
            desc.toLowerCase().includes(m.merchant_name.toLowerCase())
          );
          if (mc) {
            catId = mc.category_id;
          } else {
            catId =
              r.type === 'income'
                ? fallbackIncome?.id || ''
                : fallbackExpense?.id || '';
          }
        }
        const cat = store.categories.find((c) => c.id === catId);
        const newTx: Transaction = {
          id: `tx-imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          user_id: user.id,
          type: r.type === 'income' ? 'income' : 'expense',
          amount: Math.round(Number(r.amount) * 100) / 100,
          description: desc,
          category_id: catId || '',
          category: cat,
          wallet_id: r.wallet_id || defaultWalletId,
          wallet,
          merchant: desc,
          date: r.date,
          time: '12:00:00',
          is_fixed: false,
          is_recurring: false,
          recurrence_interval: null,
          recurrence_day: null,
          source: 'import',
          notes: 'Importado via CSV',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        store.transactions.unshift(newTx);
      }

      saveUserStores();
      return NextResponse.json({ imported: cleanRows.length }, { status: 201 });
    }

    const supabase = createServerClient();
    const [{ data: categories }, { data: merchantCats }] = await Promise.all([
      supabase.from('categories').select('id, name, type').eq('user_id', user.id),
      supabase
        .from('merchant_categories')
        .select('merchant_name, category_id')
        .eq('user_id', user.id),
    ]);

    const fallbackExpense =
      (categories || []).find((c) => c.type === 'expense' && c.name === 'Outros') ||
      (categories || []).find((c) => c.type === 'expense');
    const fallbackIncome =
      (categories || []).find((c) => c.type === 'income') || fallbackExpense;

    const toInsert = cleanRows.map((r) => {
      const desc = r.description.trim();
      let catId = r.category_id || null;
      if (!catId && merchantCats) {
        const match = merchantCats.find((m) =>
          desc.toLowerCase().includes(m.merchant_name.toLowerCase())
        );
        if (match) catId = match.category_id;
      }
      if (!catId) {
        catId =
          r.type === 'income'
            ? fallbackIncome?.id || null
            : fallbackExpense?.id || null;
      }

      return {
        user_id: user.id,
        type: r.type === 'income' ? 'income' : 'expense',
        amount: Math.round(Number(r.amount) * 100) / 100,
        description: desc,
        category_id: catId,
        wallet_id: r.wallet_id || defaultWalletId,
        merchant: desc,
        date: r.date,
        time: '12:00:00',
        is_fixed: false,
        is_recurring: false,
        source: 'import',
        notes: 'Importado via CSV',
      };
    });

    const { error } = await supabase.from('transactions').insert(toInsert);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ imported: toInsert.length }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
