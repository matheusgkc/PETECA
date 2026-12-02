import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore } from '@/lib/mock-data';
import {
  syncAndMaterializeRecurring,
  projectRecurringForPeriod,
  markDisabledRecurringTransactions,
} from '@/lib/recurring';
import type { Category, CategorySummary, Transaction } from '@/lib/types';

function getMonthRange(monthStr: string) {
  const [year, month] = monthStr.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    startDate: start.toISOString().split('T')[0],
    endDate: end.toISOString().split('T')[0],
  };
}

function getPreviousMonth(monthStr: string): string {
  const [year, month] = monthStr.split('-').map(Number);
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

function calcChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 10000) / 100;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month');

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: 'month parameter is required (YYYY-MM)' },
        { status: 400 }
      );
    }

    const currentRange = getMonthRange(month);
    const prevMonth = getPreviousMonth(month);
    const prevRange = getMonthRange(prevMonth);

    const activeTemplates = await syncAndMaterializeRecurring(user.id);
    const store = getUserStore(user.id);
    let userCategories: Category[] = store.categories;
    let currentTransactions: Transaction[] = [];
    let prevTransactions: Transaction[] = [];

    if (!isSupabaseConfigured()) {
      const realCurrent = store.transactions.filter(
        (t) => t.date >= currentRange.startDate && t.date <= currentRange.endDate
      );
      const realPrev = store.transactions.filter(
        (t) => t.date >= prevRange.startDate && t.date <= prevRange.endDate
      );
      currentTransactions = markDisabledRecurringTransactions(activeTemplates, [
        ...realCurrent,
        ...projectRecurringForPeriod(
          activeTemplates,
          store.transactions,
          currentRange.startDate,
          currentRange.endDate
        ),
      ]).filter((t) => !t.is_disabled_recurring);
      prevTransactions = markDisabledRecurringTransactions(activeTemplates, [
        ...realPrev,
        ...projectRecurringForPeriod(
          activeTemplates,
          store.transactions,
          prevRange.startDate,
          prevRange.endDate
        ),
      ]).filter((t) => !t.is_disabled_recurring);
    } else {
      const supabase = createServerClient();
      const [currentRes, prevRes, catsRes] = await Promise.all([
        supabase
          .from('transactions')
          .select('*, category:categories(*)')
          .eq('user_id', user.id)
          .gte('date', currentRange.startDate)
          .lte('date', currentRange.endDate),
        supabase
          .from('transactions')
          .select('*, category:categories(*)')
          .eq('user_id', user.id)
          .gte('date', prevRange.startDate)
          .lte('date', prevRange.endDate),
        supabase
          .from('categories')
          .select('*')
          .eq('user_id', user.id),
      ]);

      if (!catsRes.error && catsRes.data) {
        userCategories = catsRes.data.map((c) => ({
          ...c,
          monthly_limit:
            c.monthly_limit !== null && c.monthly_limit !== undefined
              ? Number(c.monthly_limit)
              : null,
        }));
      }

      if (currentRes.error) {
        return NextResponse.json(
          { error: currentRes.error.message },
          { status: 500 }
        );
      }
      if (prevRes.error) {
        return NextResponse.json(
          { error: prevRes.error.message },
          { status: 500 }
        );
      }

      const realCurrent: Transaction[] = (currentRes.data || []).map((t) => ({
        ...t,
        amount: Number(t.amount),
      }));
      const realPrev: Transaction[] = (prevRes.data || []).map((t) => ({
        ...t,
        amount: Number(t.amount),
      }));

      currentTransactions = markDisabledRecurringTransactions(activeTemplates, [
        ...realCurrent,
        ...projectRecurringForPeriod(
          activeTemplates,
          realCurrent,
          currentRange.startDate,
          currentRange.endDate
        ),
      ]).filter((t) => !t.is_disabled_recurring);
      prevTransactions = markDisabledRecurringTransactions(activeTemplates, [
        ...realPrev,
        ...projectRecurringForPeriod(
          activeTemplates,
          realPrev,
          prevRange.startDate,
          prevRange.endDate
        ),
      ]).filter((t) => !t.is_disabled_recurring);
    }

    const totalIncome = currentTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const totalExpense = currentTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const balance = totalIncome - totalExpense;

    const prevIncome = prevTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const prevExpense = prevTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const prevBalance = prevIncome - prevExpense;

    // Expense breakdown by category
    const categoryMap = new Map<
      string,
      { category: Category; total: number; count: number }
    >();

    currentTransactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const catId = t.category_id || 'uncategorized';
        const existing = categoryMap.get(catId);
        const cat = t.category || store.categories.find((c) => c.id === catId);
        if (existing) {
          existing.total += Number(t.amount);
          existing.count += 1;
        } else {
          categoryMap.set(catId, {
            category: cat || {
              id: 'uncategorized',
              name: 'Sem categoria',
              icon: 'tag',
              color: '#9C8B7A',
              type: 'expense',
            },
            total: Number(t.amount),
            count: 1,
          });
        }
      });

    const prevCategoryMap = new Map<string, number>();
    prevTransactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const catId = t.category_id || 'uncategorized';
        prevCategoryMap.set(catId, (prevCategoryMap.get(catId) || 0) + Number(t.amount));
      });

    // Ensure budgeted expense categories also appear even if R$ 0 spent this month
    for (const cat of userCategories) {
      if (
        cat.type === 'expense' &&
        cat.monthly_limit &&
        Number(cat.monthly_limit) > 0 &&
        !categoryMap.has(cat.id)
      ) {
        categoryMap.set(cat.id, {
          category: cat,
          total: 0,
          count: 0,
        });
      }
    }

    const byCategory: CategorySummary[] = Array.from(categoryMap.entries())
      .map(([catId, item]) => {
        const previousTotal = prevCategoryMap.get(catId) || 0;
        const percentage =
          totalExpense > 0
            ? Math.round((item.total / totalExpense) * 10000) / 100
            : 0;
        const limitRaw = item.category.monthly_limit;
        const monthlyLimit =
          limitRaw !== null && limitRaw !== undefined && Number(limitRaw) > 0
            ? Number(limitRaw)
            : null;
        return {
          category: item.category,
          total: item.total,
          percentage,
          count: item.count,
          previousTotal,
          change: calcChange(item.total, previousTotal),
          monthlyLimit,
        };
      })
      .sort((a, b) => b.total - a.total);

    const fixedTotal = currentTransactions
      .filter((t) => t.type === 'expense' && t.is_fixed)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const variableTotal = currentTransactions
      .filter((t) => t.type === 'expense' && !t.is_fixed)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const topExpenses = currentTransactions
      .filter((t) => t.type === 'expense')
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5);

    const report = {
      month,
      totalIncome,
      totalExpense,
      balance,
      byCategory,
      comparisonWithPrevious: {
        incomeChange: calcChange(totalIncome, prevIncome),
        expenseChange: calcChange(totalExpense, prevExpense),
        balanceChange: calcChange(balance, prevBalance),
      },
      previousIncome: prevIncome,
      previousExpense: prevExpense,
      fixedTotal,
      variableTotal,
      topExpenses,
      transactions: currentTransactions,
    };

    return NextResponse.json(report);
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
