'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { format, subMonths, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Download } from 'lucide-react';
import MonthlyReportComponent from '@/components/MonthlyReport';
import IncomeExpenseChart from '@/components/IncomeExpenseChart';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import { MonthlyReport, Transaction } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { downloadTransactionsCsv } from '@/lib/csv';

export default function ReportsPage() {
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

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reports?month=${monthStr}`);
      if (res.ok) {
        const data = await res.json();
        setReport(data.report || data);
        setPrevTotals({
          income: data.previousIncome ?? 0,
          expense: data.previousExpense ?? 0,
        });

        if (data.transactions) {
          setMonthTransactions(data.transactions);
        } else {
          setMonthTransactions([]);
        }
        if (data.topExpenses) {
          setTopExpenses(data.topExpenses);
        } else if (data.transactions) {
          const expenses = data.transactions
            .filter((t: Transaction) => t.type === 'expense')
            .sort((a: Transaction, b: Transaction) => b.amount - a.amount)
            .slice(0, 5);
          setTopExpenses(expenses);
        }

        if (data.fixedTotal !== undefined) {
          setFixedTotal(data.fixedTotal);
          setVariableTotal(data.variableTotal);
        } else if (data.transactions) {
          const fixed = data.transactions
            .filter((t: Transaction) => t.type === 'expense' && t.is_fixed)
            .reduce((sum: number, t: Transaction) => sum + t.amount, 0);
          const variable = data.transactions
            .filter((t: Transaction) => t.type === 'expense' && !t.is_fixed)
            .reduce((sum: number, t: Transaction) => sum + t.amount, 0);
          setFixedTotal(fixed);
          setVariableTotal(variable);
        }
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
        <div className="flex items-center gap-2">
          <EyeToggle />
          {monthTransactions.length > 0 && (
            <button
              type="button"
              onClick={() => downloadTransactionsCsv(monthTransactions, `peteca-${monthStr}`)}
              className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
              aria-label="Exportar CSV"
              title="Exportar CSV"
            >
              <Download className="w-[18px] h-[18px]" strokeWidth={1.8} />
            </button>
          )}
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
        <h2 className="text-bark font-semibold capitalize">
          {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
        </h2>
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
                    {Math.abs(report.comparisonWithPrevious.incomeChange).toFixed(1)}%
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
                    {Math.abs(report.comparisonWithPrevious.expenseChange).toFixed(1)}%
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
                  {formatCurrency(fixedTotal, true)}
                </p>
                <p className="text-stone text-xs mt-0.5 tabular-nums">
                  {fixedPercent.toFixed(1)}% do total
                </p>
                <div className="mt-2.5 w-full bg-sand rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-moss rounded-full h-2 transition-all"
                    style={{ width: `${fixedPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <p className="text-stone text-xs mb-1">Variáveis</p>
                <p className="value text-bark text-sm font-semibold tabular-nums">
                  {formatCurrency(variableTotal, true)}
                </p>
                <p className="text-stone text-xs mt-0.5 tabular-nums">
                  {variablePercent.toFixed(1)}% do total
                </p>
                <div className="mt-2.5 w-full bg-sand rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-amber rounded-full h-2 transition-all"
                    style={{ width: `${variablePercent}%` }}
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
                      {formatCurrency(t.amount, true)}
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
