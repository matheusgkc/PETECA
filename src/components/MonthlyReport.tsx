'use client';

import { TrendingUp, TrendingDown } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { usePrivacy } from '@/contexts/PrivacyContext';
import type { MonthlyReport as MonthlyReportType } from '@/lib/types';
import { CategoryPieChart } from './Charts';
import BranchIcon from './BranchIcon';
import CategoryIcon from './CategoryIcon';

interface MonthlyReportProps {
  report: MonthlyReportType;
}

export default function MonthlyReport({ report }: MonthlyReportProps) {
  const { valuesHidden } = usePrivacy();
  const summaryCards = [
    {
      label: 'Entradas',
      value: report.totalIncome,
      change: report.comparisonWithPrevious.incomeChange,
      color: 'text-moss',
      isExpense: false,
    },
    {
      label: 'Saídas',
      value: report.totalExpense,
      change: report.comparisonWithPrevious.expenseChange,
      color: 'text-clay',
      isExpense: true,
    },
    {
      label: 'Saldo',
      value: report.balance,
      change: report.comparisonWithPrevious.balanceChange,
      color: report.balance >= 0 ? 'text-bark' : 'text-clay',
      isExpense: false,
    },
  ];

  const nonZeroCategories = report.byCategory.filter((cs) => cs.total > 0);
  const budgetedCategories = report.byCategory.filter(
    (cs) => cs.monthlyLimit && cs.monthlyLimit > 0
  );

  const pieData = nonZeroCategories.map((cs) => ({
    name: cs.category.name,
    value: cs.total,
    color: cs.category.color,
    icon: cs.category.icon,
  }));

  const totalExpenses = nonZeroCategories.reduce((s, c) => s + c.total, 0);

  return (
    <div className="space-y-4">
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        {summaryCards.map((card) => {
          const isPositive = card.change >= 0;
          const isGood = card.isExpense ? !isPositive : isPositive;
          return (
            <div key={card.label} className="p-3.5 text-center">
              <p className="text-[11px] font-medium text-stone mb-1 inline-flex items-center justify-center gap-1">
                {card.label === 'Entradas' && (
                  <BranchIcon type="income" size={12} className="text-moss" />
                )}
                {card.label === 'Saídas' && (
                  <BranchIcon type="expense" size={12} className="text-clay" />
                )}
                <span>{card.label}</span>
              </p>
              <p className={`value text-sm font-semibold ${card.color} truncate tabular-nums`}>
                {valuesHidden ? '••••' : formatCurrency(card.value, true)}
              </p>
              <div className="mt-1 inline-flex items-center justify-center gap-0.5">
                {isPositive ? (
                  <TrendingUp
                    className={`w-3 h-3 ${isGood ? 'text-moss' : 'text-clay'}`}
                    strokeWidth={2}
                  />
                ) : (
                  <TrendingDown
                    className={`w-3 h-3 ${isGood ? 'text-moss' : 'text-clay'}`}
                    strokeWidth={2}
                  />
                )}
                <span
                  className={`text-[10px] font-medium tabular-nums ${
                    isGood ? 'text-moss' : 'text-clay'
                  }`}
                >
                  {Math.abs(card.change).toFixed(1)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {budgetedCategories.length > 0 && (
        <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-3.5">
          <h3 className="text-stone text-xs font-medium uppercase tracking-wider">
            Orçamento por categoria
          </h3>
          {budgetedCategories.map((cs) => {
            const limit = cs.monthlyLimit || 1;
            const ratio = cs.total / limit;
            const pct = Math.min(100, ratio * 100);
            const over = cs.total > limit;
            const warning = !over && ratio >= 0.8;
            const barColor = over ? '#B85D43' : warning ? '#D4A359' : '#5F7A3A';
            return (
              <div key={`budget-${cs.category.id}`} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white"
                      style={{ backgroundColor: cs.category.color }}
                    >
                      <CategoryIcon name={cs.category.icon} size={12} strokeWidth={2} />
                    </span>
                    <span className="text-xs font-medium text-bark truncate">
                      {cs.category.name}
                    </span>
                  </div>
                  <span className="text-xs tabular-nums shrink-0">
                    <span className={`font-semibold ${over ? 'text-clay' : 'text-bark'}`}>
                      {valuesHidden ? '••••' : formatCurrency(cs.total, true)}
                    </span>{' '}
                    <span className="text-stone">
                      / {valuesHidden ? '••••' : formatCurrency(limit, true)}
                    </span>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-sand overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
                <div className="flex justify-between text-[11px] tabular-nums">
                  <span className={over ? 'text-clay font-medium' : warning ? 'text-[#B87D28] font-medium' : 'text-stone'}>
                    {over
                      ? `Excedido em ${formatCurrency(cs.total - limit, true)}`
                      : warning
                        ? `Atenção: ${(ratio * 100).toFixed(0)}% do limite`
                        : `Restam ${formatCurrency(limit - cs.total, true)}`}
                  </span>
                  <span className="text-stone">{(ratio * 100).toFixed(0)}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pieData.length > 0 && <CategoryPieChart data={pieData} />}

      {nonZeroCategories.length > 0 && (
        <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-3.5">
          <h3 className="text-stone text-xs font-medium uppercase tracking-wider">
            Comparação por categoria
          </h3>
          {nonZeroCategories.map((cs) => {
            const pct = totalExpenses > 0 ? (cs.total / totalExpenses) * 100 : 0;
            const changePositive = cs.change >= 0;
            return (
              <div key={cs.category.id} className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white"
                    style={{ backgroundColor: cs.category.color }}
                  >
                    <CategoryIcon name={cs.category.icon} size={12} strokeWidth={2} />
                  </span>
                  <span className="text-xs text-bark font-medium flex-1 truncate">
                    {cs.category.name}
                  </span>
                  <span className="value text-xs font-semibold text-bark tabular-nums">
                    {formatCurrency(cs.total, true)}
                  </span>
                  <span className="text-[10px] text-stone w-8 text-right tabular-nums">
                    {pct.toFixed(0)}%
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="flex-1 h-1.5 rounded-full bg-sand overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: cs.category.color,
                      }}
                    />
                  </div>
                  <div className="w-12 text-right inline-flex items-center justify-end gap-0.5">
                    {changePositive ? (
                      <TrendingUp className="w-3 h-3 text-clay" strokeWidth={2} />
                    ) : (
                      <TrendingDown className="w-3 h-3 text-moss" strokeWidth={2} />
                    )}
                    <span
                      className={`text-[10px] font-medium tabular-nums ${
                        changePositive ? 'text-clay' : 'text-moss'
                      }`}
                    >
                      {Math.abs(cs.change).toFixed(0)}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
