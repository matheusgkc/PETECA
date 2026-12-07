'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertTriangle,
  Users,
  Wallet as WalletIcon,
  Plus,
} from 'lucide-react';
import type {
  Transaction,
  TransactionFormData,
  Category,
  Wallet,
  PaymentStatus,
} from '@/lib/types';
import { formatCurrency, getPaymentStatus, getTodayLocalDate } from '@/lib/utils';
import { suggestCategoryForDescription } from '@/lib/client-cache';
import { useToast } from '@/contexts/ToastContext';
import BranchIcon from './BranchIcon';
import CategoryIcon from './CategoryIcon';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit?: (data: TransactionFormData) => void | Promise<void>;
  onSaved?: () => void;
  onSavedWithData?: (tx: Transaction) => void;
  transaction?: Transaction;
  categories?: Category[];
  wallets?: Wallet[];
  type?: 'income' | 'expense';
  defaultDate?: string;
  defaultShared?: boolean;
  defaultPaidBy?: 'matheus' | 'julia';
  initialValues?: {
    description?: string;
    amount?: number;
    notes?: string;
  };
}

type FrequencyMode = 'single' | 'installment' | 'recurring';

export default function TransactionModal({
  isOpen,
  onClose,
  onSubmit,
  onSaved,
  onSavedWithData,
  transaction,
  categories: providedCategories,
  wallets: providedWallets,
  type: initialType = 'expense',
  defaultDate,
  defaultShared = false,
  defaultPaidBy,
  initialValues,
}: TransactionModalProps) {
  const { showToast } = useToast();
  const [fetchedCategories, setFetchedCategories] = useState<Category[]>([]);
  const [fetchedWallets, setFetchedWallets] = useState<Wallet[]>([]);
  const categories = providedCategories ?? fetchedCategories;
  const allWallets = useMemo(
    () => (fetchedWallets.length > 0 ? fetchedWallets : (providedWallets ?? [])),
    [fetchedWallets, providedWallets]
  );

  const [type, setType] = useState<'income' | 'expense'>(transaction?.type ?? initialType);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? '');
  const [walletId, setWalletId] = useState(transaction?.wallet_id ?? '');
  const [date, setDate] = useState(transaction?.date ?? getTodayLocalDate());
  const [dueDate, setDueDate] = useState(transaction?.due_date ?? '');
  const [isFixed, setIsFixed] = useState(transaction?.is_fixed ?? false);
  const [frequency, setFrequency] = useState<FrequencyMode>(
    transaction?.is_recurring ? 'recurring' : 'single'
  );
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    transaction?.recurrence_interval ?? 'monthly'
  );
  const [installmentsCount, setInstallmentsCount] = useState('2');
  const [installmentAmountMode, setInstallmentAmountMode] = useState<
    'per_installment' | 'total'
  >('total');
  const [isShared, setIsShared] = useState(Boolean(transaction?.is_shared ?? defaultShared));
  const [sharedPaidBy, setSharedPaidBy] = useState<'matheus' | 'julia'>(
    transaction?.shared_paid_by === 'julia' ? 'julia' : defaultPaidBy || 'matheus'
  );
  const [loggedUserId, setLoggedUserId] = useState<'matheus' | 'julia'>('matheus');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [statusTouched, setStatusTouched] = useState(false);
  const [notes, setNotes] = useState(transaction?.notes ?? '');
  const [showNotes, setShowNotes] = useState(Boolean(transaction?.notes));
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetStartYRef = useRef<number | null>(null);
  const addAnotherRef = useRef(false);

  const isProjected = Boolean(transaction?.id?.startsWith('projected:'));
  const isEditing = Boolean(transaction && !isProjected);
  const isInstallmentItem = Boolean(
    transaction &&
      ((transaction.installment_total && transaction.installment_total > 1) ||
        transaction.installment_group_id)
  );
  const isMultiMonthItem = Boolean(
    transaction && (transaction.is_recurring || isProjected || isInstallmentItem)
  );

  // Disabled wallets must vanish from Nova transação; only show on edit if already linked
  const visibleWallets = useMemo(
    () =>
      allWallets.filter(
        (w) => w.is_active !== false || (isEditing && w.id === walletId)
      ),
    [allWallets, isEditing, walletId]
  );

  useEffect(() => {
    if (!isOpen) return;

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    if (!providedCategories) {
      fetch('/api/categories')
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          if (active && Array.isArray(data)) {
            setFetchedCategories(data);
          }
        })
        .catch((err) => console.error('Erro ao buscar categorias:', err));
    }
    // Always fetch latest wallets so disabled accounts disappear immediately
    fetch('/api/wallets')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) {
          setFetchedWallets(data);
        }
      })
      .catch(() => {});
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const uid = data?.user?.id;
        if (active && (uid === 'matheus' || uid === 'julia')) {
          setLoggedUserId(uid);
          if (!transaction && !defaultPaidBy) {
            setSharedPaidBy(uid);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, providedCategories]);

  useEffect(() => {
    setConfirmingDelete(false);
    setStatusTouched(false);
    setSubmitError(null);
    setCategoryTouched(Boolean(transaction));
    setSheetDragY(0);
    addAnotherRef.current = false;
    const todayStr = getTodayLocalDate();
    if (transaction) {
      setType(transaction.type);
      const displayAmt =
        transaction.is_shared && transaction.shared_total_amount
          ? transaction.shared_total_amount
          : transaction.amount;
      setAmount(displayAmt.toString());
      setDescription(transaction.description);
      setCategoryId(transaction.category_id);
      setWalletId(transaction.wallet_id ?? '');
      setDate(transaction.date);
      setDueDate(transaction.due_date ?? '');
      setIsFixed(transaction.is_fixed);
      setFrequency(transaction.is_recurring ? 'recurring' : 'single');
      setRecurrenceInterval(transaction.recurrence_interval ?? 'monthly');
      setInstallmentsCount(String(transaction.installment_total ?? 2));
      setInstallmentAmountMode('total');
      setIsShared(Boolean(transaction.is_shared));
      setSharedPaidBy(transaction.shared_paid_by === 'julia' ? 'julia' : 'matheus');
      setPaymentStatus(getPaymentStatus(transaction, todayStr));
      setNotes(transaction.notes ?? '');
      setShowNotes(Boolean(transaction.notes));
    } else {
      const initialDate = defaultDate || todayStr;
      setType(initialType);
      setAmount(
        initialValues?.amount && initialValues.amount > 0
          ? String(initialValues.amount)
          : ''
      );
      setDescription(initialValues?.description ?? '');
      setCategoryId('');
      setWalletId('');
      setDate(initialDate);
      setDueDate('');
      setIsFixed(false);
      setFrequency('single');
      setRecurrenceInterval('monthly');
      setInstallmentsCount('2');
      setInstallmentAmountMode('total');
      setIsShared(defaultShared);
      setSharedPaidBy(defaultPaidBy || loggedUserId);
      setPaymentStatus(initialDate <= todayStr ? 'paid' : 'upcoming');
      setNotes(initialValues?.notes ?? '');
      setShowNotes(Boolean(initialValues?.notes));
    }
  }, [
    transaction,
    initialType,
    isOpen,
    defaultDate,
    defaultShared,
    defaultPaidBy,
    loggedUserId,
    initialValues?.amount,
    initialValues?.description,
    initialValues?.notes,
  ]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  useEffect(() => {
    if (!isOpen || transaction) return;
    if (!categoryId && filteredCategories.length > 0) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [isOpen, transaction, categoryId, filteredCategories]);

  useEffect(() => {
    if (!isOpen || transaction) return;
    const firstActive = visibleWallets[0];
    if (walletId && !visibleWallets.some((w) => w.id === walletId)) {
      setWalletId(firstActive?.id ?? '');
    } else if (!walletId && firstActive) {
      setWalletId(firstActive.id);
    }
  }, [isOpen, transaction, walletId, visibleWallets]);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!isEditing && !statusTouched && !dueDate) {
      const todayStr = getTodayLocalDate();
      setPaymentStatus(nextDate <= todayStr ? 'paid' : 'upcoming');
    }
  };

  const handleDueDateChange = (nextDue: string) => {
    setDueDate(nextDue);
    if (!isEditing && !statusTouched) {
      const todayStr = getTodayLocalDate();
      const refDate = nextDue || date;
      if (type === 'income') {
        setPaymentStatus(refDate <= todayStr ? 'paid' : 'upcoming');
      } else if (nextDue) {
        setPaymentStatus(
          nextDue < todayStr ? 'overdue' : nextDue > todayStr ? 'upcoming' : 'paid'
        );
      } else {
        setPaymentStatus(date <= todayStr ? 'paid' : 'upcoming');
      }
    }
  };

  const handleToggleFixed = () => {
    setIsFixed((prev) => {
      const next = !prev;
      if (next && !isProjected && !isInstallmentItem && frequency === 'single') {
        setFrequency('recurring');
      }
      return next;
    });
  };

  const handleTypeChange = (nextType: 'income' | 'expense') => {
    setType(nextType);
    if (nextType === 'income') {
      setIsFixed(false);
      setIsShared(false);
      if (paymentStatus === 'overdue') {
        setPaymentStatus('upcoming');
      }
    }
    const matchingCategories = categories.filter((c) => c.type === nextType);
    const matchesCurrent = matchingCategories.some((c) => c.id === categoryId);
    if (!matchesCurrent) {
      setCategoryId(matchingCategories[0]?.id ?? '');
    }
  };

  const parsedAmount = parseFloat(amount);
  const parsedInstallments = Math.min(
    60,
    Math.max(2, parseInt(installmentsCount, 10) || 2)
  );
  const previewPerInstallment =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? installmentAmountMode === 'total'
        ? parsedAmount / parsedInstallments
        : parsedAmount
      : 0;
  const previewTotal =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? installmentAmountMode === 'total'
        ? parsedAmount
        : parsedAmount * parsedInstallments
      : 0;

  const handleDescriptionChange = (nextDesc: string) => {
    setDescription(nextDesc);
    if (!isEditing && !categoryTouched) {
      const suggested = suggestCategoryForDescription(type, nextDesc);
      if (suggested && filteredCategories.some((c) => c.id === suggested)) {
        setCategoryId(suggested);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setSubmitError('Informe um valor maior que zero.');
      return;
    }

    const isRec = isProjected || frequency === 'recurring';
    const isInst = !isEditing && !isProjected && frequency === 'installment';

    const payload: TransactionFormData & { skip_template_sync?: boolean } = {
      type,
      amount: parsedAmount,
      description,
      category_id: categoryId || filteredCategories[0]?.id || '',
      wallet_id: walletId || null,
      merchant: transaction?.merchant ?? undefined,
      date,
      due_date: dueDate || null,
      is_fixed: type === 'expense' ? isFixed : false,
      is_recurring: isRec,
      recurrence_interval: isRec
        ? isProjected
          ? transaction?.recurrence_interval || 'monthly'
          : recurrenceInterval
        : undefined,
      installments: isInst ? parsedInstallments : undefined,
      installment_amount_mode: isInst ? installmentAmountMode : undefined,
      is_shared: type === 'expense' ? isShared : false,
      shared_paid_by: type === 'expense' && isShared ? sharedPaidBy : null,
      is_paid: paymentStatus === 'paid',
      payment_status: paymentStatus,
      needs_review: false,
      notes: notes.trim() ? notes.trim() : undefined,
      skip_template_sync: isProjected ? true : undefined,
    };

    const keepOpenForAnother = addAnotherRef.current && !isEditing && !isProjected;
    addAnotherRef.current = false;

    setSubmitting(true);
    try {
      if (onSubmit) {
        await onSubmit(payload);
      } else {
        const res = await fetch('/api/transactions', {
          method: isEditing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isEditing && transaction ? { id: transaction.id, ...payload } : payload
          ),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || 'Não foi possível salvar a transação.');
        }
        const savedTx = await res.json().catch(() => null);
        if (savedTx) {
          onSavedWithData?.(savedTx);
        }
      }
      showToast({
        message: isEditing ? 'Transação atualizada!' : 'Transação adicionada!',
        tone: 'success',
      });
      if (keepOpenForAnother) {
        setAmount('');
        setDescription('');
        setNotes('');
        setShowNotes(false);
        setCategoryTouched(false);
        setSubmitError(null);
      } else {
        onSaved?.();
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Erro de conexão ao salvar. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmedDelete = async () => {
    if (!transaction) return;
    setSubmitError(null);
    setDeleting(true);
    try {
      const scope = isMultiMonthItem ? 'all' : 'single';
      const res = await fetch(
        `/api/transactions?id=${encodeURIComponent(transaction.id)}&scope=${scope}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || 'Não foi possível excluir a transação.');
      }
      showToast({ message: 'Transação excluída.', tone: 'default' });
      onSaved?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Erro ao excluir transação.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    sheetStartYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (sheetStartYRef.current === null) return;
    const dy = Math.max(0, e.clientY - sheetStartYRef.current);
    setSheetDragY(dy);
  };

  const handleSheetPointerEnd = () => {
    if (sheetStartYRef.current === null) return;
    sheetStartYRef.current = null;
    if (sheetDragY > 85) {
      setSheetDragY(0);
      onClose();
    } else {
      setSheetDragY(0);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center overflow-hidden">
      <div
        className="fixed inset-0 bg-dark-bark/80 backdrop-blur-md touch-none"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-lg bg-cream border-t border-pebble rounded-t-3xl shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden transition-transform duration-150"
        style={{
          transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
        }}
      >
        {/* Drag Handle + Header */}
        <div
          onPointerDown={handleSheetPointerDown}
          onPointerMove={handleSheetPointerMove}
          onPointerUp={handleSheetPointerEnd}
          onPointerCancel={handleSheetPointerEnd}
          className="touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="flex justify-center pt-3 pb-2">
            <div className="w-10 h-1 bg-pebble rounded-full mx-auto" />
          </div>

          <div className="flex items-center justify-between px-5 sm:px-6 pb-3.5 border-b border-pebble/60">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-semibold text-bark truncate">
                {isEditing
                  ? 'Editar transação'
                  : isProjected
                    ? 'Confirmar lançamento previsto'
                    : 'Nova transação'}
              </h2>
              {isInstallmentItem && transaction?.installment_number && (
                <span className="px-2 py-0.5 rounded-full bg-sand border border-pebble text-[11px] font-medium text-soil shrink-0 tabular-nums">
                  {transaction.installment_number}/{transaction.installment_total}
                </span>
              )}
            </div>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-sand border border-pebble text-stone hover:text-bark transition-colors shrink-0"
              aria-label="Fechar"
            >
              <X size={16} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y px-5 sm:px-6 py-4 space-y-4 w-full min-w-0 max-w-full">
          {transaction?.needs_review && (
            <div className="bg-sand border border-[#D4A359]/60 rounded-xl px-3.5 py-2.5 text-xs text-bark">
              Compra recebida via Apple Pay. Confirme ou ajuste a categoria abaixo para ensinar o app nas próximas vezes.
            </div>
          )}

          {/* Segmented Control */}
          <div className="flex bg-sand rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`flex-1 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all ${
                type === 'income'
                  ? 'bg-moss text-white'
                  : 'text-stone hover:text-bark'
              }`}
            >
              <BranchIcon
                type="income"
                size={15}
                className={type === 'income' ? 'text-white' : 'text-moss'}
              />
              <span>Entrada</span>
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`flex-1 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all ${
                type === 'expense'
                  ? 'bg-clay text-white'
                  : 'text-stone hover:text-bark'
              }`}
            >
              <BranchIcon
                type="expense"
                size={15}
                className={type === 'expense' ? 'text-white' : 'text-clay'}
              />
              <span>Saída</span>
            </button>
          </div>

          {/* Amount */}
          <div>
            <label className="text-[11px] font-medium text-stone mb-1.5 block">
              {isShared && type === 'expense'
                ? 'Valor total da compra no Casal (R$)'
                : frequency === 'installment' && !isEditing && !isProjected
                  ? installmentAmountMode === 'total'
                    ? 'Valor total da compra (R$)'
                    : 'Valor de cada parcela (R$)'
                  : 'Valor (R$)'}
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0,00"
              required
              className="w-full text-center text-3xl font-semibold bg-sand border border-pebble rounded-xl px-4 py-3 text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
            />
            {isShared && type === 'expense' && Number.isFinite(parsedAmount) && parsedAmount > 0 && (
              <p className="text-[11px] text-moss mt-1.5 text-center tabular-nums">
                Divisão 50/50: {formatCurrency(parsedAmount / 2, true)} no seu extrato e{' '}
                {formatCurrency(parsedAmount / 2, true)} no da outra conta (total na aba Casal).
              </p>
            )}
          </div>

          {/* Description */}
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-stone mb-1.5 block">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder="Almoço, Uber, Salário..."
              required
              className="w-full min-w-0 bg-sand border border-pebble rounded-xl px-4 py-3 text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
            />
          </div>

          {/* Category */}
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-stone mb-2 block">
              Categoria
            </label>
            <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1 min-w-0">
              {filteredCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryTouched(true);
                    setCategoryId(cat.id);
                  }}
                  className={`flex items-center gap-2 rounded-xl text-xs py-2 px-2.5 text-left transition-all min-w-0 overflow-hidden ${
                    categoryId === cat.id
                      ? 'bg-bark text-cream'
                      : 'bg-sand text-stone border border-pebble hover:text-bark'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: cat.color }}
                  >
                    <CategoryIcon name={cat.icon} size={11} className="text-white" strokeWidth={2} />
                  </span>
                  <span className="font-medium truncate min-w-0 flex-1">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Wallet */}
          {visibleWallets.length > 0 && (
            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1.5 flex items-center gap-1.5">
                <WalletIcon size={12} strokeWidth={1.8} />
                <span>Conta / Cartão</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {visibleWallets.map((w) => {
                  const selected = walletId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWalletId(selected ? '' : w.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-bark text-cream'
                          : 'bg-sand border border-pebble text-stone hover:text-bark'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: w.color }}
                      />
                      <span>{w.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dates: Launch Date & Due Date separated */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <div className="min-w-0 w-full overflow-hidden">
              <label className="text-[11px] font-medium text-stone mb-1.5 block">
                Data de lançamento
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                required
                className="w-full min-w-0 max-w-full h-[44px] appearance-none bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
              />
            </div>

            <div className="min-w-0 w-full overflow-hidden">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-medium text-stone block truncate">
                  {type === 'income' ? 'Previsão de recebimento' : 'Data de vencimento'}
                </label>
                {dueDate && (
                  <button
                    type="button"
                    onClick={() => handleDueDateChange('')}
                    className="text-[10px] text-stone hover:text-bark underline shrink-0 ml-1"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => handleDueDateChange(e.target.value)}
                className="w-full min-w-0 max-w-full h-[44px] appearance-none bg-sand border border-pebble rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
              />
            </div>
          </div>

          {/* Switches & Status & Frequency */}
          <div className="bg-sand border border-pebble rounded-xl divide-y divide-pebble">
            <div className="px-4 py-3 space-y-2">
              <span className="text-xs font-medium text-bark block">Status</span>
              {type === 'income' ? (
                <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusTouched(true);
                      setPaymentStatus('paid');
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      paymentStatus === 'paid'
                        ? 'bg-moss text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Recebido
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusTouched(true);
                      setPaymentStatus('upcoming');
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      paymentStatus !== 'paid'
                        ? 'bg-bark text-cream'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    A receber
                  </button>
                </div>
              ) : (
                <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusTouched(true);
                      setPaymentStatus('paid');
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      paymentStatus === 'paid'
                        ? 'bg-moss text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Pago
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusTouched(true);
                      setPaymentStatus('upcoming');
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      paymentStatus === 'upcoming'
                        ? 'bg-[#D4A359] text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    A vencer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusTouched(true);
                      setPaymentStatus('overdue');
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      paymentStatus === 'overdue'
                        ? 'bg-clay text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Vencida
                  </button>
                </div>
              )}
            </div>

            {type === 'expense' && (
              <>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-bark block">Gasto fixo</span>
                    <span className="text-[10px] text-stone block">
                      Continua fixo nos próximos períodos
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isFixed}
                    onClick={handleToggleFixed}
                    className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                      isFixed ? 'bg-moss' : 'bg-pebble'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        isFixed ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <Users size={14} className="text-stone shrink-0" strokeWidth={1.8} />
                      <span className="text-xs font-medium text-bark truncate">
                        Dividir 50/50 (Casal)
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isShared}
                      onClick={() => setIsShared((prev) => !prev)}
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                        isShared ? 'bg-moss' : 'bg-pebble'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                          isShared ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {isShared && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-stone">Quem pagou a compra:</span>
                      <div className="flex bg-cream border border-pebble rounded-lg p-0.5 gap-0.5">
                        <button
                          type="button"
                          onClick={() => setSharedPaidBy('matheus')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            sharedPaidBy === 'matheus'
                              ? 'bg-bark text-cream'
                              : 'text-stone hover:text-bark'
                          }`}
                        >
                          Matheus
                        </button>
                        <button
                          type="button"
                          onClick={() => setSharedPaidBy('julia')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            sharedPaidBy === 'julia'
                              ? 'bg-bark text-cream'
                              : 'text-stone hover:text-bark'
                          }`}
                        >
                          Julia
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {!isProjected && !isInstallmentItem && (
              <div className="px-4 py-3 space-y-2.5">
                <span className="text-xs font-medium text-bark block">Frequência</span>
                <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setFrequency('single')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      frequency === 'single'
                        ? 'bg-bark text-cream'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Único
                  </button>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => setFrequency('installment')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        frequency === 'installment'
                          ? 'bg-bark text-cream'
                          : 'text-stone hover:text-bark'
                      }`}
                    >
                      Parcelado
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFrequency('recurring')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      frequency === 'recurring'
                        ? 'bg-moss text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Recorrente
                  </button>
                </div>

                {frequency === 'recurring' && (
                  <select
                    value={recurrenceInterval}
                    onChange={(e) =>
                      setRecurrenceInterval(
                        e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly'
                      )
                    }
                    className="w-full min-w-0 bg-cream border border-pebble rounded-xl px-3.5 py-2 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
                  >
                    <option value="daily">Diário</option>
                    <option value="weekly">Semanal</option>
                    <option value="monthly">Mensal</option>
                    <option value="yearly">Anual</option>
                  </select>
                )}

                {frequency === 'installment' && !isEditing && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs text-stone">Número de parcelas</label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setInstallmentsCount((v) =>
                              String(Math.max(2, (parseInt(v, 10) || 2) - 1))
                            )
                          }
                          className="w-8 h-8 rounded-lg bg-cream border border-pebble text-bark font-semibold text-sm"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={installmentsCount}
                          onChange={(e) => setInstallmentsCount(e.target.value)}
                          className="w-16 text-center bg-cream border border-pebble rounded-lg py-1.5 text-base sm:text-sm font-semibold text-bark tabular-nums focus:outline-none focus:border-bark"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setInstallmentsCount((v) =>
                              String(Math.min(60, (parseInt(v, 10) || 2) + 1))
                            )
                          }
                          className="w-8 h-8 rounded-lg bg-cream border border-pebble text-bark font-semibold text-sm"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
                      <button
                        type="button"
                        onClick={() => setInstallmentAmountMode('total')}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                          installmentAmountMode === 'total'
                            ? 'bg-bark text-cream'
                            : 'text-stone hover:text-bark'
                        }`}
                      >
                        Valor total
                      </button>
                      <button
                        type="button"
                        onClick={() => setInstallmentAmountMode('per_installment')}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                          installmentAmountMode === 'per_installment'
                            ? 'bg-bark text-cream'
                            : 'text-stone hover:text-bark'
                        }`}
                      >
                        Valor da parcela
                      </button>
                    </div>

                    {previewTotal > 0 && (
                      <p className="text-[11px] text-soil bg-cream border border-pebble rounded-xl px-3 py-2 tabular-nums">
                        {parsedInstallments}x mensais de{' '}
                        <span className="font-semibold text-bark">
                          {formatCurrency(previewPerInstallment, true)}
                        </span>{' '}
                        (Total: {formatCurrency(previewTotal, true)})
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <button
              type="button"
              onClick={() => setShowNotes((prev) => !prev)}
              className="flex items-center gap-1.5 text-xs font-medium text-stone hover:text-bark transition-colors"
            >
              {showNotes ? (
                <ChevronUp size={14} strokeWidth={1.8} />
              ) : (
                <ChevronDown size={14} strokeWidth={1.8} />
              )}
              <span>{showNotes ? 'Ocultar observações' : 'Adicionar observação'}</span>
            </button>
            {showNotes && (
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observação opcional..."
                rows={2}
                className="w-full min-w-0 mt-2 bg-sand border border-pebble rounded-xl px-4 py-2.5 text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark resize-none"
              />
            )}
          </div>

          {(isEditing || isProjected) && !confirmingDelete && (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={submitting || deleting}
              className="w-full flex items-center justify-center gap-1.5 bg-sand text-stone rounded-xl py-3 hover:text-clay transition-colors disabled:opacity-50 text-xs font-medium"
            >
              <Trash2 size={14} strokeWidth={1.8} />
              <span>
                {isProjected
                  ? 'Cancelar lançamento recorrente'
                  : 'Excluir transação'}
              </span>
            </button>
          )}

          {(isEditing || isProjected) && confirmingDelete && (
            <div className="bg-clay/10 border border-clay/35 rounded-xl p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-clay shrink-0 mt-0.5" strokeWidth={2} />
                <p className="text-xs text-bark leading-relaxed">
                  {isInstallmentItem
                    ? `Atenção: este é um lançamento parcelado (${transaction?.installment_number ?? 1}/${transaction?.installment_total ?? '?'}). Ao remover, ele será excluído deste e de todos os outros meses também.`
                    : isMultiMonthItem
                      ? 'Atenção: este é um lançamento recorrente. Ao remover, ele será excluído deste mês e de todos os outros meses também.'
                      : transaction?.is_shared
                        ? 'Atenção: este lançamento é compartilhado (Casal). Ao excluir, ele será removido do seu extrato, do outro perfil e da aba Casal.'
                        : 'Tem certeza que deseja excluir esta transação?'}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmedDelete}
                  disabled={deleting}
                  className="flex-1 py-2.5 rounded-xl bg-clay text-white text-xs font-medium transition-opacity disabled:opacity-50"
                >
                  {deleting
                    ? 'Excluindo...'
                    : isMultiMonthItem
                      ? 'Excluir de todos os meses'
                      : 'Confirmar exclusão'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl bg-cream border border-pebble text-stone hover:text-bark text-xs font-medium"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 border-t border-pebble bg-cream px-5 sm:px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-2">
            {submitError && (
              <div className="bg-clay/10 border border-clay/35 rounded-xl px-3 py-2 flex items-center gap-2 text-xs text-clay font-medium">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex gap-2">
              {!isEditing && !isProjected && !onSubmit && (
                <button
                  type="submit"
                  disabled={submitting || deleting}
                  onClick={() => {
                    addAnotherRef.current = true;
                  }}
                  className="px-3.5 bg-sand hover:bg-pebble/60 border border-pebble text-bark rounded-xl py-3.5 font-medium transition-colors disabled:opacity-50 text-xs inline-flex items-center gap-1 shrink-0"
                  title="Salvar e continuar lançando outro"
                >
                  <Plus size={14} strokeWidth={2} />
                  <span>Outro</span>
                </button>
              )}

              <button
                type="submit"
                disabled={submitting || deleting}
                onClick={() => {
                  addAnotherRef.current = false;
                }}
                className="flex-1 bg-bark text-cream rounded-xl py-3.5 font-medium hover:bg-soil transition-colors active:scale-[0.98] disabled:opacity-50 text-sm"
              >
                {submitting
                  ? 'Salvando...'
                  : isEditing
                    ? 'Salvar alterações'
                    : isProjected
                      ? 'Confirmar lançamento'
                      : 'Adicionar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
