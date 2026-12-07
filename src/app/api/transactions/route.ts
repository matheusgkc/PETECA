import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest, type UserId } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import {
  calculateNextDate,
  getBrazilTodayDate,
  syncAndMaterializeRecurring,
  projectRecurringForPeriod,
  markDisabledRecurringTransactions,
  registerRecurringTemplateForTransaction,
  deactivateMatchingRecurringTemplate,
  deleteRecurringSeries,
} from '@/lib/recurring';
import { getPaymentStatus } from '@/lib/utils';
import type { Transaction, Wallet } from '@/lib/types';

function getPartnerId(userId: UserId): UserId {
  return userId === 'matheus' ? 'julia' : 'matheus';
}

function splitHalf(totalAmount: number): [number, number] {
  const totalCents = Math.round(totalAmount * 100);
  const firstHalf = Math.round(totalCents / 2);
  const secondHalf = totalCents - firstHalf;
  return [firstHalf / 100, secondHalf / 100];
}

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

async function resolvePartnerCategoryIdSupabase(
  supabase: ReturnType<typeof createServerClient>,
  userId: UserId,
  partnerId: UserId,
  sourceCategoryId: string | null
): Promise<string | null> {
  const { data: partnerCats } = await supabase
    .from('categories')
    .select('id, name, type')
    .eq('user_id', partnerId)
    .eq('type', 'expense');

  if (!partnerCats || partnerCats.length === 0) return null;

  if (sourceCategoryId) {
    const { data: srcCat } = await supabase
      .from('categories')
      .select('name')
      .eq('id', sourceCategoryId)
      .eq('user_id', userId)
      .maybeSingle();

    if (srcCat?.name) {
      const exact = partnerCats.find(
        (c) => c.name.trim().toLowerCase() === srcCat.name.trim().toLowerCase()
      );
      if (exact) return exact.id;
    }
  }

  const fallback =
    partnerCats.find((c) => c.name.trim().toLowerCase() === 'outros') ||
    partnerCats[0];
  return fallback?.id || null;
}

