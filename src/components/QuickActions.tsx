'use client';

import BranchIcon from './BranchIcon';

interface QuickActionsProps {
  onAddIncome?: () => void;
  onAddExpense?: () => void;
  onNewTransaction?: (type: 'income' | 'expense') => void;
}

export default function QuickActions({
  onAddIncome,
  onAddExpense,
  onNewTransaction,
}: QuickActionsProps) {
  const handleIncome = () => {
    if (onAddIncome) onAddIncome();
    else onNewTransaction?.('income');
  };

  const handleExpense = () => {
    if (onAddExpense) onAddExpense();
    else onNewTransaction?.('expense');
  };

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        onClick={handleIncome}
        className="flex items-center justify-center gap-2 h-11 px-4 bg-moss hover:opacity-90 text-white rounded-xl font-medium text-sm transition-all active:scale-[0.98]"
      >
        <BranchIcon type="income" size={18} className="text-white" />
        <span>Nova Entrada</span>
      </button>

      <button
        type="button"
        onClick={handleExpense}
        className="flex items-center justify-center gap-2 h-11 px-4 bg-clay hover:opacity-90 text-white rounded-xl font-medium text-sm transition-all active:scale-[0.98]"
      >
        <BranchIcon type="expense" size={18} className="text-white" />
        <span>Nova Saída</span>
      </button>
    </div>
  );
}
