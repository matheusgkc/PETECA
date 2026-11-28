'use client';

import { useState, useEffect } from 'react';
import { X, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { Transaction, TransactionFormData, Category } from '@/lib/types';
import BranchIcon from './BranchIcon';
import CategoryIcon from './CategoryIcon';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit?: (data: TransactionFormData) => void | Promise<void>;
  onSaved?: () => void;
  transaction?: Transaction;
  categories?: Category[];
  type?: 'income' | 'expense';
}

export default function TransactionModal({
  isOpen,
  onClose,
  onSubmit,
  onSaved,
  transaction,
  categories: providedCategories,
  type: initialType = 'expense',
}: TransactionModalProps) {
  const [fetchedCategories, setFetchedCategories] = useState<Category[]>([]);
  const categories = providedCategories ?? fetchedCategories;

  const [type, setType] = useState<'income' | 'expense'>(transaction?.type ?? initialType);
  const [amount, setAmount] = useState(transaction?.amount?.toString() ?? '');
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [categoryId, setCategoryId] = useState(transaction?.category_id ?? '');
  const [date, setDate] = useState(
    transaction?.date ?? new Date().toISOString().split('T')[0]
  );
  const [isFixed, setIsFixed] = useState(transaction?.is_fixed ?? false);
  const [isRecurring, setIsRecurring] = useState(transaction?.is_recurring ?? false);
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    transaction?.recurrence_interval ?? 'monthly'
  );
  const [notes, setNotes] = useState(transaction?.notes ?? '');
  const [showNotes, setShowNotes] = useState(Boolean(transaction?.notes));
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
    if (!isOpen || providedCategories) return;
    let active = true;
    fetch('/api/categories')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) {
          setFetchedCategories(data);
        }
      })
      .catch((err) => console.error('Erro ao buscar categorias:', err));
    return () => {
      active = false;
    };
  }, [isOpen, providedCategories]);

  useEffect(() => {
    if (transaction) {
      setType(transaction.type);
      setAmount(transaction.amount.toString());
      setDescription(transaction.description);
      setCategoryId(transaction.category_id);
      setDate(transaction.date);
      setIsFixed(transaction.is_fixed);
      setIsRecurring(transaction.is_recurring);
      setRecurrenceInterval(transaction.recurrence_interval ?? 'monthly');
      setNotes(transaction.notes ?? '');
      setShowNotes(Boolean(transaction.notes));
    } else {
      setType(initialType);
      setAmount('');
      setDescription('');
      setCategoryId('');
      setDate(new Date().toISOString().split('T')[0]);
      setIsFixed(false);
      setIsRecurring(false);
      setRecurrenceInterval('monthly');
      setNotes('');
      setShowNotes(false);
    }
  }, [transaction, initialType, isOpen]);

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (!isOpen || transaction) return;
    if (!categoryId && filteredCategories.length > 0) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [isOpen, transaction, categoryId, filteredCategories]);

  const handleTypeChange = (nextType: 'income' | 'expense') => {
    setType(nextType);
    if (nextType === 'income') {
      setIsFixed(false);
    }
    const matchingCategories = categories.filter((c) => c.type === nextType);
    const matchesCurrent = matchingCategories.some((c) => c.id === categoryId);
    if (!matchesCurrent) {
      setCategoryId(matchingCategories[0]?.id ?? '');
    }
  };

  const isProjected = Boolean(transaction?.id?.startsWith('projected:'));
  const isEditing = Boolean(transaction && !isProjected);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) return;

    const payload: TransactionFormData = {
      type,
      amount: parsedAmount,
      description,
      category_id: categoryId || filteredCategories[0]?.id || '',
      merchant: transaction?.merchant ?? undefined,
      date,
      is_fixed: type === 'expense' ? isFixed : false,
      is_recurring: isProjected ? false : isRecurring,
      recurrence_interval:
        !isProjected && isRecurring ? recurrenceInterval : undefined,
      notes: notes.trim() ? notes.trim() : undefined,
    };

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
          throw new Error('Falha ao salvar transação');
        }
      }
      onSaved?.();
    } catch (err) {
      console.error('Erro ao salvar transação:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!transaction) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/transactions?id=${transaction.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error('Falha ao excluir transação');
      }
      onSaved?.();
    } catch (err) {
      console.error('Erro ao excluir transação:', err);
    } finally {
      setDeleting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center overflow-hidden">
      <div
        className="fixed inset-0 bg-dark-bark/80 backdrop-blur-md touch-none"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg bg-cream border-t border-pebble rounded-t-3xl shadow-2xl max-h-[90dvh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y">
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 bg-pebble rounded-full mx-auto" />
        </div>

        <div className="flex items-center justify-between px-5 sm:px-6 pb-4">
          <h2 className="text-base font-semibold text-bark">
            {isEditing
              ? 'Editar transação'
              : isProjected
                ? 'Confirmar lançamento previsto'
                : 'Nova transação'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-sand border border-pebble text-stone hover:text-bark transition-colors shrink-0"
            aria-label="Fechar"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="px-5 sm:px-6 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-4 w-full min-w-0 max-w-full overflow-x-hidden"
        >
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
              Valor (R$)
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
          </div>

          {/* Description */}
          <div className="min-w-0">
            <label className="text-[11px] font-medium text-stone mb-1.5 block">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
                  onClick={() => setCategoryId(cat.id)}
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

          {/* Date */}
          <div className="min-w-0 w-full overflow-hidden">
            <label className="text-[11px] font-medium text-stone mb-1.5 block">
              Data
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-w-0 max-w-full h-[44px] appearance-none bg-sand border border-pebble rounded-xl px-4 py-2.5 text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
            />
          </div>

          {/* Switches */}
          <div className="bg-sand border border-pebble rounded-xl divide-y divide-pebble">
            {type === 'expense' && (
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-xs font-medium text-bark">Gasto fixo</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isFixed}
                  onClick={() => setIsFixed((prev) => !prev)}
                  className={`w-11 h-6 rounded-full transition-colors relative ${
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
            )}

            <div className="px-4 py-3 space-y-2.5">
              {type === 'income' ? (
                <div className="flex bg-cream border border-pebble rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setIsRecurring(false)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      !isRecurring
                        ? 'bg-bark text-cream'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Lançamento único
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRecurring(true)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      isRecurring
                        ? 'bg-moss text-white'
                        : 'text-stone hover:text-bark'
                    }`}
                  >
                    Lançamento recorrente
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-bark">Lançamento recorrente</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isRecurring}
                    onClick={() => setIsRecurring((prev) => !prev)}
                    className={`w-11 h-6 rounded-full transition-colors relative ${
                      isRecurring ? 'bg-moss' : 'bg-pebble'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        isRecurring ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}

              {isRecurring && (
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
            </div>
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

          <button
            type="submit"
            disabled={submitting || deleting}
            className="w-full bg-bark text-cream rounded-xl py-3.5 font-medium hover:bg-soil transition-colors active:scale-[0.98] disabled:opacity-50 text-sm"
          >
            {submitting
              ? 'Salvando...'
              : isEditing
                ? 'Salvar alterações'
                : isProjected
                  ? 'Confirmar lançamento'
                  : 'Adicionar'}
          </button>

          {isEditing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={submitting || deleting}
              className="w-full flex items-center justify-center gap-1.5 bg-sand text-stone rounded-xl py-3 hover:text-clay transition-colors disabled:opacity-50 text-xs font-medium"
            >
              <Trash2 size={14} strokeWidth={1.8} />
              <span>{deleting ? 'Excluindo...' : 'Excluir transação'}</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