function resolvePartnerCategoryMock(
  userId: UserId,
  partnerId: UserId,
  sourceCategoryId: string | null
) {
  const userStore = getUserStore(userId);
  const partnerStore = getUserStore(partnerId);
  const partnerExpenseCats = partnerStore.categories.filter((c) => c.type === 'expense');

  if (sourceCategoryId) {
    const src = userStore.categories.find((c) => c.id === sourceCategoryId);
    if (src) {
      const match = partnerExpenseCats.find(
        (c) => c.name.trim().toLowerCase() === src.name.trim().toLowerCase()
      );
      if (match) return match;
    }
  }

  return (
    partnerExpenseCats.find((c) => c.name.trim().toLowerCase() === 'outros') ||
    partnerExpenseCats[0]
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
    const includeOverdue =
      searchParams.get('includeOverdue') === 'true' && Boolean(startDate);
    const todayStr = getBrazilTodayDate();

    const activeTemplates = await syncAndMaterializeRecurring(user.id);

    const applyFilters = (list: Transaction[], ignoreDateBounds = false) => {
      let filtered = list;
      if (!ignoreDateBounds && startDate) filtered = filtered.filter((t) => t.date >= startDate);
      if (!ignoreDateBounds && endDate) filtered = filtered.filter((t) => t.date <= endDate);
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
      const combined = markDisabledRecurringTransactions(
        activeTemplates,
        applyFilters(
          attachWallets([...store.transactions, ...projected], store.wallets)
        )
      );

      combined.sort((a, b) => {
        const aProj = a.id.startsWith('projected:');
        const bProj = b.id.startsWith('projected:');
        if (aProj !== bProj) return aProj ? 1 : -1;
        if (aProj && bProj) {
          return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
        }
        return (a.created_at || '').localeCompare(b.created_at || '');
      });

      const overdueFromPrevious = includeOverdue
        ? markDisabledRecurringTransactions(
            activeTemplates,
            applyFilters(
              attachWallets(
                store.transactions.filter(
                  (t) =>
                    t.type === 'expense' &&
                    t.is_paid === false &&
                    t.date < startDate!
                ),
                store.wallets
              ),
              true
            )
          )
            .filter(
              (t) =>
                !t.is_disabled_recurring &&
                getPaymentStatus(t, todayStr) === 'overdue'
            )
            .map((t) => ({ ...t, carried_overdue: true }))
        : [];

      const countable = combined.filter((t) => !t.is_disabled_recurring);
      const totalIncome = countable
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + Number(t.amount), 0);
      const totalExpense = countable
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + Number(t.amount), 0);
      const balance = totalIncome - totalExpense;

      return NextResponse.json({
        transactions: combined,
        overdueFromPrevious,
        summary: { totalIncome, totalExpense, balance },
      });
    }

    const supabase = createServerClient();
    let query = supabase
      .from('transactions')
      .select('*, category:categories(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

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

    let overdueQuery = includeOverdue
      ? supabase
          .from('transactions')
          .select('*, category:categories(*)')
          .eq('user_id', user.id)
          .eq('type', 'expense')
          .eq('is_paid', false)
          .lt('date', startDate!)
          .order('date', { ascending: true })
      : null;

    if (overdueQuery) {
      if (category_id) overdueQuery = overdueQuery.eq('category_id', category_id);
      if (wallet_id) overdueQuery = overdueQuery.eq('wallet_id', wallet_id);
      if (source) overdueQuery = overdueQuery.eq('source', source);
      if (search) {
        overdueQuery = overdueQuery.or(
          `description.ilike.%${search}%,merchant.ilike.%${search}%`
        );
      }
    }

    const [txRes, walletsRes, overdueRes] = await Promise.all([
      query,
      supabase.from('wallets').select('*').eq('user_id', user.id),
      overdueQuery ?? Promise.resolve({ data: [], error: null }),
    ]);

    if (txRes.error) {
      return NextResponse.json({ error: txRes.error.message }, { status: 500 });
    }

    const wallets: Wallet[] = walletsRes.error ? [] : walletsRes.data || [];

    const normalizeRow = (t: Record<string, unknown>): Transaction => ({
      ...(t as unknown as Transaction),
      amount: Number(t.amount),
      shared_total_amount:
        t.shared_total_amount !== null && t.shared_total_amount !== undefined
          ? Number(t.shared_total_amount)
          : null,
      is_paid: t.is_paid !== false,
      payment_status: (t.payment_status as Transaction['payment_status']) ?? null,
      due_date: (t.due_date as string | null) ?? null,
    });

    const realTransactions: Transaction[] = (txRes.data || []).map((t) =>
      normalizeRow(t as Record<string, unknown>)
    );

    const overdueFromPrevious: Transaction[] = includeOverdue && !overdueRes.error
      ? markDisabledRecurringTransactions(
          activeTemplates,
          attachWallets(
            (overdueRes.data || []).map((t) =>
              normalizeRow(t as Record<string, unknown>)
            ),
            wallets
          )
        )
          .filter(
            (t) =>
              !t.is_disabled_recurring &&
              getPaymentStatus(t, todayStr) === 'overdue'
          )
          .map((t) => ({ ...t, carried_overdue: true }))
      : [];

    const projectedAll = projectRecurringForPeriod(
      activeTemplates,
      realTransactions,
      startDate,
      endDate
    );
    const projectedFiltered = applyFilters(projectedAll).sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : 0
    );
    const transactions = markDisabledRecurringTransactions(
      activeTemplates,
      attachWallets([...realTransactions, ...projectedFiltered], wallets)
    );

    const countable = transactions.filter((t) => !t.is_disabled_recurring);
    const totalIncome = countable
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = countable
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalIncome - totalExpense;

    return NextResponse.json({
      transactions,
      overdueFromPrevious,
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
      due_date: rawDueDate,
      is_shared,
      shared_paid_by: rawSharedPaidBy,
      is_paid,
      payment_status,
      needs_review,
      skip_template_sync,
      ...transactionData
    } = body;

    const txType =
      transactionData.type === 'income' || transactionData.type === 'expense'
        ? transactionData.type
        : null;
    const baseAmount = Number(transactionData.amount);
    if (!txType || !Number.isFinite(baseAmount) || baseAmount <= 0) {
      return NextResponse.json(
        { error: 'Tipo válido e valor maior que zero são obrigatórios' },
        { status: 400 }
      );
    }

    const todayStr = getBrazilTodayDate();
    const cleanMerchant = typeof merchant === 'string' ? merchant.trim() : null;
    const isFixedNormalized =
      txType === 'expense' ? Boolean(transactionData.is_fixed) : false;

    const totalInstallments =
      Number.isFinite(Number(rawInstallments)) && Number(rawInstallments) > 1
        ? Math.min(60, Math.floor(Number(rawInstallments)))
        : 1;

    const isRecurring =
      totalInstallments > 1
        ? false
        : Boolean(transactionData.is_recurring) ||
          (isFixedNormalized && transactionData.is_recurring !== false);
    const interval = (transactionData.recurrence_interval || 'monthly') as
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'yearly';
    const rawDate = typeof transactionData.date === 'string' ? transactionData.date.trim() : '';
    const txDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr;
    const cleanDueDate =
      typeof rawDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDueDate.trim())
        ? rawDueDate.trim()
        : null;
    const cleanWalletId = typeof wallet_id === 'string' && wallet_id ? wallet_id : null;
    const isSharedFlag = txType === 'expense' && Boolean(is_shared);
    const sharedPayerId: UserId =
      rawSharedPaidBy === 'julia' || rawSharedPaidBy === 'matheus'
        ? rawSharedPaidBy
        : user.id;
    const creatorWalletId =
      isSharedFlag && sharedPayerId !== user.id ? null : cleanWalletId;
    const explicitPaymentStatus =
      payment_status === 'paid' ||
      payment_status === 'overdue' ||
      payment_status === 'upcoming'
        ? payment_status
        : null;
    const statusRefDate = cleanDueDate || txDate;
    const baseIsPaid =
      explicitPaymentStatus !== null
        ? explicitPaymentStatus === 'paid'
        : typeof is_paid === 'boolean'
          ? is_paid
          : statusRefDate <= todayStr;

    const installmentAmounts =
      totalInstallments > 1
        ? installment_amount_mode === 'total'
          ? splitInstallments(baseAmount, totalInstallments)
          : Array.from({ length: totalInstallments }, () => baseAmount)
        : [baseAmount];

    const installmentGroupId = totalInstallments > 1 ? uuidv4() : null;
    const partnerInstallmentGroupId =
      totalInstallments > 1 && isSharedFlag ? uuidv4() : null;
    const anchorDay = Number(txDate.split('-')[2]) || 1;
    const dueAnchorDay = cleanDueDate
      ? Number(cleanDueDate.split('-')[2]) || anchorDay
      : anchorDay;

    const installmentDates: string[] = [txDate];
    const installmentDueDates: (string | null)[] = [cleanDueDate];
    for (let i = 1; i < totalInstallments; i++) {
      installmentDates.push(
        calculateNextDate(installmentDates[i - 1], 'monthly', anchorDay)
      );
      installmentDueDates.push(
        cleanDueDate && installmentDueDates[i - 1]
          ? calculateNextDate(installmentDueDates[i - 1]!, 'monthly', dueAnchorDay)
          : null
      );
    }

    const partnerId = getPartnerId(user.id);

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const partnerStore = getUserStore(partnerId);
      const cat = store.categories.find((c) => c.id === transactionData.category_id);
      const partnerCat = isSharedFlag
        ? resolvePartnerCategoryMock(user.id, partnerId, transactionData.category_id || null)
        : undefined;
      const wallet = cleanWalletId
        ? store.wallets.find((w) => w.id === cleanWalletId)
        : undefined;

      const createdList: Transaction[] = [];
      for (let i = 0; i < totalInstallments; i++) {
        const d = installmentDates[i];
        const dueD = installmentDueDates[i];
        const fullAmount = installmentAmounts[i];
        const [myShare, partnerShare] = isSharedFlag
          ? splitHalf(fullAmount)
          : [fullAmount, 0];
        const sharedGroupId = isSharedFlag ? uuidv4() : null;
        const paidFlag =
          i === 0 ? baseIsPaid : (dueD || d) <= todayStr ? baseIsPaid : false;
        const txTime = transactionData.time || new Date().toTimeString().split(' ')[0];
        const desc = transactionData.description || cleanMerchant || 'Sem descrição';

        const newTx: Transaction = {
          id: `tx-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: user.id,
          type: transactionData.type,
          amount: myShare,
          description: desc,
          category_id: transactionData.category_id || '',
          category: cat,
          wallet_id: creatorWalletId,
          wallet: creatorWalletId ? wallet : undefined,
          merchant: cleanMerchant,
          date: d,
          due_date: dueD,
          time: txTime,
          is_fixed: isFixedNormalized,
          is_recurring: isRecurring,
          recurrence_interval: isRecurring ? interval : null,
          recurrence_day: isRecurring ? anchorDay : null,
          installment_group_id: installmentGroupId,
          installment_number: totalInstallments > 1 ? i + 1 : null,
          installment_total: totalInstallments > 1 ? totalInstallments : null,
          is_shared: isSharedFlag,
          shared_paid_by: isSharedFlag ? sharedPayerId : null,
          shared_split_ratio: 0.5,
          shared_group_id: sharedGroupId,
          shared_total_amount: isSharedFlag ? fullAmount : null,
          is_paid: paidFlag,
          payment_status:
            i === 0
              ? explicitPaymentStatus
              : paidFlag
                ? 'paid'
                : 'upcoming',
          needs_review: Boolean(needs_review),
          source: transactionData.source || 'manual',
          notes: transactionData.notes || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        store.transactions.unshift(newTx);
        createdList.push(newTx);

        if (isSharedFlag && sharedGroupId) {
          partnerStore.transactions.unshift({
            ...newTx,
            id: `tx-p-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            user_id: partnerId,
            amount: partnerShare,
            category_id: partnerCat?.id || '',
            category: partnerCat,
            wallet_id: null,
            wallet: undefined,
            installment_group_id: partnerInstallmentGroupId,
          });
        }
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

      if (isRecurring && !skip_template_sync) {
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
    const partnerCategoryId = isSharedFlag
      ? await resolvePartnerCategoryIdSupabase(
          supabase,
          user.id,
          partnerId,
          transactionData.category_id || null
        )
      : null;

    const creatorRows: Record<string, unknown>[] = [];
    const partnerRows: Record<string, unknown>[] = [];

    installmentDates.forEach((d, i) => {
      const dueD = installmentDueDates[i];
      const fullAmount = installmentAmounts[i];
      const [myShare, partnerShare] = isSharedFlag
        ? splitHalf(fullAmount)
        : [fullAmount, 0];
      const sharedGroupId = isSharedFlag ? uuidv4() : null;
      const paidFlag =
        i === 0 ? baseIsPaid : (dueD || d) <= todayStr ? baseIsPaid : false;
      const desc = transactionData.description || cleanMerchant || 'Sem descrição';

      creatorRows.push({
        type: transactionData.type,
        amount: myShare,
        description: desc,
        category_id: transactionData.category_id || null,
        wallet_id: creatorWalletId,
        merchant: cleanMerchant || null,
        date: d,
        due_date: dueD,
        time: transactionData.time || undefined,
        is_fixed: isFixedNormalized,
        is_recurring: isRecurring,
        recurrence_interval: isRecurring ? interval : null,
        recurrence_day: isRecurring ? anchorDay : null,
        installment_group_id: installmentGroupId,
        installment_number: totalInstallments > 1 ? i + 1 : null,
        installment_total: totalInstallments > 1 ? totalInstallments : null,
        is_shared: isSharedFlag,
        shared_paid_by: isSharedFlag ? sharedPayerId : null,
        shared_split_ratio: 0.5,
        shared_group_id: sharedGroupId,
        shared_total_amount: isSharedFlag ? fullAmount : null,
        is_paid: paidFlag,
        payment_status:
          i === 0 ? explicitPaymentStatus : paidFlag ? 'paid' : 'upcoming',
        needs_review: Boolean(needs_review),
        source: transactionData.source || 'manual',
        notes: transactionData.notes || null,
        user_id: user.id,
      });

      if (isSharedFlag && sharedGroupId) {
        partnerRows.push({
          type: transactionData.type,
          amount: partnerShare,
          description: desc,
          category_id: partnerCategoryId,
          wallet_id: null,
          merchant: cleanMerchant || null,
          date: d,
          due_date: dueD,
          time: transactionData.time || undefined,
          is_fixed: isFixedNormalized,
          is_recurring: false,
          recurrence_interval: null,
          recurrence_day: null,
          installment_group_id: partnerInstallmentGroupId,
          installment_number: totalInstallments > 1 ? i + 1 : null,
          installment_total: totalInstallments > 1 ? totalInstallments : null,
          is_shared: true,
          shared_paid_by: sharedPayerId,
          shared_split_ratio: 0.5,
          shared_group_id: sharedGroupId,
          shared_total_amount: fullAmount,
          is_paid: paidFlag,
          payment_status:
            i === 0 ? explicitPaymentStatus : paidFlag ? 'paid' : 'upcoming',
          needs_review: false,
          source: transactionData.source || 'manual',
          notes: transactionData.notes || null,
          user_id: partnerId,
        });
      }
    });

    let { data: insertedRows, error } = await supabase
      .from('transactions')
      .insert(creatorRows)
      .select('*, category:categories(*)');

    if (error && error.message.toLowerCase().includes('due_date')) {
      creatorRows.forEach((row) => {
        delete row.due_date;
      });
      partnerRows.forEach((row) => {
        delete row.due_date;
      });
      const retry = await supabase
        .from('transactions')
        .insert(creatorRows)
        .select('*, category:categories(*)');
      insertedRows = retry.data;
      error = retry.error;
    }

    if (error || !insertedRows) {
      return NextResponse.json(
        { error: error?.message || 'Erro ao inserir transação' },
        { status: 500 }
      );
    }

    if (partnerRows.length > 0) {
      await supabase.from('transactions').insert(partnerRows);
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

    if (isRecurring && !skip_template_sync) {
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
    const id = typeof body?.id === 'string' ? body.id : '';

    if (!id) {
      return NextResponse.json(
        { error: 'Transaction id is required' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (body.type === 'income' || body.type === 'expense') updates.type = body.type;
    if (body.amount !== undefined) {
      const amt = Number(body.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return NextResponse.json(
          { error: 'O valor deve ser maior que zero' },
          { status: 400 }
        );
      }
      updates.amount = amt;
    }
    if (typeof body.description === 'string' && body.description.trim()) {
      updates.description = body.description.trim();
    }
    if ('category_id' in body) updates.category_id = body.category_id || null;
    if ('wallet_id' in body) updates.wallet_id = body.wallet_id || null;
    if ('merchant' in body) {
      updates.merchant =
        typeof body.merchant === 'string' && body.merchant.trim()
          ? body.merchant.trim()
          : null;
    }
    if (typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      updates.date = body.date;
    }
    if ('due_date' in body) {
      updates.due_date =
        typeof body.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.due_date)
          ? body.due_date
          : null;
    }
    if (typeof body.time === 'string' && body.time) updates.time = body.time;
    if (typeof body.is_fixed === 'boolean') updates.is_fixed = body.is_fixed;
    if (typeof body.is_recurring === 'boolean') updates.is_recurring = body.is_recurring;
    if (
      body.recurrence_interval === 'daily' ||
      body.recurrence_interval === 'weekly' ||
      body.recurrence_interval === 'monthly' ||
      body.recurrence_interval === 'yearly'
    ) {
      updates.recurrence_interval = body.recurrence_interval;
    }
    if ('recurrence_day' in body) {
      updates.recurrence_day = body.recurrence_day ? Number(body.recurrence_day) : null;
    }
    if (typeof body.is_shared === 'boolean') updates.is_shared = body.is_shared;
    if (body.shared_paid_by === 'matheus' || body.shared_paid_by === 'julia') {
      updates.shared_paid_by = body.shared_paid_by;
    }
    if (typeof body.is_paid === 'boolean') updates.is_paid = body.is_paid;
    if (
      body.payment_status === 'paid' ||
      body.payment_status === 'overdue' ||
      body.payment_status === 'upcoming' ||
      body.payment_status === null
    ) {
      updates.payment_status = body.payment_status;
    }
    if ('needs_review' in body) {
      updates.needs_review = Boolean(body.needs_review);
    } else {
      updates.needs_review = false;
    }
    if ('notes' in body) {
      updates.notes =
        typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;
    }

    if (updates.type === 'income') {
      updates.is_fixed = false;
      updates.is_shared = false;
    }

    const partnerId = getPartnerId(user.id);

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const partnerStore = getUserStore(partnerId);
      const idx = store.transactions.findIndex((t) => t.id === id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
      }

      const prevTx = store.transactions[idx];
      const nextIsShared =
        'is_shared' in updates
          ? updates.type === 'income'
            ? false
            : Boolean(updates.is_shared)
          : Boolean(prevTx.is_shared);

      const nextType = (updates.type as 'income' | 'expense' | undefined) ?? prevTx.type;
      const incomingAmount =
        updates.amount !== undefined
          ? Number(updates.amount)
          : Number(prevTx.shared_total_amount ?? prevTx.amount);

      const cat = updates.category_id
        ? store.categories.find((c) => c.id === updates.category_id)
        : prevTx.category;
      const wallet =
        'wallet_id' in updates
          ? updates.wallet_id
            ? store.wallets.find((w) => w.id === updates.wallet_id)
            : undefined
          : prevTx.wallet;

      let sharedGroupId = prevTx.shared_group_id ?? null;
      let sharedTotalAmount: number | null = prevTx.shared_total_amount ?? null;
      let sharedPaidBy: string | null = prevTx.shared_paid_by ?? null;
      let nextMyAmount =
        updates.amount !== undefined ? Number(updates.amount) : Number(prevTx.amount);

      if (nextIsShared && nextType === 'expense') {
        const [myShare, partnerShare] = splitHalf(incomingAmount);
        if (!sharedGroupId) sharedGroupId = uuidv4();
        sharedTotalAmount = incomingAmount;
        sharedPaidBy =
          (updates.shared_paid_by as string | undefined) || prevTx.shared_paid_by || user.id;
        nextMyAmount = myShare;

        const partnerCat = resolvePartnerCategoryMock(
          user.id,
          partnerId,
          (updates.category_id as string | null | undefined) || prevTx.category_id || null
        );
        const partnerIdx = partnerStore.transactions.findIndex(
          (t) => t.shared_group_id === sharedGroupId
        );

        const partnerUpdates: Partial<Transaction> = {
          description: (updates.description as string | undefined) ?? prevTx.description,
          date: (updates.date as string | undefined) ?? prevTx.date,
          due_date:
            'due_date' in updates
              ? (updates.due_date as string | null)
              : prevTx.due_date ?? null,
          is_fixed:
            updates.is_fixed !== undefined ? Boolean(updates.is_fixed) : prevTx.is_fixed,
          is_paid: 'is_paid' in updates ? Boolean(updates.is_paid) : prevTx.is_paid !== false,
          payment_status:
            'payment_status' in updates
              ? (updates.payment_status as Transaction['payment_status'])
              : prevTx.payment_status ?? null,
          notes:
            'notes' in updates ? (updates.notes as string | null) : prevTx.notes,
          amount: partnerShare,
          shared_total_amount: incomingAmount,
          shared_paid_by: sharedPaidBy,
          is_shared: true,
          shared_group_id: sharedGroupId,
          category_id: partnerCat?.id || '',
          category: partnerCat,
          updated_at: new Date().toISOString(),
        };

        if (partnerIdx !== -1) {
          partnerStore.transactions[partnerIdx] = {
            ...partnerStore.transactions[partnerIdx],
            ...partnerUpdates,
          };
        } else {
          partnerStore.transactions.unshift({
            ...prevTx,
            ...partnerUpdates,
            id: `tx-p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user_id: partnerId,
            wallet_id: null,
            wallet: undefined,
            is_recurring: false,
            recurrence_interval: null,
          } as Transaction);
        }
      } else if (prevTx.shared_group_id && !nextIsShared) {
        partnerStore.transactions = partnerStore.transactions.filter(
          (t) => t.shared_group_id !== prevTx.shared_group_id
        );
        sharedGroupId = null;
        sharedTotalAmount = null;
        sharedPaidBy = null;
        nextMyAmount = incomingAmount;
      }

      store.transactions[idx] = {
        ...prevTx,
        ...updates,
        amount: nextMyAmount,
        is_shared: nextIsShared,
        shared_group_id: sharedGroupId,
        shared_total_amount: sharedTotalAmount,
        shared_paid_by: sharedPaidBy,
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

      if (prevTx.installment_group_id && 'is_fixed' in updates && nextType === 'expense') {
        store.transactions.forEach((t) => {
          if (t.installment_group_id === prevTx.installment_group_id) {
            t.is_fixed = Boolean(updates.is_fixed);
          }
        });
        saveUserStores();
      }

      if (updated.is_recurring && updated.recurrence_interval) {
        if (updated.type === 'expense' && 'is_fixed' in updates) {
          const lowerDesc = updated.description.trim().toLowerCase();
          store.transactions.forEach((t) => {
            if (
              t.is_recurring &&
              t.type === updated.type &&
              t.description.trim().toLowerCase() === lowerDesc
            ) {
              t.is_fixed = updated.is_fixed;
            }
          });
          saveUserStores();
        }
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

    const supabase = createServerClient();
    const { data: prevTx } = await supabase
      .from('transactions')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!prevTx) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const nextIsShared =
      'is_shared' in updates
        ? updates.type === 'income'
          ? false
          : Boolean(updates.is_shared)
        : Boolean(prevTx.is_shared);
    const nextType = updates.type ?? prevTx.type;
    const incomingAmount =
      updates.amount !== undefined
        ? Number(updates.amount)
        : Number(prevTx.shared_total_amount ?? prevTx.amount);

    const creatorUpdates: Record<string, unknown> = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    if (nextIsShared && nextType === 'expense') {
      const [myShare, partnerShare] = splitHalf(incomingAmount);
      const sharedGroupId = prevTx.shared_group_id || uuidv4();
      const sharedPaidBy = prevTx.shared_paid_by || user.id;

      creatorUpdates.amount = myShare;
      creatorUpdates.is_shared = true;
      creatorUpdates.shared_group_id = sharedGroupId;
      creatorUpdates.shared_total_amount = incomingAmount;
      creatorUpdates.shared_paid_by = sharedPaidBy;

      const partnerCatId = await resolvePartnerCategoryIdSupabase(
        supabase,
        user.id,
        partnerId,
        updates.category_id ?? prevTx.category_id ?? null
      );

      const { data: existingPartner } = await supabase
        .from('transactions')
        .select('id')
        .eq('user_id', partnerId)
        .eq('shared_group_id', sharedGroupId)
        .maybeSingle();

      const partnerPayload: Record<string, unknown> = {
        type: nextType,
        amount: partnerShare,
        description: updates.description ?? prevTx.description,
        category_id: partnerCatId,
        date: updates.date ?? prevTx.date,
        due_date: 'due_date' in updates ? updates.due_date : prevTx.due_date ?? null,
        is_fixed: updates.is_fixed ?? prevTx.is_fixed,
        is_paid: 'is_paid' in updates ? Boolean(updates.is_paid) : prevTx.is_paid !== false,
        payment_status:
          'payment_status' in updates
            ? updates.payment_status
            : prevTx.payment_status ?? null,
        notes: 'notes' in updates ? updates.notes : prevTx.notes,
        is_shared: true,
        shared_paid_by: sharedPaidBy,
        shared_split_ratio: 0.5,
        shared_group_id: sharedGroupId,
        shared_total_amount: incomingAmount,
        updated_at: new Date().toISOString(),
      };

      if (existingPartner?.id) {
        const { error: pErr } = await supabase
          .from('transactions')
          .update(partnerPayload)
          .eq('id', existingPartner.id)
          .eq('user_id', partnerId);
        if (pErr && pErr.message.toLowerCase().includes('due_date')) {
          delete partnerPayload.due_date;
          await supabase
            .from('transactions')
            .update(partnerPayload)
            .eq('id', existingPartner.id)
            .eq('user_id', partnerId);
        }
      } else {
        const insertPartner = {
          ...partnerPayload,
          user_id: partnerId,
          wallet_id: null,
          merchant: prevTx.merchant,
          time: prevTx.time,
          source: prevTx.source || 'manual',
          is_recurring: false,
        };
        const { error: pInsErr } = await supabase.from('transactions').insert(insertPartner);
        if (pInsErr && pInsErr.message.toLowerCase().includes('due_date')) {
          delete (insertPartner as Record<string, unknown>).due_date;
          await supabase.from('transactions').insert(insertPartner);
        }
      }
    } else if (prevTx.shared_group_id && !nextIsShared) {
      await supabase
        .from('transactions')
        .delete()
        .eq('user_id', partnerId)
        .eq('shared_group_id', prevTx.shared_group_id);

      creatorUpdates.amount = incomingAmount;
      creatorUpdates.is_shared = false;
      creatorUpdates.shared_group_id = null;
      creatorUpdates.shared_total_amount = null;
      creatorUpdates.shared_paid_by = null;
    }

    let { data: transaction, error } = await supabase
      .from('transactions')
      .update(creatorUpdates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*, category:categories(*)')
      .single();

    if (error && error.message.toLowerCase().includes('due_date')) {
      delete creatorUpdates.due_date;
      const retry = await supabase
        .from('transactions')
        .update(creatorUpdates)
        .eq('id', id)
        .eq('user_id', user.id)
        .select('*, category:categories(*)')
        .single();
      transaction = retry.data;
      error = retry.error;
    }

    if (error || !transaction) {
      return NextResponse.json(
        { error: error?.message || 'Erro ao atualizar transação' },
        { status: 500 }
      );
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

    if (prevTx?.installment_group_id && 'is_fixed' in updates && nextType === 'expense') {
      await supabase
        .from('transactions')
        .update({ is_fixed: Boolean(transaction.is_fixed) })
        .eq('user_id', user.id)
        .eq('installment_group_id', prevTx.installment_group_id);
    }

    if (transaction.is_recurring && transaction.recurrence_interval) {
      if (transaction.type === 'expense' && 'is_fixed' in updates) {
        await supabase
          .from('transactions')
          .update({ is_fixed: Boolean(transaction.is_fixed) })
          .eq('user_id', user.id)
          .eq('is_recurring', true)
          .eq('type', transaction.type)
          .ilike('description', transaction.description.trim());
      }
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
      is_paid: transaction.is_paid !== false,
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

    if (id.startsWith('projected:')) {
      const parts = id.split(':');
      const tplId = parts[1];
      if (tplId) {
        await deleteRecurringSeries(user.id, { templateId: tplId });
      }
      return NextResponse.json({ success: true });
    }

    const partnerId = getPartnerId(user.id);

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const partnerStore = getUserStore(partnerId);
      const target = store.transactions.find((t) => t.id === id);
      if (!target) {
        return NextResponse.json({ success: true });
      }

      if (scope === 'all' && target.installment_group_id) {
        const sharedGroupsToRemove = new Set(
          store.transactions
            .filter(
              (t) =>
                t.installment_group_id === target.installment_group_id &&
                t.shared_group_id
            )
            .map((t) => t.shared_group_id!)
        );
        store.transactions = store.transactions.filter(
          (t) => t.installment_group_id !== target.installment_group_id
        );
        if (sharedGroupsToRemove.size > 0) {
          partnerStore.transactions = partnerStore.transactions.filter(
            (t) => !t.shared_group_id || !sharedGroupsToRemove.has(t.shared_group_id)
          );
        }
        saveUserStores();
      } else if (scope === 'all' && target.is_recurring) {
        await deleteRecurringSeries(user.id, {
          type: target.type,
          description: target.description,
          recurrence_interval: target.recurrence_interval,
        });
      } else {
        store.transactions = store.transactions.filter((t) => t.id !== id);
        if (target.shared_group_id) {
          partnerStore.transactions = partnerStore.transactions.filter(
            (t) => t.shared_group_id !== target.shared_group_id
          );
        }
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
        'id, type, description, is_recurring, recurrence_interval, source, installment_group_id, shared_group_id'
      )
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ success: true });
    }

    if (scope === 'all' && existing.installment_group_id) {
      const { data: groupRows } = await supabase
        .from('transactions')
        .select('shared_group_id')
        .eq('user_id', user.id)
        .eq('installment_group_id', existing.installment_group_id)
        .not('shared_group_id', 'is', null);

      const sharedGroupIds = (groupRows || [])
        .map((r) => r.shared_group_id)
        .filter(Boolean);

      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('user_id', user.id)
        .eq('installment_group_id', existing.installment_group_id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (sharedGroupIds.length > 0) {
        await supabase
          .from('transactions')
          .delete()
          .eq('user_id', partnerId)
          .in('shared_group_id', sharedGroupIds);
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

    if (existing.shared_group_id) {
      await supabase
        .from('transactions')
        .delete()
        .eq('user_id', partnerId)
        .eq('shared_group_id', existing.shared_group_id);
    }

    if (existing.is_recurring && existing.source !== 'recurring') {
      await deactivateMatchingRecurringTemplate(user.id, existing);
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
