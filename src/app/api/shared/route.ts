import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest, normalizeUserId } from '@/lib/auth';
import { getRootStore, getUserStore, saveUserStores } from '@/lib/mock-data';
import { getTodayLocalDate, getPaymentStatus } from '@/lib/utils';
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

/**
 * Merges paired split transactions (sharing `shared_group_id`) back into one
 * Casal entry showing the full original purchase total (e.g. R$ 100,00 instead of 2x R$ 50,00).
 */
function collapseSharedPairs(rawList: Transaction[]): Transaction[] {
  const grouped = new Map<string, Transaction[]>();
  const singles: Transaction[] = [];

  for (const tx of rawList) {
    if (tx.shared_group_id) {
      const list = grouped.get(tx.shared_group_id) || [];
      list.push(tx);
      grouped.set(tx.shared_group_id, list);
    } else {
      singles.push({
        ...tx,
        amount: Number(tx.shared_total_amount ?? tx.amount),
      });
    }
  }

  const collapsed: Transaction[] = [...singles];

  for (const [, pair] of Array.from(grouped.entries())) {
    const paidBy = normalizeUserId(pair[0].shared_paid_by || pair[0].user_id) || 'matheus';
    // Prefer the payer's row so category/wallet reflects the original purchase
    const primary =
      pair.find((p) => normalizeUserId(p.user_id) === paidBy) || pair[0];
    const totalFromField = Number(primary.shared_total_amount ?? 0);
    const totalFromSum = pair.reduce((s, p) => s + Number(p.amount), 0);
    const fullTotal = totalFromField > 0 ? totalFromField : totalFromSum;
    const isPaid = pair.every((p) => p.is_paid !== false);
    const explicitStatus = primary.payment_status ?? pair.find((p) => p.payment_status)?.payment_status ?? null;

    collapsed.push({
      ...primary,
      amount: Math.round(fullTotal * 100) / 100,
      shared_total_amount: Math.round(fullTotal * 100) / 100,
      shared_paid_by: paidBy,
      is_paid: isPaid,
      payment_status: explicitStatus,
    });
  }

  collapsed.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.time || '').localeCompare(a.time || '');
  });

  return collapsed;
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
    let rawShared: Transaction[] = [];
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

      rawShared = [...matheusTxs, ...juliaTxs];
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
        return NextResponse.json({
          month,
          totalShared: 0,
          matheusPaid: 0,
          juliaPaid: 0,
          fromUser: null,
          toUser: null,
          transferAmount: 0,
          settlement: null,
          statusSummary: {
            paid: { count: 0, total: 0 },
            overdue: { count: 0, total: 0 },
            upcoming: { count: 0, total: 0 },
          },
          transactions: [],
        });
      }

      rawShared = (txs || []).map((t) => ({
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

    const sharedTransactions = collapseSharedPairs(rawShared);

    let matheusPaid = 0;
    let juliaPaid = 0;
    let matheusShareTotal = 0;
    let juliaShareTotal = 0;

    const todayStr = getTodayLocalDate();
    const statusSummary = {
      paid: { count: 0, total: 0 },
      overdue: { count: 0, total: 0 },
      upcoming: { count: 0, total: 0 },
    };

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

      const st = getPaymentStatus(tx, todayStr);
      statusSummary[st].count += 1;
      statusSummary[st].total += amt;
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
      matheusShare: Math.round(matheusShareTotal * 100) / 100,
      juliaShare: Math.round(juliaShareTotal * 100) / 100,
      fromUser,
      toUser,
      transferAmount,
      settlement,
      statusSummary,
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

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const rawStatus =
      body?.payment_status === 'paid' ||
      body?.payment_status === 'overdue' ||
      body?.payment_status === 'upcoming'
        ? body.payment_status
        : null;
    const isPaid = rawStatus ? rawStatus === 'paid' : Boolean(body?.is_paid);
    const sharedGroupId =
      typeof body?.shared_group_id === 'string' && body.shared_group_id
        ? body.shared_group_id
        : null;
    const id = typeof body?.id === 'string' && body.id ? body.id : null;

    if (!sharedGroupId && !id) {
      return NextResponse.json({ error: 'id or shared_group_id is required' }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      for (const uid of ['matheus', 'julia'] as const) {
        const store = getUserStore(uid);
        for (const tx of store.transactions) {
          if (
            (sharedGroupId && tx.shared_group_id === sharedGroupId) ||
            (id && tx.id === id)
          ) {
            tx.is_paid = isPaid;
            tx.payment_status = rawStatus;
            tx.updated_at = new Date().toISOString();
          }
        }
      }
      saveUserStores();
      return NextResponse.json({ success: true, is_paid: isPaid, payment_status: rawStatus });
    }

    const supabase = createServerClient();
    const query = supabase
      .from('transactions')
      .update({
        is_paid: isPaid,
        payment_status: rawStatus,
        updated_at: new Date().toISOString(),
      });

    const { error } = sharedGroupId
      ? await query.eq('shared_group_id', sharedGroupId)
      : await query.eq('id', id!);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, is_paid: isPaid, payment_status: rawStatus });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
