'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  LogOut,
  User,
  Lock,
  CreditCard,
  Wallet as WalletIcon,
  AlertTriangle,
  Upload,
  Download,
  Repeat,
  Sprout,
} from 'lucide-react';
import { Category, RecurringTemplate, SavingsGoal, Transaction, Wallet, WalletKind } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { downloadTransactionsCsv } from '@/lib/csv';
import ImportCsvModal from '@/components/ImportCsvModal';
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

const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  checking: 'Conta corrente',
  credit_card: 'Cartão de crédito',
  cash: 'Dinheiro',
  savings: 'Reserva / Poupança',
};

export default function SettingsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<{ id: string; displayName: string } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // Password change
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Wallets
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [showWalletForm, setShowWalletForm] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletName, setWalletName] = useState('');
  const [walletKind, setWalletKind] = useState<WalletKind>('checking');
  const [walletColor, setWalletColor] = useState('#5F7A3A');
  const [walletInitial, setWalletInitial] = useState('0');
  const [walletClosingDay, setWalletClosingDay] = useState('10');
  const [walletDueDay, setWalletDueDay] = useState('17');
  const [confirmDeleteWalletId, setConfirmDeleteWalletId] = useState<string | null>(null);
  const [walletErrorMsg, setWalletErrorMsg] = useState<string | null>(null);

  // Categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('utensils');
  const [newCategoryColor, setNewCategoryColor] = useState('#5F7A3A');
  const [newCategoryType, setNewCategoryType] = useState<'income' | 'expense'>('expense');
  const [newCategoryLimit, setNewCategoryLimit] = useState('');
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Recurring templates
  const [templates, setTemplates] = useState<RecurringTemplate[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<RecurringTemplate | null>(null);
  const [tplDescription, setTplDescription] = useState('');
  const [tplAmount, setTplAmount] = useState('');
  const [tplInterval, setTplInterval] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [tplDay, setTplDay] = useState('1');
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);

  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState<string | null>(null);

  const [goalInput, setGoalInput] = useState('15000');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSavedMsg, setGoalSavedMsg] = useState<string | null>(null);

  // Caixinhas (Sementes da árvore)
  const [caixinhas, setCaixinhas] = useState<SavingsGoal[]>([]);
  const [showCaixinhaForm, setShowCaixinhaForm] = useState(false);
  const [editingCaixinha, setEditingCaixinha] = useState<SavingsGoal | null>(null);
  const [caixinhaName, setCaixinhaName] = useState('');
  const [caixinhaTarget, setCaixinhaTarget] = useState('');
  const [caixinhaCurrent, setCaixinhaCurrent] = useState('0');
  const [caixinhaColor, setCaixinhaColor] = useState('#5F7A3A');
  const [savingCaixinha, setSavingCaixinha] = useState(false);
  const [confirmDeleteCaixinhaId, setConfirmDeleteCaixinhaId] = useState<string | null>(null);
  const [caixinhaErrorMsg, setCaixinhaErrorMsg] = useState<string | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [dataTransferMsg, setDataTransferMsg] = useState<string | null>(null);

  const fetchWallets = useCallback(async () => {
    try {
      const res = await fetch('/api/wallets');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setWallets(data);
      }
    } catch {
      // ignore
    }
  }, []);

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

  const fetchCaixinhas = useCallback(async () => {
    try {
      const res = await fetch('/api/goals');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setCaixinhas(
            data.map((g: SavingsGoal) => ({
              ...g,
              target_amount: Number(g.target_amount),
              current_amount: Number(g.current_amount),
            }))
          );
        }
      }
    } catch {
      // ignore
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
    fetchWallets();
    fetchCategories();
    fetchTemplates();
    fetchGoal();
    fetchCaixinhas();
    fetchCurrentUser();
  }, [fetchWallets, fetchCategories, fetchTemplates, fetchGoal, fetchCaixinhas, fetchCurrentUser]);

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

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setPasswordMsg(null);
    try {
      const res = await fetch('/api/settings/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPasswordMsg({ ok: false, text: data?.error || 'Erro ao alterar senha.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMsg({ ok: true, text: 'Senha alterada com sucesso.' });
      setTimeout(() => {
        setShowPasswordForm(false);
        setPasswordMsg(null);
      }, 2000);
    } finally {
      setSavingPassword(false);
    }
  };

  const resetWalletForm = () => {
    setEditingWallet(null);
    setWalletName('');
    setWalletKind('checking');
    setWalletColor('#5F7A3A');
    setWalletInitial('0');
    setWalletClosingDay('10');
    setWalletDueDay('17');
    setShowWalletForm(false);
  };

  const handleSaveWallet = async () => {
    if (!walletName.trim()) return;
    const body = {
      name: walletName.trim(),
      kind: walletKind,
      color: walletColor,
      initial_balance: parseFloat(walletInitial.replace(',', '.')) || 0,
      closing_day: walletKind === 'credit_card' ? parseInt(walletClosingDay, 10) || 10 : null,
      due_day: walletKind === 'credit_card' ? parseInt(walletDueDay, 10) || 17 : null,
    };
    if (editingWallet) {
      await fetch(`/api/wallets/${editingWallet.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } else {
      await fetch('/api/wallets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }
    resetWalletForm();
    fetchWallets();
  };

  const handleEditWallet = (w: Wallet) => {
    setEditingWallet(w);
    setWalletName(w.name);
    setWalletKind(w.kind);
    setWalletColor(w.color);
    setWalletInitial(String(w.initial_balance ?? 0));
    setWalletClosingDay(String(w.closing_day ?? 10));
    setWalletDueDay(String(w.due_day ?? 17));
    setShowWalletForm(true);
    setConfirmDeleteWalletId(null);
  };

  const handleDeleteWallet = async (id: string) => {
    if (confirmDeleteWalletId !== id) {
      setConfirmDeleteWalletId(id);
      return;
    }
    await fetch(`/api/wallets/${id}`, { method: 'DELETE' });
    setConfirmDeleteWalletId(null);
    fetchWallets();
  };

  const handleToggleWallet = async (wallet: Wallet) => {
    setWalletErrorMsg(null);
    const nextActive = wallet.is_active === false;
    setWallets((prev) =>
      prev.map((w) => (w.id === wallet.id ? { ...w, is_active: nextActive } : w))
    );
    const res = await fetch(`/api/wallets/${wallet.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: nextActive }),
    });
    if (!res.ok) {
      setWallets((prev) =>
        prev.map((w) => (w.id === wallet.id ? { ...w, is_active: !nextActive } : w))
      );
      setWalletErrorMsg(
        'Não foi possível salvar. Rode o script supabase/migration_v3.sql no Supabase.'
      );
      return;
    }
    fetchWallets();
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

  const resetCaixinhaForm = () => {
    setEditingCaixinha(null);
    setCaixinhaName('');
    setCaixinhaTarget('');
    setCaixinhaCurrent('0');
    setCaixinhaColor('#5F7A3A');
    setShowCaixinhaForm(false);
    setCaixinhaErrorMsg(null);
  };

  const handleSaveCaixinha = async (e: React.FormEvent) => {
    e.preventDefault();
    setCaixinhaErrorMsg(null);
    const target = parseFloat(caixinhaTarget.replace(',', '.'));
    const current = parseFloat((caixinhaCurrent || '0').replace(',', '.'));
    if (!caixinhaName.trim()) {
      setCaixinhaErrorMsg('Informe o nome da caixinha.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setCaixinhaErrorMsg('Informe uma meta maior que zero.');
      return;
    }

    setSavingCaixinha(true);
    try {
      const body = {
        name: caixinhaName.trim(),
        target_amount: target,
        current_amount: Number.isFinite(current) && current >= 0 ? current : 0,
        color: caixinhaColor,
      };
      const res = editingCaixinha
        ? await fetch(`/api/goals/${editingCaixinha.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
        : await fetch('/api/goals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setCaixinhaErrorMsg(err?.error || 'Erro ao salvar caixinha.');
        return;
      }
      resetCaixinhaForm();
      fetchCaixinhas();
    } finally {
      setSavingCaixinha(false);
    }
  };

  const handleEditCaixinha = (g: SavingsGoal) => {
    setEditingCaixinha(g);
    setCaixinhaName(g.name);
    setCaixinhaTarget(String(g.target_amount));
    setCaixinhaCurrent(String(g.current_amount));
    setCaixinhaColor(g.color || '#5F7A3A');
    setShowCaixinhaForm(true);
    setConfirmDeleteCaixinhaId(null);
    setCaixinhaErrorMsg(null);
  };

  const handleDeleteCaixinha = async (id: string) => {
    if (confirmDeleteCaixinhaId !== id) {
      setConfirmDeleteCaixinhaId(id);
      return;
    }
    await fetch(`/api/goals/${id}`, { method: 'DELETE' });
    setConfirmDeleteCaixinhaId(null);
    fetchCaixinhas();
  };

  const handleSaveCategory = async () => {
    const parsedLimit = parseFloat(newCategoryLimit.replace(',', '.'));
    const body = {
      name: newCategoryName.trim(),
      icon: newCategoryIcon,
      color: newCategoryColor,
      type: newCategoryType,
      monthly_limit:
        newCategoryType === 'expense' && Number.isFinite(parsedLimit) && parsedLimit > 0
          ? parsedLimit
          : null,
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
    setNewCategoryLimit(
      cat.monthly_limit && Number(cat.monthly_limit) > 0
        ? String(cat.monthly_limit)
        : ''
    );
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
    setNewCategoryLimit('');
    setShowCategoryForm(false);
  };

  const handleToggleTemplate = async (template: RecurringTemplate) => {
    const nextActive = !template.is_active;
    setTemplates((prev) =>
      prev.map((t) => (t.id === template.id ? { ...t, is_active: nextActive } : t))
    );
    try {
      const res = await fetch(`/api/recurring/${template.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: nextActive }),
      });
      if (!res.ok) {
        setTemplates((prev) =>
          prev.map((t) =>
            t.id === template.id ? { ...t, is_active: !nextActive } : t
          )
        );
      }
    } catch (err) {
      setTemplates((prev) =>
        prev.map((t) =>
          t.id === template.id ? { ...t, is_active: !nextActive } : t
        )
      );
      console.error('Erro ao atualizar recorrente:', err);
    }
  };

  const handleEditTemplate = (tpl: RecurringTemplate) => {
    setEditingTemplate(tpl);
    setTplDescription(tpl.description);
    setTplAmount(String(tpl.amount));
    setTplInterval(tpl.recurrence_interval);
    setTplDay(String(tpl.recurrence_day ?? 1));
    setConfirmDeleteTplId(null);
  };

  const handleSaveTemplate = async () => {
    if (!editingTemplate || !tplDescription.trim()) return;
    const amt = parseFloat(tplAmount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;

    await fetch(`/api/recurring/${editingTemplate.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: tplDescription.trim(),
        amount: amt,
        recurrence_interval: tplInterval,
        recurrence_day: parseInt(tplDay, 10) || 1,
      }),
    });
    setEditingTemplate(null);
    fetchTemplates();
  };

  const handleDeleteTemplateAll = async (tplId: string) => {
    await fetch(`/api/recurring/${tplId}?scope=all`, { method: 'DELETE' });
    setConfirmDeleteTplId(null);
    fetchTemplates();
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

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setDataTransferMsg(null);
    try {
      const res = await fetch('/api/transactions');
      if (!res.ok) {
        setDataTransferMsg('Erro ao buscar transações para exportar.');
        return;
      }
      const data = await res.json();
      const list: Transaction[] = (
        Array.isArray(data) ? data : data.transactions || []
      ).filter((t: Transaction) => !t.id.startsWith('projected:'));

      if (list.length === 0) {
        setDataTransferMsg('Nenhuma transação encontrada para exportar.');
        return;
      }
      downloadTransactionsCsv(list, 'peteca-extrato-completo');
      setDataTransferMsg(`${list.length} lançamento(s) exportado(s) em CSV.`);
    } catch {
      setDataTransferMsg('Erro ao exportar CSV.');
    } finally {
      setExportingCsv(false);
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
        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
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
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowPasswordForm((v) => !v);
                  setPasswordMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-sand hover:bg-pebble/50 border border-pebble rounded-xl text-xs font-medium text-bark transition-colors"
              >
                <Lock size={13} strokeWidth={1.8} />
                <span>Senha</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-sand hover:bg-clay hover:text-white border border-pebble rounded-xl text-xs font-medium text-bark transition-colors disabled:opacity-50"
              >
                <LogOut size={14} strokeWidth={1.8} />
                <span>{loggingOut ? 'Saindo...' : 'Sair'}</span>
              </button>
            </div>
          </div>

          {showPasswordForm && (
            <form onSubmit={handleSavePassword} className="pt-3 border-t border-pebble space-y-2.5">
              <input
                type="password"
                placeholder="Senha atual"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
              />
              <input
                type="password"
                placeholder="Nova senha (mín. 4 caracteres)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={4}
                required
                className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
              />
              {passwordMsg && (
                <p className={`text-xs font-medium ${passwordMsg.ok ? 'text-moss' : 'text-clay'}`}>
                  {passwordMsg.text}
                </p>
              )}
              <button
                type="submit"
                disabled={savingPassword}
                className="w-full py-2.5 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium disabled:opacity-50"
              >
                {savingPassword ? 'Salvando...' : 'Atualizar senha'}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Minha caixinha (Semente da árvore) */}
      <section id="caixinhas" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-stone text-xs font-medium uppercase tracking-wider">
            Minha caixinha
          </h2>
          {!showCaixinhaForm && (
            <button
              type="button"
              onClick={() => {
                if (caixinhas[0]) {
                  handleEditCaixinha(caixinhas[0]);
                } else {
                  resetCaixinhaForm();
                  setShowCaixinhaForm(true);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium transition-colors"
            >
              {caixinhas[0] ? (
                <>
                  <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Editar</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                  <span>Criar caixinha</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-moss/15 text-moss flex items-center justify-center shrink-0">
              <Sprout size={16} strokeWidth={1.9} />
            </span>
            <p className="text-xs text-stone leading-relaxed">
              Defina sua caixinha com nome e valor de meta. Na tela inicial, a semente cresce conforme você guarda.
            </p>
          </div>

          {showCaixinhaForm && (
            <form onSubmit={handleSaveCaixinha} className="pt-3 border-t border-pebble space-y-3">
              <p className="font-display text-sm font-medium text-bark">
                {editingCaixinha ? 'Editar caixinha' : 'Configurar caixinha'}
              </p>
              <input
                type="text"
                value={caixinhaName}
                onChange={(e) => setCaixinhaName(e.target.value)}
                placeholder="Nome da caixinha (ex.: Carro, Viagem, Reserva)"
                required
                className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-stone mb-1">
                    Meta (R$)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    value={caixinhaTarget}
                    onChange={(e) => setCaixinhaTarget(e.target.value)}
                    placeholder="5000"
                    required
                    className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-stone mb-1">
                    Já guardado (R$)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={caixinhaCurrent}
                    onChange={(e) => setCaixinhaCurrent(e.target.value)}
                    placeholder="0"
                    className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
                  />
                </div>
              </div>
              <div>
                <p className="text-[11px] font-medium text-stone mb-1.5">Cor</p>
                <div className="flex flex-wrap gap-2">
                  {NATURE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCaixinhaColor(hex)}
                      aria-label={`Selecionar cor ${hex}`}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        caixinhaColor === hex
                          ? 'ring-2 ring-bark ring-offset-2 ring-offset-cream scale-105'
                          : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              {caixinhaErrorMsg && (
                <p className="text-xs font-medium text-clay">{caixinhaErrorMsg}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingCaixinha}
                  className="flex-1 py-2.5 bg-moss hover:bg-bark text-white text-xs font-medium rounded-xl transition-colors disabled:opacity-50"
                >
                  {savingCaixinha
                    ? 'Salvando...'
                    : editingCaixinha
                      ? 'Salvar alterações'
                      : 'Criar caixinha'}
                </button>
                <button
                  type="button"
                  onClick={resetCaixinhaForm}
                  className="px-4 py-2.5 bg-sand hover:bg-pebble/50 text-stone text-xs font-medium rounded-xl transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {caixinhas[0] && (() => {
            const g = caixinhas[0];
            const pct =
              g.target_amount > 0
                ? Math.min(100, (g.current_amount / g.target_amount) * 100)
                : 0;
            return (
              <div className="pt-2 border-t border-pebble space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: g.color || '#5F7A3A' }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-bark truncate">{g.name}</p>
                      <p className="text-[11px] text-stone tabular-nums">
                        {formatCurrency(g.current_amount, true)} de {formatCurrency(g.target_amount, true)} ({pct.toFixed(0)}%)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditCaixinha(g)}
                      className="p-2 rounded-xl text-stone hover:text-bark hover:bg-sand transition-colors"
                      aria-label={`Editar ${g.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
                    {confirmDeleteCaixinhaId === g.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteCaixinha(g.id)}
                        className="px-2.5 py-1 rounded-xl bg-clay text-white text-[11px] font-medium"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteCaixinha(g.id)}
                        className="p-2 rounded-xl text-stone hover:text-clay hover:bg-sand transition-colors"
                        aria-label={`Excluir ${g.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-sand overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: g.color || '#5F7A3A' }}
                  />
                </div>
              </div>
            );
          })()}

          {caixinhas.length === 0 && !showCaixinhaForm && (
            <div className="pt-3 border-t border-pebble space-y-2">
              <p className="text-[11px] text-stone">
                Ou defina uma meta geral de saldo caso ainda não use caixinha:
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
                    aria-label="Valor da meta geral"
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
          )}
        </div>
      </section>

      {/* Contas e Cartões */}
      <section id="wallets" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-stone text-xs font-medium uppercase tracking-wider">
            Contas e cartões
          </h2>
          <button
            type="button"
            onClick={() => {
              resetWalletForm();
              setShowWalletForm(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>Nova</span>
          </button>
        </div>

        {walletErrorMsg && (
          <p className="text-xs text-clay bg-clay/10 border border-clay/30 rounded-xl px-3.5 py-2.5">
            {walletErrorMsg}
          </p>
        )}

        {showWalletForm && (
          <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-semibold text-bark">
              {editingWallet ? 'Editar conta' : 'Nova conta / cartão'}
            </h3>
            <input
              type="text"
              placeholder="Nome (ex.: Nubank, Carteira)"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={walletKind}
                onChange={(e) => setWalletKind(e.target.value as WalletKind)}
                className="min-w-0 px-3 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
              >
                <option value="checking">Conta corrente</option>
                <option value="credit_card">Cartão de crédito</option>
                <option value="cash">Dinheiro</option>
                <option value="savings">Reserva</option>
              </select>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="Saldo inicial"
                value={walletInitial}
                onChange={(e) => setWalletInitial(e.target.value)}
                className="min-w-0 px-3 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark focus:outline-none focus:border-bark tabular-nums"
              />
            </div>

            {walletKind === 'credit_card' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-stone block mb-1">Dia fechamento</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={walletClosingDay}
                    onChange={(e) => setWalletClosingDay(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-stone block mb-1">Dia vencimento</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={walletDueDay}
                    onChange={(e) => setWalletDueDay(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-wrap">
              {NATURE_SWATCHES.map((swatch) => (
                <button
                  key={`w-${swatch}`}
                  type="button"
                  onClick={() => setWalletColor(swatch)}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    walletColor.toLowerCase() === swatch.toLowerCase()
                      ? 'ring-2 ring-bark ring-offset-2 ring-offset-cream scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Cor ${swatch}`}
                />
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveWallet}
                disabled={!walletName.trim()}
                className="flex-1 py-2.5 bg-moss hover:bg-bark text-white font-medium rounded-xl text-xs transition-colors disabled:opacity-50"
              >
                {editingWallet ? 'Salvar' : 'Adicionar'}
              </button>
              <button
                type="button"
                onClick={resetWalletForm}
                className="px-4 py-2.5 bg-sand hover:bg-pebble/50 text-stone hover:text-bark rounded-xl text-xs font-medium transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
          {wallets.map((w) => {
            const active = w.is_active !== false;
            return (
              <div
                key={w.id}
                className={`flex items-center justify-between px-4 py-3 transition-opacity ${
                  active ? '' : 'opacity-60'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white"
                    style={{ backgroundColor: w.color }}
                  >
                    {w.kind === 'credit_card' ? (
                      <CreditCard size={15} strokeWidth={1.9} />
                    ) : (
                      <WalletIcon size={15} strokeWidth={1.9} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-bark truncate">{w.name}</p>
                      {!active && (
                        <span className="px-2 py-0.5 rounded-md bg-sand border border-pebble text-[10px] font-medium text-stone">
                          Desabilitada
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone">
                      {WALLET_KIND_LABELS[w.kind]}
                      {w.kind === 'credit_card' && w.due_day ? ` • Vence dia ${w.due_day}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmDeleteWalletId === w.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteWallet(w.id)}
                        className="px-2.5 py-1 rounded-lg bg-clay text-white text-[11px] font-medium"
                      >
                        Excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteWalletId(null)}
                        className="px-2 py-1 rounded-lg bg-sand text-stone text-[11px] font-medium"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleEditWallet(w)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-bark transition-colors"
                        aria-label={`Editar ${w.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWallet(w.id)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-clay transition-colors"
                        aria-label={`Excluir ${w.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleWallet(w)}
                        role="switch"
                        aria-checked={active}
                        aria-label={`${active ? 'Desabilitar' : 'Habilitar'} ${w.name}`}
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                          active ? 'bg-moss' : 'bg-pebble'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                            active ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Categorias */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-stone text-xs font-medium uppercase tracking-wider">
            Categorias e limites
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
            {newCategoryType === 'expense' && (
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="Limite mensal opcional (R$)"
                value={newCategoryLimit}
                onChange={(e) => setNewCategoryLimit(e.target.value)}
                className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark tabular-nums"
              />
            )}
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
                  className="flex-1 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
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
                  <p className="text-[11px] text-stone tabular-nums">
                    {cat.type === 'income' ? 'Receita' : 'Despesa'}
                    {cat.monthly_limit && Number(cat.monthly_limit) > 0
                      ? ` • Limite ${formatCurrency(Number(cat.monthly_limit), true)}/mês`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {confirmDeleteId === cat.id ? (
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-[10px] text-clay text-right leading-tight">
                      Lançamentos ficam como &ldquo;Sem categoria&rdquo;
                    </span>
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

        {editingTemplate && (
          <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-semibold text-bark">Editar recorrência</h3>
            <input
              type="text"
              value={tplDescription}
              onChange={(e) => setTplDescription(e.target.value)}
              placeholder="Descrição"
              className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark focus:outline-none focus:border-bark"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={tplAmount}
                onChange={(e) => setTplAmount(e.target.value)}
                placeholder="Valor"
                className="min-w-0 px-3 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark tabular-nums"
              />
              <select
                value={tplInterval}
                onChange={(e) =>
                  setTplInterval(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')
                }
                className="min-w-0 px-2.5 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-xs text-bark"
              >
                <option value="daily">Diário</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </select>
              <input
                type="number"
                min={1}
                max={31}
                value={tplDay}
                onChange={(e) => setTplDay(e.target.value)}
                placeholder="Dia"
                className="min-w-0 px-3 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveTemplate}
                className="flex-1 py-2.5 bg-moss hover:bg-bark text-white font-medium rounded-xl text-xs"
              >
                Salvar recorrência
              </button>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="px-4 py-2.5 bg-sand text-stone hover:text-bark rounded-xl text-xs font-medium"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {templates.length === 0 ? (
          <div className="bg-cream border border-pebble rounded-2xl p-5 text-center">
            <p className="text-xs text-stone">Nenhum lançamento recorrente</p>
          </div>
        ) : (
          <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
            {templates.map((tpl) => {
              const paused = !tpl.is_active;
              return (
                <div
                  key={tpl.id}
                  className={`px-4 py-3 space-y-2.5 transition-colors ${
                    paused ? 'bg-sand/55 opacity-65' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                          paused
                            ? 'bg-sand text-stone border border-pebble'
                            : 'text-white'
                        }`}
                        style={
                          paused
                            ? undefined
                            : { backgroundColor: tpl.category?.color || '#5F7A3A' }
                        }
                      >
                        {tpl.category?.icon ? (
                          <CategoryIcon name={tpl.category.icon} size={15} strokeWidth={1.9} />
                        ) : (
                          <Repeat size={15} strokeWidth={1.9} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            paused ? 'text-stone line-through' : 'text-bark'
                          }`}
                        >
                          {tpl.description}
                        </p>
                        <p
                          className={`text-[11px] text-stone tabular-nums ${
                            paused ? 'line-through' : ''
                          }`}
                        >
                          {formatCurrency(tpl.amount, true)} ({intervalLabels[tpl.recurrence_interval]})
                        </p>
                        {paused && (
                          <p className="text-[11px] text-stone italic">
                            Não entra nas contas enquanto estiver desabilitada
                          </p>
                        )}
                      </div>
                    </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditTemplate(tpl)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-bark"
                      aria-label={`Editar ${tpl.description}`}
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteTplId(confirmDeleteTplId === tpl.id ? null : tpl.id)
                      }
                      className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-sand text-stone hover:text-clay"
                      aria-label={`Excluir ${tpl.description}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.8} />
                    </button>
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
                </div>

                {confirmDeleteTplId === tpl.id && (
                  <div className="bg-clay/10 border border-clay/35 rounded-xl p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={14} className="text-clay shrink-0 mt-0.5" />
                      <p className="text-xs text-bark leading-relaxed">
                        Atenção: ao remover esta recorrência, ela será excluída deste e de todos os outros meses também.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplateAll(tpl.id)}
                        className="flex-1 py-2 rounded-lg bg-clay text-white text-xs font-medium"
                      >
                        Excluir de todos os meses
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTplId(null)}
                        className="px-3 py-2 rounded-lg bg-cream border border-pebble text-stone text-xs font-medium"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
                </div>
              );
            })}
          </div>
        )}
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

      {/* Importação e Exportação de Dados (CSV) */}
      <section className="space-y-3">
        <h2 className="text-stone text-xs font-medium uppercase tracking-wider px-1">
          Dados e backup
        </h2>
        <div className="bg-cream border border-pebble rounded-2xl p-4 space-y-3">
          <p className="text-xs text-stone leading-relaxed">
            Importe extratos em CSV ou baixe uma cópia completa dos seus lançamentos.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDataTransferMsg(null);
                setIsImportOpen(true);
              }}
              className="flex items-center justify-center gap-2 py-2.5 px-3 bg-sand hover:bg-pebble/50 border border-pebble rounded-xl text-xs font-medium text-bark transition-colors"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Importar CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="flex items-center justify-center gap-2 py-2.5 px-3 bg-bark hover:bg-soil text-cream rounded-xl text-xs font-medium transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>{exportingCsv ? 'Exportando...' : 'Exportar CSV'}</span>
            </button>
          </div>
          {dataTransferMsg && (
            <p className="text-xs text-center text-moss font-medium">{dataTransferMsg}</p>
          )}
        </div>
      </section>

      <ImportCsvModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImported={() => setDataTransferMsg('Transações importadas com sucesso.')}
        categories={categories}
        wallets={wallets}
      />

      <div className="h-8" />
    </div>
  );
}
