'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Search,
  Plus,
  SlidersHorizontal,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  ArrowDownLeft,
} from 'lucide-react';
import PeriodSelector from '@/components/PeriodSelector';
import TransactionList from '@/components/TransactionList';
import TransactionModal from '@/components/TransactionModal';
import ImportCsvModal from '@/components/ImportCsvModal';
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
import { downloadTransactionsCsv } from '@/lib/csv';

type FilterTab = 'all' | 'income' | 'expense' | 'apple_pay';
type NatureFilter = 'all' | 'fixed' | 'variable' | 'installment' | 'recurring';
type SortOption = 'insertion' | 'amount_desc' | 'amount_asc';

export default function TransactionsPage() {
  const [period, setPeriod] = useState<PeriodFilter>({
    type: 'month',
    ...getPeriodDates('month'),
  });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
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
  const [isImportOpen, setIsImportOpen] = useState(false);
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

  const baseFiltered = useMemo(() => {
    let filtered = transactions;

    if (activeTab === 'income') {
      filtered = filtered.filter((t) => t.type === 'income');
    } else if (activeTab === 'expense') {
      filtered = filtered.filter((t) => t.type === 'expense');
    } else if (activeTab === 'apple_pay') {
      filtered = filtered.filter((t) => t.source === 'apple_pay');
    }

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
    transactions,
    activeTab,
    selectedCategoryId,
    selectedWalletId,
    natureFilter,
    searchQuery,
  ]);

  const { statusSummary, receivableTotal } = useMemo(() => {
    const acc = {
      paid: { total: 0 },
      overdue: { total: 0 },
      upcoming: { total: 0 },
    };
    let receivable = 0;
    for (const t of baseFiltered) {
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
  }, [baseFiltered, todayStr]);

  const filteredTransactions = useMemo(() => {
    let list = baseFiltered;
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
  }, [baseFiltered, statusFilter, sortBy, todayStr]);

  const activeAdvancedCount =
    (selectedCategoryId !== 'all' ? 1 : 0) +
    (selectedWalletId !== 'all' ? 1 : 0) +
    (natureFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'insertion' ? 1 : 0);

  const summary = useMemo(() => {
    const countable = filteredTransactions.filter((t) => !t.is_disabled_recurring);
    const income = countable
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = countable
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
          is_fixed: tx.is_fixed,
          is_recurring: false,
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
            onClick={() => setIsImportOpen(true)}
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Importar CSV"
            title="Importar CSV"
          >
            <Upload className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => downloadTransactionsCsv(filteredTransactions)}
            disabled={filteredTransactions.length === 0}
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors disabled:opacity-40"
            aria-label="Exportar CSV"
            title="Exportar CSV"
          >
            <Download className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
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

      {/* Expense Status Strip (Pagos / Vencidos / A vencer) */}
      <div className="bg-cream border border-pebble rounded-2xl grid grid-cols-3 divide-x divide-pebble overflow-hidden">
        <button
          type="button"
          onClick={() => setStatusFilter((s) => (s === 'paid' ? 'all' : 'paid'))}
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
          onClick={() => setStatusFilter((s) => (s === 'overdue' ? 'all' : 'overdue'))}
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
          onClick={() => setStatusFilter((s) => (s === 'upcoming' ? 'all' : 'upcoming'))}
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
          onClick={() =>
            setStatusFilter((s) => (s === 'receivable' ? 'all' : 'receivable'))
          }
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
                {wallets.map((w) => (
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

      {/* Import CSV Modal */}
      <ImportCsvModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImported={fetchTransactions}
        categories={categories}
        wallets={wallets}
      />
    </div>
  );
}
