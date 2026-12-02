import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import { getBrazilTodayDate } from '@/lib/recurring';
import type { Transaction, Wallet } from '@/lib/types';

export const dynamic = 'force-dynamic';

function enrichWalletsWithBalances(
  wallets: Wallet[],
  transactions: Pick<
    Transaction,
    'wallet_id' | 'type' | 'amount' | 'date' | 'due_date' | 'is_paid'
  >[]
): Wallet[] {
  const today = getBrazilTodayDate();
  const monthPrefix = today.slice(0, 7);

  return wallets.map((w) => {
    // Only settled (paid/received) movements affect real account balance
    const settledTxs = transactions.filter(
      (t) => t.wallet_id === w.id && t.date <= today && t.is_paid !== false
    );
    const income = settledTxs
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + Number(t.amount), 0);
    const expense = settledTxs
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + Number(t.amount), 0);

    // Current credit card invoice reflects unpaid expenses falling in the current month
    const monthInvoice = transactions
      .filter((t) => {
        if (t.wallet_id !== w.id || t.type !== 'expense' || t.is_paid !== false) {
          return false;
        }
        const refDate = t.due_date || t.date;
        return refDate.startsWith(monthPrefix);
      })
      .reduce((s, t) => s + Number(t.amount), 0);

    return {
      ...w,
      is_active: w.is_active !== false,
      initial_balance: Number(w.initial_balance ?? 0),
      current_balance: Number(w.initial_balance ?? 0) + income - expense,
      current_invoice: w.kind === 'credit_card' ? monthInvoice : 0,
    };
  });
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      return NextResponse.json(enrichWalletsWithBalances(store.wallets, store.transactions));
    }

    const supabase = createServerClient();
    const { data: wallets, error } = await supabase
      .from('wallets')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json([]);
    }

    let { data: txs, error: txsErr } = await supabase
      .from('transactions')
      .select('wallet_id, type, amount, date, due_date, is_paid')
      .eq('user_id', user.id)
      .not('wallet_id', 'is', null);

    if (txsErr && txsErr.message.toLowerCase().includes('due_date')) {
      const retry = await supabase
        .from('transactions')
        .select('wallet_id, type, amount, date, is_paid')
        .eq('user_id', user.id)
        .not('wallet_id', 'is', null);
      txs = (retry.data || []).map((t) => ({ ...t, due_date: null }));
    }

    return NextResponse.json(
      enrichWalletsWithBalances(
        (wallets || []) as Wallet[],
        (txs || []) as Pick<
          Transaction,
          'wallet_id' | 'type' | 'amount' | 'date' | 'due_date' | 'is_paid'
        >[]
      )
    );
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'Nome da conta é obrigatório' }, { status: 400 });
    }

    const kind = body.kind || 'checking';
    const color = body.color || '#5F7A3A';
    const initial_balance = Number(body.initial_balance ?? 0) || 0;
    const closing_day =
      kind === 'credit_card' && body.closing_day ? Number(body.closing_day) : null;
    const due_day =
      kind === 'credit_card' && body.due_day ? Number(body.due_day) : null;

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const created: Wallet = {
        id: `wal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        kind,
        color,
        initial_balance,
        closing_day,
        due_day,
        is_active: body.is_active !== false,
        created_at: new Date().toISOString(),
      };
      store.wallets.push(created);
      saveUserStores();
      return NextResponse.json(created, { status: 201 });
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('wallets')
      .insert({
        user_id: user.id,
        name,
        kind,
        color,
        initial_balance,
        closing_day,
        due_day,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { ...data, initial_balance: Number(data.initial_balance ?? 0) },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
