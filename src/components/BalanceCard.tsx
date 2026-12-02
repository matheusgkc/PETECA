'use client';

import { formatCurrency } from '@/lib/utils';
import { usePrivacy } from '@/contexts/PrivacyContext';
import EyeToggle from './EyeToggle';
import BranchIcon from './BranchIcon';

interface BalanceCardProps {
  totalIncome?: number;
  income?: number;
  totalExpense?: number;
  expense?: number;
  balance: number;
  realizedBalance?: number | null;
  showToggle?: boolean;
}

export default function BalanceCard({
  totalIncome,
  income,
  totalExpense,
  expense,
  balance,
  realizedBalance,
  showToggle = true,
}: BalanceCardProps) {
  const resolvedIncome = totalIncome ?? income ?? 0;
  const resolvedExpense = totalExpense ?? expense ?? 0;
  const { valuesHidden } = usePrivacy();

  return (
    <div className="bg-cream border border-pebble rounded-2xl p-6 shadow-sm">
      <div className="flex justify-between items-start mb-1">
        <div>
          <p className="text-stone text-xs font-medium uppercase tracking-wider mb-1">
            Saldo do período
          </p>
          <p
            className={`font-display text-4xl font-semibold tracking-tight ${
              balance < 0 ? 'text-clay' : 'text-bark'
            }`}
          >
            {valuesHidden ? '••••••' : formatCurrency(balance)}
          </p>
        </div>
        {showToggle && <EyeToggle />}
      </div>

      <div className="border-t border-pebble mt-4 pt-4 flex gap-6">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-moss/10 flex items-center justify-center shrink-0">
            <BranchIcon type="income" size={18} className="text-moss" />
          </div>
          <div>
            <p className="text-stone text-xs">Entradas</p>
            <p className="text-moss font-semibold text-sm tabular-nums">
              {valuesHidden ? '••••' : formatCurrency(resolvedIncome, true)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-clay/10 flex items-center justify-center shrink-0">
            <BranchIcon type="expense" size={18} className="text-clay" />
          </div>
          <div>
            <p className="text-stone text-xs">Saídas</p>
            <p className="text-clay font-semibold text-sm tabular-nums">
              {valuesHidden ? '••••' : formatCurrency(resolvedExpense, true)}
            </p>
          </div>
        </div>
      </div>

      {typeof realizedBalance === 'number' &&
        Math.abs(realizedBalance - balance) >= 0.01 && (
          <div className="mt-3 pt-3 border-t border-pebble/70 flex items-center justify-between text-xs">
            <span className="text-stone">Realizado até hoje</span>
            <span
              className={`font-semibold tabular-nums ${
                realizedBalance >= 0 ? 'text-moss' : 'text-clay'
              }`}
            >
              {valuesHidden ? '••••' : formatCurrency(realizedBalance)}
            </span>
          </div>
        )}
    </div>
  );
}
