'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  User,
} from 'lucide-react';
import { Category, RecurringTemplate } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import CategoryIcon, {
  CATEGORY_ICON_OPTIONS,
  resolveCategoryIconKey,
} from '@/components/CategoryIcon';

const NATURE_SWATCHES = [
  '#C47A35',
  '#5F7A3A',
  '#7B4A2D',
  '#A06030',
  '#4F6D7A',
  '#D4A359',
  '#B85D43',
  '#3A5A40',
  '#8C6D46',
  '#6B705C',
];

export default function SettingsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<{ id: string; displayName: string } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('utensils');
  const [newCategoryColor, setNewCategoryColor] = useState('#5F7A3A');
  const [newCategoryType, setNewCategoryType] = useState<'income' | 'expense'>('expense');
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [templates, setTemplates] = useState<RecurringTemplate[]>([]);

  const [apiKey, setApiKey] = useState('');
  const [applePayConfigured, setApplePayConfigured] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'key' | null>(null);

  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState<string | null>(null);

  const [goalInput, setGoalInput] = useState('15000');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSavedMsg, setGoalSavedMsg] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories');
      if (res.ok) {
        const data = await res.json();
        setCategories(data);
      }
    } catch (err) {
      console.error('Erro ao buscar categorias:', err);
    }
  }, []);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch('/api/recurring');
      if (res.ok) {
        const data = await res.json();
        setTemplates(data);
      }
    } catch (err) {
      console.error('Erro ao buscar recorrentes:', err);
    }
  }, []);

  const fetchApiKey = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/api-key');
      if (res.ok) {
        const data = await res.json();
        setApiKey(data.apiKey || '');
        setApplePayConfigured(Boolean(data.apiKey));
      }
    } catch {
      setApplePayConfigured(false);
    }
  }, []);

  const fetchGoal = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/goal');
      if (res.ok) {
        const data = await res.json();
        if (data?.goal) setGoalInput(String(data.goal));
      }
    } catch {
      // keep default
    }
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        if (data?.user) setCurrentUser(data.user);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchCategories();
    fetchTemplates();
    fetchApiKey();
    fetchGoal();
    fetchCurrentUser();
  }, [fetchCategories, fetchTemplates, fetchApiKey, fetchGoal, fetchCurrentUser]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.replace('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleSaveGoal = async () => {
    const parsed = parseFloat(goalInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) {
      setGoalSavedMsg('Informe um valor maior que zero.');
      return;
    }
    setSavingGoal(true);
    setGoalSavedMsg(null);
    try {
      const res = await fetch('/api/settings/goal', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: parsed }),
      });
      if (!res.ok) {
        setGoalSavedMsg('Erro ao salvar meta.');
        return;
      }
      setGoalInput(String(parsed));
      setGoalSavedMsg('Meta salva com sucesso.');
      setTimeout(() => setGoalSavedMsg(null), 3000);
    } catch {
      setGoalSavedMsg('Erro ao salvar meta.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSaveCategory = async () => {
    const body = {
      name: newCategoryName.trim(),
      icon: newCategoryIcon,
      color: newCategoryColor,
      type: newCategoryType,
    };

    try {
      if (editingCategory) {
        await fetch(`/api/categories/${editingCategory.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } else {
        await fetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      }
      resetCategoryForm();
      fetchCategories();
    } catch (err) {
      console.error('Erro ao salvar categoria:', err);
    }
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setNewCategoryName(cat.name);
    setNewCategoryIcon(resolveCategoryIconKey(cat.icon));
    setNewCategoryColor(cat.color);
    setNewCategoryType(cat.type);
    setShowCategoryForm(true);
    setConfirmDeleteId(null);
  };

  const handleDeleteCategory = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    try {
      await fetch(`/api/categories/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      fetchCategories();
    } catch (err) {
      console.error('Erro ao excluir categoria:', err);
    }
  };

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setNewCategoryName('');
    setNewCategoryIcon('utensils');
    setNewCategoryColor('#5F7A3A');
    setNewCategoryType('expense');
    setShowCategoryForm(false);
  };

  const handleToggleTemplate = async (template: RecurringTemplate) => {
    try {
      await fetch(`/api/recurring/${template.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !template.is_active }),
      });
      fetchTemplates();
    } catch (err) {
      console.error('Erro ao atualizar recorrente:', err);
    }
  };

  const handleCopy = async (text: string, field: 'url' | 'key') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleProcessRecurring = async () => {
    setProcessing(true);
    setProcessResult(null);
    try {
      const res = await fetch('/api/recurring/process', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setProcessResult(
          `${data.processed || 0} lançamento(s) processado(s) com sucesso.`
        );
      } else {
        setProcessResult('Erro ao processar recorrentes');
      }
    } catch {
      setProcessResult('Erro ao processar recorrentes');
    } finally {
      setProcessing(false);
    }
  };

  const intervalLabels: Record<string, string> = {
    daily: 'Diário',
    weekly: 'Semanal',
    monthly: 'Mensal',
    yearly: 'Anual',
  };

  return (
    <div className="space-y-6 py-5 min-w-0 overflow-x-hidden">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="w-9 h-9 flex items-center justify-center rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors active:scale-95"
          aria-label="Voltar ao início"
        >
          <ArrowLeft className="w-[17px] h-[17px]" strokeWidth={1.8} />
        </Link>
        <h1 className="font-display text-bark text-2xl font-medium tracking-tight">Configurações</h1>
      </div>

      {/* Conta */}
      <section className="space-y-3">
        <h2 className="text-stone text-xs font-medium uppercase tracking-wider px-1">
          Conta
        </h2>
        <div className="bg-cream border border-pebble rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-moss/15 text-moss flex items-center justify-center shrink-0">
              <User size={18} strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-bark truncate">
                {currentUser?.displayName || 'Carregando...'}
              </p>
              <p className="text-[11px] text-stone">Dados isolados nesta conta</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-sand hover:bg-clay hover:text-white border border-pebble rounded-xl text-xs font-medium text-bark transition-colors disabled:opacity-50 shrink-0"
          >
            <LogOut size={14} strokeWidth={1.8} />
            <span>{loggingOut ? 'Saindo...' : 'Sair'}</span>
          </button>
        </div>
      </section>

      {/* Meta da árvore */}
      <section className="space-y-3">
        <h2 className="text-stone text-xs font-medium uppercase tracking-wider px-1">
          Meta da árvore
        </h2>
        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
          <p className="text-xs text-stone leading-relaxed">
            Defina o valor de saldo conquistado para completar o crescimento da árvore na tela inicial.
          </p>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center bg-sand border border-pebble rounded-xl px-3.5 py-2.5 focus-within:border-bark">
              <span className="text-xs font-medium text-stone mr-2">R$</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="1"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="15000"
                className="w-full min-w-0 bg-transparent text-base sm:text-sm text-bark font-medium focus:outline-none tabular-nums"
                aria-label="Valor da meta"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveGoal}
              disabled={savingGoal}
              className="px-5 py-2.5 bg-moss hover:bg-bark text-white text-xs font-medium rounded-xl transition-colors disabled:opacity-50 shrink-0"
            >
              {savingGoal ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
          {goalSavedMsg && (
            <p className="text-xs text-moss font-medium">{goalSavedMsg}</p>
          )}
        </div>
      </section>

      {/* Categorias */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-stone text-xs font-medium uppercase tracking-wider">
            Categorias
          </h2>
          <button
            type="button"
            onClick={() => {
              resetCategoryForm();
              setShowCategoryForm(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>Nova</span>
          </button>
        </div>

        {showCategoryForm && (
          <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-semibold text-bark">
              {editingCategory ? 'Editar categoria' : 'Nova categoria'}
            </h3>
            <input
              type="text"
              placeholder="Nome da categoria"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {NATURE_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setNewCategoryColor(swatch)}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      newCategoryColor.toLowerCase() === swatch.toLowerCase()
                        ? 'ring-2 ring-bark ring-offset-2 ring-offset-cream scale-110'
                        : ''
                    }`}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Cor ${swatch}`}
                  />
                ))}
              </div>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value)}
                  className="w-10 h-10 rounded-xl cursor-pointer bg-sand border border-pebble p-1"
                  aria-label="Cor personalizada"
                />
                <select
                  value={newCategoryType}
                  onChange={(e) => setNewCategoryType(e.target.value as 'income' | 'expense')}
                  className="flex-1 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-sm text-bark focus:outline-none focus:border-bark"
                >
                  <option value="expense">Despesa</option>
                  <option value="income">Receita</option>
                </select>
              </div>
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-medium text-stone block">Ícone</span>
                <div className="grid grid-cols-7 gap-1.5">
                  {CATEGORY_ICON_OPTIONS.map((opt) => {
                    const selected = newCategoryIcon === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setNewCategoryIcon(opt.key)}
                        title={opt.label}
                        aria-label={opt.label}
                        className={`h-9 rounded-xl flex items-center justify-center transition-colors ${
                          selected
                            ? 'bg-bark text-cream'
                            : 'bg-sand border border-pebble text-stone hover:text-bark'
                        }`}
                      >
                        <CategoryIcon name={opt.key} size={16} strokeWidth={1.8} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveCategory}
                disabled={!newCategoryName.trim()}
                className="flex-1 py-2.5 bg-moss hover:bg-bark text-white font-medium rounded-xl text-xs transition-colors disabled:opacity-50"
              >
                {editingCategory ? 'Salvar' : 'Adicionar'}
              </button>
              <button
                type="button"
                onClick={resetCategoryForm}
                className="px-4 py-2.5 bg-sand hover:bg-pebble/50 text-stone hover:text-bark rounded-xl text-xs font-medium transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white"
                  style={{ backgroundColor: cat.color }}
                >
                  <CategoryIcon name={cat.icon} size={15} strokeWidth={1.9} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-bark truncate">{cat.name}</p>
                  <p className="text-[11px] text-stone">
                    {cat.type === 'income' ? 'Receita' : 'Despesa'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {confirmDeleteId === cat.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="px-2.5 py-1 rounded-lg bg-clay text-white text-[11px] font-medium transition-colors"
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded-lg bg-sand text-stone text-[11px] font-medium transition-colors"
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEditCategory(cat)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-bark transition-colors"
                      aria-label={`Editar ${cat.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-clay transition-colors"
                      aria-label={`Excluir ${cat.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Lançamentos Recorrentes */}
      <section className="space-y-3">
        <h2 className="text-stone text-xs font-medium uppercase tracking-wider px-1">
          Lançamentos recorrentes
        </h2>
        {templates.length === 0 ? (
          <div className="bg-cream border border-pebble rounded-2xl p-5 text-center">
            <p className="text-xs text-stone">Nenhum lançamento recorrente</p>
          </div>
        ) : (
          <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: tpl.category?.color || '#9C8B7A' }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-bark truncate">{tpl.description}</p>
                    <p className="text-[11px] text-stone tabular-nums">
                      {formatCurrency(tpl.amount, true)} • {intervalLabels[tpl.recurrence_interval]}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleTemplate(tpl)}
                  role="switch"
                  aria-checked={tpl.is_active}
                  className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                    tpl.is_active ? 'bg-moss' : 'bg-pebble'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      tpl.is_active ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Integração Apple Pay */}
      <section className="space-y-3 min-w-0">
        <h2 className="text-stone text-xs font-medium uppercase tracking-wider px-1">
          Integração Apple Pay
        </h2>
        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-4 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-stone font-medium">Status</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                applePayConfigured ? 'text-moss' : 'text-stone'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  applePayConfigured ? 'bg-moss' : 'bg-pebble'
                }`}
              />
              {applePayConfigured ? 'Ativo' : 'Pendente de chave'}
            </span>
          </div>

          <div className="min-w-0">
            <label className="text-[11px] font-medium text-stone mb-1.5 block">
              URL da API
            </label>
            <div className="flex items-center gap-2 min-w-0 w-full">
              <code className="min-w-0 w-0 flex-1 text-xs bg-sand border border-pebble rounded-xl p-2.5 text-bark break-all [overflow-wrap:anywhere] font-mono">
                {typeof window !== 'undefined'
                  ? `${window.location.origin}/api/apple-pay`
                  : '/api/apple-pay'}
              </code>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/api/apple-pay`
                      : '/api/apple-pay',
                    'url'
                  )
                }
                className="w-9 h-9 flex items-center justify-center bg-bark hover:bg-soil rounded-xl text-cream transition-colors shrink-0"
                aria-label="Copiar URL"
              >
                {copiedField === 'url' ? (
                  <Check className="w-4 h-4 text-cream" strokeWidth={2} />
                ) : (
                  <Copy className="w-4 h-4" strokeWidth={1.8} />
                )}
              </button>
            </div>
          </div>

          {apiKey && (
            <div className="min-w-0">
              <label className="text-[11px] font-medium text-stone mb-1.5 block">
                Chave API
              </label>
              <div className="flex items-center gap-2 min-w-0 w-full">
                <code className="min-w-0 w-0 flex-1 text-xs bg-sand border border-pebble rounded-xl p-2.5 text-bark break-all [overflow-wrap:anywhere] font-mono">
                  {apiKey}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(apiKey, 'key')}
                  className="w-9 h-9 flex items-center justify-center bg-bark hover:bg-soil rounded-xl text-cream transition-colors shrink-0"
                  aria-label="Copiar chave"
                >
                  {copiedField === 'key' ? (
                    <Check className="w-4 h-4 text-cream" strokeWidth={2} />
                  ) : (
                    <Copy className="w-4 h-4" strokeWidth={1.8} />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="bg-sand border border-pebble rounded-xl p-3.5 space-y-2">
            <span className="text-xs font-semibold text-bark block">
              Como configurar no iPhone
            </span>
            <ol className="text-xs text-soil space-y-1.5 list-decimal list-inside">
              <li>Abra o app Atalhos no iPhone</li>
              <li>Crie uma nova Automação Pessoal em Carteira e Apple Pay</li>
              <li>Adicione a ação Obter conteúdo de URL</li>
              <li>Configure o método POST com a URL acima</li>
              <li>Envie o JSON com amount, merchant, api_key e user (&quot;{currentUser?.id || 'matheus'}&quot;)</li>
              <li>Marque Executar imediatamente sem confirmação</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Processar Recorrentes */}
      <section className="space-y-2.5">
        <button
          type="button"
          onClick={handleProcessRecurring}
          disabled={processing}
          className="w-full flex items-center justify-center gap-2 h-11 bg-soil hover:bg-bark rounded-xl text-xs font-medium text-cream transition-all active:scale-[0.98] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${processing ? 'animate-spin' : ''}`} strokeWidth={2} />
          <span>{processing ? 'Processando...' : 'Processar lançamentos recorrentes'}</span>
        </button>
        {processResult && (
          <p className="text-xs text-center text-moss font-medium">
            {processResult}
          </p>
        )}
      </section>

      <div className="h-8" />
    </div>
  );
}
