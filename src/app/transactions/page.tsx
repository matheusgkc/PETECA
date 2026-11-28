'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, Search, Plus } from 'lucide-react';
import PeriodSelector from '@/components/PeriodSelector';
import TransactionList from '@/components/TransactionList';
import TransactionModal from '@/components/TransactionModal';
import EyeToggle from '@/components/EyeToggle';
import BranchIcon from '@/components/BranchIcon';
import EmptyState from '@/components/EmptyState';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import { Transaction, PeriodFilter } from '@/lib/types';
import { getPeriodDates, formatCurrency } from '@/lib/utils';

type FilterTab = 'all' | 'income' | 'expense' | 'apple_pay';

export default function TransactionsPage() {
  const [period, setPeriod] = useState<PeriodFilter>({
    type: 'month',
    ...getPeriodDates('month'),
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transactionType, setTransactionType] = useState<'income' | 'expense'>('expense');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | undefined>(undefined);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/transactions?startDate=${period.startDate}&endDate=${period.endDate}`
      );
      if (res.ok) {
        const data = await res.json();
        const list: Transaction[] = Array.isArray(data)
          ? data
          : data.transactions || [];
        setTransactions(list.map((t) => ({ ...t, amount: Number(t.amount) })));
      }
    } catch (err) {
      console.error('Erro ao buscar transações:', err);
    } finally {
      setLoading(false);
    }
  }, [period.startDate, period.endDate]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const filteredTransactions = useMemo(() => {
    let filtered = transactions;

    if (activeTab === 'income') {
      filtered = filtered.filter((t) => t.type === 'income');
    } else if (activeTab === 'expense') {
      filtered = filtered.filter((t) => t.type === 'expense');
    } else if (activeTab === 'apple_pay') {
      filtered = filtered.filter((t) => t.source === 'apple_pay');
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.merchant && t.merchant.toLowerCase().includes(q)) ||
          (t.category?.name && t.category.name.toLowerCase().includes(q))
      );
    }

    return filtered;
  }, [transactions, activeTab, searchQuery]);

  const summary = useMemo(() => {
    const income = filteredTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = filteredTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    return { income, expense, balance: income - expense };
  }, [filteredTransactions]);

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: 'Todas' },
    { key: 'income', label: 'Entradas' },
    { key: 'expense', label: 'Saídas' },
    { key: 'apple_pay', label: 'Apple Pay' },
  ];

  const handlePeriodChange = (newPeriod: PeriodFilter) => {
    setPeriod(newPeriod);
  };

  const handleTransactionSaved = () => {
    setIsModalOpen(false);
    setSelectedTransaction(undefined);
    fetchTransactions();
  };

  return (
    <div className="space-y-4 py-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-bark text-2xl font-medium tracking-tight">Extrato</h1>
        <div className="flex items-center gap-2">
          <EyeToggle />
          <button
            type="button"
            onClick={() => fetchTransactions()}
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Atualizar extrato"
            title="Atualizar"
          >
            <RefreshCw className={`w-[18px] h-[18px] ${loading ? 'animate-spin' : ''}`} strokeWidth={1.8} />
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <PeriodSelector period={period} onChange={handlePeriodChange} />

      {/* Summary Strip */}
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5 inline-flex items-center justify-center gap-1">
            <BranchIcon type="income" size={13} className="text-moss" />
            <span>Entradas</span>
          </p>
          <p className="value text-moss font-semibold text-sm tabular-nums truncate">
            {formatCurrency(summary.income, true)}
          </p>
        </div>
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5 inline-flex items-center justify-center gap-1">
            <BranchIcon type="expense" size={13} className="text-clay" />
            <span>Saídas</span>
          </p>
          <p className="value text-clay font-semibold text-sm tabular-nums truncate">
            {formatCurrency(summary.expense, true)}
          </p>
        </div>
        <div className="px-3 py-3 text-center">
          <p className="text-stone text-xs mb-0.5">Saldo</p>
          <p
            className={`value font-semibold text-sm tabular-nums truncate ${
              summary.balance >= 0 ? 'text-moss' : 'text-clay'
            }`}
          >
            {formatCurrency(summary.balance)}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="bg-sand rounded-xl p-1 flex gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              activeTab === tab.key
                ? 'bg-bark text-cream'
                : 'text-stone hover:text-bark'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="bg-cream border border-pebble rounded-xl px-4 py-3 flex items-center gap-3">
        <Search className="w-4 h-4 text-stone shrink-0" strokeWidth={1.8} />
        <input
          type="text"
          placeholder="Buscar por descrição, loja ou categoria..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-transparent text-bark placeholder:text-stone text-sm outline-none flex-1"
        />
      </div>

      {/* Transaction List */}
      {loading ? (
        <LoadingSkeleton type="list" count={8} />
      ) : filteredTransactions.length === 0 ? (
        <EmptyState
          title="Nenhuma transação encontrada"
          description={
            searchQuery
              ? 'Tente buscar com outros termos'
              : 'Adicione uma transação tocando em Novo'
          }
          actionLabel={!searchQuery ? 'Nova transação' : undefined}
          onAction={
            !searchQuery
              ? () => {
                  setSelectedTransaction(undefined);
                  setTransactionType('expense');
                  setIsModalOpen(true);
                }
              : undefined
          }
        />
      ) : (
        <TransactionList
          transactions={filteredTransactions}
          onTransactionClick={(tx) => {
            setSelectedTransaction(tx);
            setTransactionType(tx.type);
            setIsModalOpen(true);
          }}
        />
      )}

      {/* Floating Action Button */}
      <button
        type="button"
        onClick={() => {
          setSelectedTransaction(undefined);
          setTransactionType('expense');
          setIsModalOpen(true);
        }}
        className="fixed bottom-24 right-4 w-14 h-14 bg-bark text-cream rounded-2xl shadow-md flex items-center justify-center hover:bg-soil transition-colors z-20"
        aria-label="Nova transação"
      >
        <Plus size={24} strokeWidth={2} />
      </button>

      {/* Transaction Modal */}
      <TransactionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedTransaction(undefined);
        }}
        transaction={selectedTransaction}
        type={transactionType}
        onSaved={handleTransactionSaved}
      />
    </div>
  );
}
