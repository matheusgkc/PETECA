'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { format, subMonths, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Settings } from 'lucide-react';
import MonthlyReportComponent from '@/components/MonthlyReport';
import { IncomeExpenseChart } from '@/components/Charts';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import { usePrivacy } from '@/contexts/PrivacyContext';
import { MonthlyReport, Transaction } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { getCached, setCached } from '@/lib/client-cache';

export default function ReportsPage() {
  const { valuesHidden } = usePrivacy();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [prevTotals, setPrevTotals] = useState<{ income: number; expense: number }>({
    income: 0,
    expense: 0,
  });
  const [topExpenses, setTopExpenses] = useState<Transaction[]>([]);
  const [monthTransactions, setMonthTransactions] = useState<Transaction[]>([]);
  const [fixedTotal, setFixedTotal] = useState(0);
  const [variableTotal, setVariableTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const monthStr = format(currentMonth, 'yyyy-MM');
  const isCurrentMonth = monthStr === format(new Date(), 'yyyy-MM');

  const fetchReport = useCallback(async () => {
    const cacheKey = `reports:${monthStr}`;
    const cached = getCached<{
      report: MonthlyReport;
      prevIncome: number;
      prevExpense: number;
      transactions: Transaction[];
      topExpenses: Transaction[];
      fixedTotal: number;
      variableTotal: number;
    }>(cacheKey);

    if (cached) {
      setReport(cached.report);
      setPrevTotals({ income: cached.prevIncome, expense: cached.prevExpense });
      setMonthTransactions(cached.transactions);
      setTopExpenses(cached.topExpenses);
      setFixedTotal(cached.fixedTotal);
      setVariableTotal(cached.variableTotal);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch(`/api/reports?month=${monthStr}`);
      if (res.ok) {
        const data = await res.json();
        const nextReport = data.report || data;
        const nextPrevIncome = data.previousIncome ?? 0;
        const nextPrevExpense = data.previousExpense ?? 0;
        const nextTxs: Transaction[] = data.transactions || [];
        const nextTop: Transaction[] = data.topExpenses
          ? data.topExpenses
          : [...nextTxs]
              .filter((t) => t.type === 'expense')
              .sort((a, b) => Number(b.amount) - Number(a.amount))
              .slice(0, 5);
        const nextFixed =
          data.fixedTotal !== undefined
            ? data.fixedTotal
            : nextTxs
                .filter((t) => t.type === 'expense' && t.is_fixed)
                .reduce((s, t) => s + Number(t.amount), 0);
        const nextVariable =
          data.variableTotal !== undefined
            ? data.variableTotal
            : nextTxs
                .filter((t) => t.type === 'expense' && !t.is_fixed)
                .reduce((s, t) => s + Number(t.amount), 0);

        setReport(nextReport);
        setPrevTotals({ income: nextPrevIncome, expense: nextPrevExpense });
        setMonthTransactions(nextTxs);
        setTopExpenses(nextTop);
        setFixedTotal(nextFixed);
        setVariableTotal(nextVariable);

        setCached(cacheKey, {
          report: nextReport,
          prevIncome: nextPrevIncome,
          prevExpense: nextPrevExpense,
          transactions: nextTxs,
          topExpenses: nextTop,
          fixedTotal: nextFixed,
          variableTotal: nextVariable,
        });
      }
    } catch (err) {
      console.error('Erro ao buscar relatório:', err);
    } finally {
      setLoading(false);
    }
  }, [monthStr]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const totalExpenses = fixedTotal + variableTotal;
  const fixedPercent = totalExpenses > 0 ? (fixedTotal / totalExpenses) * 100 : 0;
  const variablePercent = totalExpenses > 0 ? (variableTotal / totalExpenses) * 100 : 0;

  const comparisonChartData = useMemo(() => {
    if (!report) return [];
    return [
      {
        label: 'Mês anterior',
        income: prevTotals.income,
        expense: prevTotals.expense,
      },
      {
        label: 'Mês atual',
        income: report.totalIncome,
        expense: report.totalExpense,
      },
    ];
  }, [report, prevTotals]);

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-bark text-2xl font-medium tracking-tight">Relatórios</h1>
        <div className="flex items-center gap-1.5">
          <EyeToggle />
          <Link
            href="/settings"
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Configurações"
            title="Configurações"
          >
            <Settings size={18} strokeWidth={1.8} />
          </Link>
        </div>
      </div>

      {/* Month Selector */}
      <div className="flex justify-between items-center">
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={2} />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="text-bark font-semibold capitalize">
            {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
          </h2>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setCurrentMonth(new Date())}
              className="px-2 py-0.5 rounded-lg bg-moss/12 text-moss hover:bg-moss hover:text-white text-[10px] font-semibold transition-colors"
            >
              Atual
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
          className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
          aria-label="Próximo mês"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton type="card" />
      ) : report ? (
        <>
          <MonthlyReportComponent report={report} />

          {comparisonChartData.length > 0 && (
            <div className="space-y-2.5">
              <IncomeExpenseChart data={comparisonChartData} />
              <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-2 divide-x divide-pebble overflow-hidden">
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-stone text-xs">Receita</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-moss tabular-nums">
                    {report.comparisonWithPrevious.incomeChange >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    {valuesHidden
                      ? '•••%'
                      : `${Math.abs(report.comparisonWithPrevious.incomeChange).toFixed(1)}%`}
                  </span>
                </div>
                <div className="p-3.5 flex items-center justify-between">
                  <span className="text-stone text-xs">Despesa</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-clay tabular-nums">
                    {report.comparisonWithPrevious.expenseChange >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" strokeWidth={2} />
                    )}
                    {valuesHidden
                      ? '•••%'
                      : `${Math.abs(report.comparisonWithPrevious.expenseChange).toFixed(1)}%`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Fixed vs Variable */}
          <div>
            <p className="text-stone text-xs font-medium uppercase tracking-wider mb-3">
              Gastos fixos e variáveis
            </p>
            <div className="bg-cream border border-pebble rounded-2xl p-4 grid grid-cols-2 gap-4">
              <div>
                <p className="text-stone text-xs mb-1">Fixos</p>
                <p className="value text-bark text-sm font-semibold tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(fixedTotal, true)}
                </p>
                <p className="text-stone text-xs mt-0.5 tabular-nums">
                  {valuesHidden ? '•••% do total' : `${fixedPercent.toFixed(1)}% do total`}
                </p>
                <div className="mt-2.5 w-full bg-sand rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-moss rounded-full h-2 transition-all"
                    style={{ width: `${valuesHidden ? 0 : fixedPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <p className="text-stone text-xs mb-1">Variáveis</p>
                <p className="value text-bark text-sm font-semibold tabular-nums">
                  {valuesHidden ? '••••' : formatCurrency(variableTotal, true)}
                </p>
                <p className="text-stone text-xs mt-0.5 tabular-nums">
                  {valuesHidden ? '•••% do total' : `${variablePercent.toFixed(1)}% do total`}
                </p>
                <div className="mt-2.5 w-full bg-sand rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-amber rounded-full h-2 transition-all"
                    style={{ width: `${valuesHidden ? 0 : variablePercent}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Top 5 Expenses */}
          {topExpenses.length > 0 && (
            <div>
              <p className="text-stone text-xs font-medium uppercase tracking-wider mb-3">
                Maiores despesas
              </p>
              <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
                {topExpenses.map((t, idx) => (
                  <div
                    key={t.id}
                    className="px-4 py-3.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-stone text-xs w-5 tabular-nums">{idx + 1}</span>
                      <div className="min-w-0">
                        <p className="text-bark text-sm font-medium truncate">{t.description}</p>
                        {t.category?.name && (
                          <p className="text-stone text-xs">{t.category.name}</p>
                        )}
                      </div>
                    </div>
                    <p className="value text-clay font-semibold text-sm tabular-nums">
                      {valuesHidden ? '••••' : formatCurrency(t.amount, true)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="bg-cream border border-pebble rounded-2xl p-6 text-center">
          <p className="text-stone text-xs">Nenhum dado disponível para este mês</p>
        </div>
      )}
    </div>
  );
}
