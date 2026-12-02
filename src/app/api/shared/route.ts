import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest, normalizeUserId } from '@/lib/auth';
import { getRootStore, getUserStore, saveUserStores } from '@/lib/mock-data';
import type { SharedSettlement, Transaction } from '@/lib/types';

export const dynamic = 'force-dynamic';

function getMonthRange(monthStr: string) {
  const [year, month] = monthStr.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    startDate: start.toISOString().split('T')[0],
    endDate: end.toISOString().split('T')[0],
  };
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month =
      searchParams.get('month') || new Date().toISOString().slice(0, 7);

    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: 'month parameter must be YYYY-MM' },
        { status: 400 }
      );
    }

    const { startDate, endDate } = getMonthRange(month);
    let sharedTransactions: Transaction[] = [];
    let settlement: SharedSettlement | null = null;

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      const matheusTxs = getUserStore('matheus')
        .transactions.filter(
          (t) =>
            t.is_shared &&
            t.type === 'expense' &&
            t.date >= startDate &&
            t.date <= endDate
        )
        .map((t) => ({
          ...t,
          user_id: 'matheus',
          shared_paid_by: t.shared_paid_by || 'matheus',
        }));

      const juliaTxs = getUserStore('julia')
        .transactions.filter(
          (t) =>
            t.is_shared &&
            t.type === 'expense' &&
            t.date >= startDate &&
            t.date <= endDate
        )
        .map((t) => ({
          ...t,
          user_id: 'julia',
          shared_paid_by: t.shared_paid_by || 'julia',
        }));

      sharedTransactions = [...matheusTxs, ...juliaTxs].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      settlement =
        (root.sharedSettlements || []).find((s) => s.month === month) || null;
    } else {
      const supabase = createServerClient();
      const { data: txs, error } = await supabase
        .from('transactions')
        .select('*, category:categories(*)')
        .eq('is_shared', true)
        .eq('type', 'expense')
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false });

      if (error) {
        // Graceful fallback if migration_v2.sql wasn't executed yet
        return NextResponse.json({
          month,
          totalShared: 0,
          matheusPaid: 0,
          juliaPaid: 0,
          fromUser: null,
          toUser: null,
          transferAmount: 0,
          settlement: null,
          transactions: [],
        });
      }

      sharedTransactions = (txs || []).map((t) => ({
        ...t,
        amount: Number(t.amount),
        shared_paid_by: t.shared_paid_by || t.user_id,
      }));

      const { data: settlementRow } = await supabase
        .from('shared_settlements')
        .select('*')
        .eq('month', month)
        .maybeSingle();

      if (settlementRow) {
        settlement = {
          ...settlementRow,
          amount: Number(settlementRow.amount),
        };
      }
    }

    let matheusPaid = 0;
    let juliaPaid = 0;
    let matheusShareTotal = 0;
    let juliaShareTotal = 0;

    for (const tx of sharedTransactions) {
      const paidBy = normalizeUserId(tx.shared_paid_by || tx.user_id) || 'matheus';
      const amt = Number(tx.amount);
      const ratio =
        typeof tx.shared_split_ratio === 'number' &&
        tx.shared_split_ratio > 0 &&
        tx.shared_split_ratio < 1
          ? tx.shared_split_ratio
          : 0.5;

      if (paidBy === 'matheus') {
        matheusPaid += amt;
        matheusShareTotal += amt * (1 - ratio);
        juliaShareTotal += amt * ratio;
      } else {
        juliaPaid += amt;
        juliaShareTotal += amt * (1 - ratio);
        matheusShareTotal += amt * ratio;
      }
    }

    const totalShared = matheusPaid + juliaPaid;
    const matheusNet = matheusPaid - matheusShareTotal;
    let fromUser: 'matheus' | 'julia' | null = null;
    let toUser: 'matheus' | 'julia' | null = null;
    let transferAmount = 0;

    if (Math.abs(matheusNet) >= 0.01) {
      if (matheusNet > 0) {
        fromUser = 'julia';
        toUser = 'matheus';
        transferAmount = Math.round(matheusNet * 100) / 100;
      } else {
        fromUser = 'matheus';
        toUser = 'julia';
        transferAmount = Math.round(Math.abs(matheusNet) * 100) / 100;
      }
    }

    return NextResponse.json({
      month,
      totalShared,
      matheusPaid,
      juliaPaid,
      fromUser,
      toUser,
      transferAmount,
      settlement,
      transactions: sharedTransactions,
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
    const month = typeof body?.month === 'string' ? body.month : '';
    const fromUser = normalizeUserId(body?.from_user);
    const toUser = normalizeUserId(body?.to_user);
    const amount = Number(body?.amount);

    if (!/^\d{4}-\d{2}$/.test(month) || !fromUser || !toUser || !Number.isFinite(amount)) {
      return NextResponse.json({ error: 'Dados inválidos para acerto' }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      if (!Array.isArray(root.sharedSettlements)) {
        root.sharedSettlements = [];
      }
      const existingIdx = root.sharedSettlements.findIndex((s) => s.month === month);
      const entry: SharedSettlement = {
        id: `settle-${Date.now()}`,
        month,
        from_user: fromUser,
        to_user: toUser,
        amount,
        settled_at: new Date().toISOString(),
      };
      if (existingIdx !== -1) {
        root.sharedSettlements[existingIdx] = entry;
      } else {
        root.sharedSettlements.push(entry);
      }
      saveUserStores();
      return NextResponse.json(entry);
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('shared_settlements')
      .upsert(
        {
          month,
          from_user: fromUser,
          to_user: toUser,
          amount,
          settled_at: new Date().toISOString(),
        },
        { onConflict: 'month' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ...data, amount: Number(data.amount) });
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
    const month = searchParams.get('month');
    if (!month) {
      return NextResponse.json({ error: 'month is required' }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      const root = getRootStore();
      root.sharedSettlements = (root.sharedSettlements || []).filter(
        (s) => s.month !== month
      );
      saveUserStores();
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('shared_settlements')
      .delete()
      .eq('month', month);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
