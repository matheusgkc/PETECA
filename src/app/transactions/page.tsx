'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Search,
  Plus,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  ArrowDownLeft,
} from 'lucide-react';
import PeriodSelector from '@/components/PeriodSelector';
import TransactionList from '@/components/TransactionList';
import TransactionModal from '@/components/TransactionModal';
import EyeToggle from '@/components/EyeToggle';
import BranchIcon from '@/components/BranchIcon';
import EmptyState from '@/components/EmptyState';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import { Transaction, PeriodFilter, Category, Wallet, PaymentStatus } from '@/lib/types';
import {
  getPeriodDates,
  formatCurrency,
  getPaymentStatus,
  getTodayLocalDate,
} from '@/lib/utils';

type FilterTab = 'all' | 'income' | 'expense' | 'apple_pay';
type NatureFilter = 'all' | 'fixed' | 'variable' | 'installment' | 'recurring';
type SortOption = 'insertion' | 'amount_desc' | 'amount_asc';

export default function TransactionsPage() {
  const [period, setPeriod] = useState<PeriodFilter>({
    type: 'month',
    ...getPeriodDates('month'),
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [overdueFromPrevious, setOverdueFromPrevious] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus | 'receivable'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [selectedWalletId, setSelectedWalletId] = useState('all');
  const [natureFilter, setNatureFilter] = useState<NatureFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('insertion');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transactionType, setTransactionType] = useState<'income' | 'expense'>('expense');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | undefined>(undefined);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const st = sp.get('status');
    if (st === 'paid' || st === 'overdue' || st === 'upcoming' || st === 'receivable') {
      setStatusFilter(st);
    }
  }, []);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const today = getTodayLocalDate();
      const isCurrentPeriod = period.startDate <= today && period.endDate >= today;
      const res = await fetch(
        `/api/transactions?startDate=${period.startDate}&endDate=${period.endDate}${
          isCurrentPeriod ? '&includeOverdue=true' : ''
        }`
      );
      if (res.ok) {
        const data = await res.json();
        const list: Transaction[] = Array.isArray(data)
          ? data
          : data.transactions || [];
        const prevOverdue: Transaction[] = Array.isArray(data?.overdueFromPrevious)
          ? data.overdueFromPrevious
          : [];
        setTransactions(list.map((t) => ({ ...t, amount: Number(t.amount) })));
        setOverdueFromPrevious(
          prevOverdue.map((t) => ({ ...t, amount: Number(t.amount) }))
        );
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

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setCategories(data);
      })
      .catch(() => {});

    fetch('/api/wallets')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setWallets(data);
      })
      .catch(() => {});
  }, []);

  const todayStr = getTodayLocalDate();

  const activeWallets = useMemo(
    () => wallets.filter((w) => w.is_active !== false),
    [wallets]
  );

  useEffect(() => {
    if (
      selectedWalletId !== 'all' &&
      wallets.length > 0 &&
      !activeWallets.some((w) => w.id === selectedWalletId)
    ) {
      setSelectedWalletId('all');
    }
  }, [selectedWalletId, wallets.length, activeWallets]);

  const allCombinedTransactions = useMemo(
    () => [...overdueFromPrevious, ...transactions],
    [overdueFromPrevious, transactions]
  );

  const nonTypeFiltered = useMemo(() => {
    let filtered = allCombinedTransactions;

    if (selectedCategoryId !== 'all') {
      filtered = filtered.filter((t) => t.category_id === selectedCategoryId);
    }

    if (selectedWalletId !== 'all') {
      filtered = filtered.filter((t) => t.wallet_id === selectedWalletId);
    }

    if (natureFilter === 'fixed') {
      filtered = filtered.filter((t) => t.is_fixed);
    } else if (natureFilter === 'variable') {
      filtered = filtered.filter((t) => !t.is_fixed);
    } else if (natureFilter === 'installment') {
      filtered = filtered.filter(
        (t) => (t.installment_total && t.installment_total > 1) || Boolean(t.installment_group_id)
      );
    } else if (natureFilter === 'recurring') {
      filtered = filtered.filter((t) => t.is_recurring);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          (t.merchant && t.merchant.toLowerCase().includes(q)) ||
          (t.category?.name && t.category.name.toLowerCase().includes(q)) ||
          (t.wallet?.name && t.wallet.name.toLowerCase().includes(q))
      );
    }

    return filtered;
  }, [
    allCombinedTransactions,
    selectedCategoryId,
    selectedWalletId,
    natureFilter,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    const countable = nonTypeFiltered.filter(
      (t) => !t.is_disabled_recurring && !t.carried_overdue
    );
    const income = countable
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = countable
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    return { income, expense, balance: income - expense };
  }, [nonTypeFiltered]);

  const { statusSummary, receivableTotal } = useMemo(() => {
    const acc = {
      paid: { total: 0 },
      overdue: { total: 0 },
      upcoming: { total: 0 },
    };
    let receivable = 0;
    const baseForStatus =
      activeTab === 'apple_pay'
        ? nonTypeFiltered.filter((t) => t.source === 'apple_pay')
        : nonTypeFiltered;

    for (const t of baseForStatus) {
      if (t.is_disabled_recurring) continue;
      const st = getPaymentStatus(t, todayStr);
      if (t.type === 'income') {
        if (st !== 'paid') {
          receivable += t.amount;
        }
      } else {
        acc[st].total += t.amount;
      }
    }
    return { statusSummary: acc, receivableTotal: receivable };
  }, [nonTypeFiltered, activeTab, todayStr]);

  const filteredTransactions = useMemo(() => {
    let list = nonTypeFiltered;

    if (activeTab === 'income') {
      list = list.filter((t) => t.type === 'income');
    } else if (activeTab === 'expense') {
      list = list.filter((t) => t.type === 'expense');
    } else if (activeTab === 'apple_pay') {
      list = list.filter((t) => t.source === 'apple_pay');
    }

    if (statusFilter === 'receivable') {
      list = list.filter(
        (t) =>
          !t.is_disabled_recurring &&
          t.type === 'income' &&
          getPaymentStatus(t, todayStr) !== 'paid'
      );
    } else if (statusFilter !== 'all') {
      list = list.filter(
        (t) =>
          !t.is_disabled_recurring &&
          t.type === 'expense' &&
          getPaymentStatus(t, todayStr) === statusFilter
      );
    }

    if (sortBy === 'amount_desc') {
      return [...list].sort((a, b) => b.amount - a.amount);
    }
    if (sortBy === 'amount_asc') {
      return [...list].sort((a, b) => a.amount - b.amount);
    }
    return list;
  }, [nonTypeFiltered, activeTab, statusFilter, sortBy, todayStr]);

  const activeAdvancedCount =
    (selectedCategoryId !== 'all' ? 1 : 0) +
    (selectedWalletId !== 'all' ? 1 : 0) +
    (natureFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'insertion' ? 1 : 0);

  const handleSelectTab = (next: FilterTab, toggleSame = false) => {
    const resolved = toggleSame && activeTab === next ? 'all' : next;
    setActiveTab(resolved);
    if (
      resolved === 'income' &&
      (statusFilter === 'paid' ||
        statusFilter === 'overdue' ||
        statusFilter === 'upcoming')
    ) {
      setStatusFilter('all');
    } else if (resolved === 'expense' && statusFilter === 'receivable') {
      setStatusFilter('all');
    }
  };

  const handleSelectStatus = (next: PaymentStatus | 'receivable') => {
    const resolved = statusFilter === next ? 'all' : next;
    setStatusFilter(resolved);
    if (
      (resolved === 'paid' ||
        resolved === 'overdue' ||
        resolved === 'upcoming') &&
      activeTab === 'income'
    ) {
      setActiveTab('all');
    } else if (resolved === 'receivable' && activeTab === 'expense') {
      setActiveTab('all');
    }
  };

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

  const handleChangeStatus = async (tx: Transaction, nextStatus: PaymentStatus) => {
    if (tx.id.startsWith('projected:')) {
      await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: tx.type,
          amount: tx.amount,
          description: tx.description,
          category_id: tx.category_id,
          wallet_id: tx.wallet_id || null,
          date: tx.date,
          due_date: tx.due_date || null,
          is_fixed: tx.is_fixed,
          is_recurring: true,
          recurrence_interval: tx.recurrence_interval || 'monthly',
          skip_template_sync: true,
          is_paid: nextStatus === 'paid',
          payment_status: nextStatus,
          source: 'recurring',
          notes: tx.notes,
        }),
      });
      fetchTransactions();
      return;
    }

    await fetch('/api/transactions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: tx.id,
        is_paid: nextStatus === 'paid',
        payment_status: nextStatus,
      }),
    });
    fetchTransactions();
  };

  return (
    <div className="space-y-4 py-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-bark text-2xl font-medium tracking-tight">Extrato</h1>
        <div className="flex items-center gap-1.5">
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

      {/* Summary Strip (clicável como filtro de Entradas / Saídas / Todas) */}
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        <button
          type="button"
          onClick={() => handleSelectTab('income', true)}
          className={`px-3 py-3 text-center transition-colors ${
            activeTab === 'income' ? 'bg-moss/10' : 'hover:bg-sand/40'
          }`}
        >
          <p
            className={`text-xs mb-0.5 inline-flex items-center justify-center gap-1 ${
              activeTab === 'income' ? 'text-moss font-medium' : 'text-stone'
            }`}
          >
            <BranchIcon type="income" size={13} className="text-moss" />
            <span>Entradas</span>
          </p>
          <p className="value text-moss font-semibold text-sm tabular-nums truncate">
            {formatCurrency(summary.income, true)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('expense', true)}
          className={`px-3 py-3 text-center transition-colors ${
            activeTab === 'expense' ? 'bg-clay/10' : 'hover:bg-sand/40'
          }`}
        >
          <p
            className={`text-xs mb-0.5 inline-flex items-center justify-center gap-1 ${
              activeTab === 'expense' ? 'text-clay font-medium' : 'text-stone'
            }`}
          >
            <BranchIcon type="expense" size={13} className="text-clay" />
            <span>Saídas</span>
          </p>
          <p className="value text-clay font-semibold text-sm tabular-nums truncate">
            {formatCurrency(summary.expense, true)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setStatusFilter('all');
          }}
          className="px-3 py-3 text-center transition-colors hover:bg-sand/40"
        >
          <p className="text-stone text-xs mb-0.5">Saldo</p>
          <p
            className={`value font-semibold text-sm tabular-nums truncate ${
              summary.balance >= 0 ? 'text-moss' : 'text-clay'
            }`}
          >
            {formatCurrency(summary.balance)}
          </p>
        </button>
      </div>

      {/* Expense Status Strip (Pagos / Vencidos / A vencer) */}
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        <button
          type="button"
          onClick={() => handleSelectStatus('paid')}
          className={`px-3 py-3 text-center transition-colors ${
            statusFilter === 'paid' ? 'bg-moss/10' : 'hover:bg-sand/40'
          }`}
        >
          <p
            className={`text-xs mb-0.5 inline-flex items-center justify-center gap-1 ${
              statusFilter === 'paid' ? 'text-moss font-medium' : 'text-stone'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-moss shrink-0" strokeWidth={2} />
            <span>Pagos</span>
          </p>
          <p className="value text-moss font-semibold text-sm tabular-nums truncate">
            {formatCurrency(statusSummary.paid.total, true)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus('overdue')}
          className={`px-3 py-3 text-center transition-colors ${
            statusFilter === 'overdue' ? 'bg-clay/10' : 'hover:bg-sand/40'
          }`}
        >
          <p
            className={`text-xs mb-0.5 inline-flex items-center justify-center gap-1 ${
              statusFilter === 'overdue' ? 'text-clay font-medium' : 'text-stone'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-clay shrink-0" strokeWidth={2} />
            <span>Vencidos</span>
          </p>
          <p className="value text-clay font-semibold text-sm tabular-nums truncate">
            {formatCurrency(statusSummary.overdue.total, true)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSelectStatus('upcoming')}
          className={`px-3 py-3 text-center transition-colors ${
            statusFilter === 'upcoming' ? 'bg-[#D4A359]/15' : 'hover:bg-sand/40'
          }`}
        >
          <p
            className={`text-xs mb-0.5 inline-flex items-center justify-center gap-1 ${
              statusFilter === 'upcoming' ? 'text-[#8B5E18] font-medium' : 'text-stone'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#9A6B20] shrink-0" strokeWidth={2} />
            <span>A vencer</span>
          </p>
          <p className="value text-[#9A6B20] font-semibold text-sm tabular-nums truncate">
            {formatCurrency(statusSummary.upcoming.total, true)}
          </p>
        </button>
      </div>

      {/* Separate Receivable Income Strip */}
      {receivableTotal > 0 && (
        <button
          type="button"
          onClick={() => handleSelectStatus('receivable')}
          className={`w-full rounded-2xl border px-4 py-2.5 flex items-center justify-between text-xs transition-colors ${
            statusFilter === 'receivable'
              ? 'bg-moss/10 border-moss/40 text-moss'
              : 'bg-cream border-pebble text-bark hover:bg-sand/40'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ArrowDownLeft className="w-3.5 h-3.5 text-moss shrink-0" strokeWidth={2} />
            <span>Entradas a receber</span>
          </span>
          <span className="value font-semibold text-moss tabular-nums">
            +{formatCurrency(receivableTotal, true)}
          </span>
        </button>
      )}

      {/* Filter Tabs */}
      <div className="bg-sand rounded-xl p-1 flex gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleSelectTab(tab.key, false)}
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

      {/* Search Bar + Filter Button */}
      <div className="flex gap-2">
        <div className="bg-cream border border-pebble rounded-xl px-4 py-2.5 flex items-center gap-3 flex-1 min-w-0">
          <Search className="w-4 h-4 text-stone shrink-0" strokeWidth={1.8} />
          <input
            type="text"
            placeholder="Buscar descrição, loja ou categoria..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent text-bark placeholder:text-stone text-base sm:text-sm outline-none flex-1 min-w-0"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`px-3.5 rounded-xl border flex items-center gap-1.5 text-xs font-medium transition-colors shrink-0 ${
            showFilters || activeAdvancedCount > 0
              ? 'bg-bark text-cream border-bark'
              : 'bg-cream border-pebble text-stone hover:text-bark'
          }`}
          aria-label="Filtros avançados"
        >
          <SlidersHorizontal size={15} strokeWidth={1.8} />
          {activeAdvancedCount > 0 && (
            <span className="tabular-nums">{activeAdvancedCount}</span>
          )}
        </button>
      </div>

      {/* Advanced Filters Drawer */}
      {showFilters && (
        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1 block">
                Categoria
              </label>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3 py-2 text-base sm:text-xs text-bark focus:outline-none focus:border-bark"
              >
                <option value="all">Todas</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1 block">
                Conta / Cartão
              </label>
              <select
                value={selectedWalletId}
                onChange={(e) => setSelectedWalletId(e.target.value)}
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3 py-2 text-base sm:text-xs text-bark focus:outline-none focus:border-bark"
              >
                <option value="all">Todas</option>
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1 block">
                Classificação
              </label>
              <select
                value={natureFilter}
                onChange={(e) => setNatureFilter(e.target.value as NatureFilter)}
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3 py-2 text-base sm:text-xs text-bark focus:outline-none focus:border-bark"
              >
                <option value="all">Todos</option>
                <option value="fixed">Somente fixos</option>
                <option value="variable">Somente variáveis</option>
                <option value="installment">Parcelados</option>
                <option value="recurring">Recorrentes</option>
              </select>
            </div>

            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1 block">
                Ordenação
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-3 py-2 text-base sm:text-xs text-bark focus:outline-none focus:border-bark"
              >
                <option value="insertion">Ordem de lançamento</option>
                <option value="amount_desc">Maior valor</option>
                <option value="amount_asc">Menor valor</option>
              </select>
            </div>
          </div>

          {(activeAdvancedCount > 0 || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setSelectedWalletId('all');
                setNatureFilter('all');
                setSortBy('insertion');
                setStatusFilter('all');
              }}
              className="text-xs font-medium text-clay hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      )}

      {/* Subtle Hold Hint */}
      {!loading && filteredTransactions.length > 0 && (
        <p className="text-[11px] text-stone px-1">
          Segure o clique (ou clique com botão direito) em uma compra para definir como Pago, A vencer ou Vencida.
        </p>
      )}

      {/* Transaction List */}
      {loading ? (
        <LoadingSkeleton type="list" count={8} />
      ) : filteredTransactions.length === 0 ? (
        <EmptyState
          title="Nenhuma transação encontrada"
          description={
            searchQuery || activeAdvancedCount > 0 || statusFilter !== 'all'
              ? 'Tente ajustar os filtros ou buscar com outros termos'
              : 'Adicione uma transação tocando em Novo'
          }
          actionLabel={
            !searchQuery && activeAdvancedCount === 0 && statusFilter === 'all'
              ? 'Nova transação'
              : undefined
          }
          onAction={
            !searchQuery && activeAdvancedCount === 0 && statusFilter === 'all'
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
          sortOrder={
            sortBy === 'amount_desc' || sortBy === 'amount_asc'
              ? 'flat'
              : 'insertion'
          }
          onChangeStatus={handleChangeStatus}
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
        categories={categories}
        wallets={wallets}
        type={transactionType}
        onSaved={handleTransactionSaved}
      />
    </div>
  );
}
