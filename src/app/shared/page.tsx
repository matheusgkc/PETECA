'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { format, subMonths, addMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ChevronLeft,
  ChevronRight,
  Users,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  CalendarClock,
  Plus,
  ShoppingBag,
  Bookmark,
  Link2,
  ExternalLink,
  TrendingDown,
  Package,
  Pencil,
  Trash2,
  Check,
  Search,
  X,
  ImagePlus,
  Settings,
  Sofa,
  Tv,
  Utensils,
  Wind,
  BedDouble,
  Shirt,
  Smartphone,
  Wrench,
  Luggage,
  Gift,
  Bike,
} from 'lucide-react';
import EyeToggle from '@/components/EyeToggle';
import LoadingSkeleton from '@/components/LoadingSkeleton';
import TransactionList from '@/components/TransactionList';
import TransactionModal from '@/components/TransactionModal';
import EmptyState from '@/components/EmptyState';
import { usePrivacy } from '@/contexts/PrivacyContext';
import { useToast } from '@/contexts/ToastContext';
import { formatCurrency, getPaymentStatus, getTodayLocalDate, sanitizeExternalUrl } from '@/lib/utils';
import { getCached, setCached } from '@/lib/client-cache';
import type {
  PaymentStatus,
  SharedSettlement,
  Transaction,
  WishlistItem,
  WishlistPriority,
} from '@/lib/types';

interface StatusBucket {
  count: number;
  total: number;
}

interface SharedResponse {
  month: string;
  totalShared: number;
  matheusPaid: number;
  juliaPaid: number;
  matheusShare?: number;
  juliaShare?: number;
  fromUser: 'matheus' | 'julia' | null;
  toUser: 'matheus' | 'julia' | null;
  transferAmount: number;
  settlement: SharedSettlement | null;
  statusSummary?: {
    paid: StatusBucket;
    overdue: StatusBucket;
    upcoming: StatusBucket;
  };
  transactions: Transaction[];
}

type CasalTab = 'bought' | 'wishlist';

const PRIORITY_LABELS: Record<WishlistPriority, { label: string; cls: string }> = {
  alta: { label: 'Alta', cls: 'bg-clay/12 text-clay border-clay/25' },
  media: { label: 'Média', cls: 'bg-[#D4A359]/15 text-[#8B5E18] border-[#D4A359]/30' },
  baixa: { label: 'Baixa', cls: 'bg-sand text-stone border-pebble' },
};

const PRODUCT_ICON_OPTIONS = [
  { key: 'sofa', label: 'Casa', color: '#7B4A2D', Icon: Sofa },
  { key: 'tv', label: 'TV', color: '#4F6D7A', Icon: Tv },
  { key: 'utensils', label: 'Cozinha', color: '#C47A35', Icon: Utensils },
  { key: 'wind', label: 'Limpeza', color: '#5F7A3A', Icon: Wind },
  { key: 'bed', label: 'Quarto', color: '#8C6D46', Icon: BedDouble },
  { key: 'shirt', label: 'Roupas', color: '#B85D43', Icon: Shirt },
  { key: 'smartphone', label: 'Tech', color: '#6B705C', Icon: Smartphone },
  { key: 'wrench', label: 'Obra', color: '#A06030', Icon: Wrench },
  { key: 'luggage', label: 'Viagem', color: '#3A5A40', Icon: Luggage },
  { key: 'gift', label: 'Presente', color: '#D4A359', Icon: Gift },
  { key: 'bike', label: 'Esporte', color: '#5F7A3A', Icon: Bike },
  { key: 'package', label: 'Produto', color: '#9C8B7A', Icon: Package },
] as const;

function parsePresetProductIcon(value?: string | null) {
  if (!value || !value.startsWith('icon:')) return null;
  const [, key, customColor] = value.split(':');
  const found = PRODUCT_ICON_OPTIONS.find((o) => o.key === key);
  if (!found) return null;
  return { ...found, color: customColor || found.color };
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida'));
      img.onload = () => {
        const maxSide = 360;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function SharedPage() {
  const [activeTab, setActiveTab] = useState<CasalTab>('bought');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [data, setData] = useState<SharedResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [payerFilter, setPayerFilter] = useState<'all' | 'matheus' | 'julia'>('all');
  const [loading, setLoading] = useState(true);
  const [savingSettlement, setSavingSettlement] = useState(false);

  // Direct purchase modal
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [buyingWishItem, setBuyingWishItem] = useState<WishlistItem | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | undefined>(undefined);
  const [currentUserId, setCurrentUserId] = useState<'matheus' | 'julia'>('matheus');

  // Wishlist ("Queremos comprar")
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(true);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [showWishForm, setShowWishForm] = useState(false);
  const [editingWish, setEditingWish] = useState<WishlistItem | null>(null);

  const [wishUrl, setWishUrl] = useState('');
  const [wishTitle, setWishTitle] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishImageUrl, setWishImageUrl] = useState('');
  const [wishStoreName, setWishStoreName] = useState('');
  const [wishPriority, setWishPriority] = useState<WishlistPriority>('media');
  const [wishNotes, setWishNotes] = useState('');

  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [savingWish, setSavingWish] = useState(false);
  const [confirmDeleteWishId, setConfirmDeleteWishId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const { valuesHidden } = usePrivacy();
  const { showToast } = useToast();

  const monthStr = format(currentMonth, 'yyyy-MM');
  const isCurrentMonth = monthStr === format(new Date(), 'yyyy-MM');
  const todayStr = getTodayLocalDate();

  const fetchShared = useCallback(async () => {
    const cacheKey = `shared:${monthStr}`;
    const cached = getCached<SharedResponse>(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/shared?month=${monthStr}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setCached(cacheKey, json);
      }
    } catch (err) {
      console.error('Erro ao buscar despesas compartilhadas:', err);
    } finally {
      setLoading(false);
    }
  }, [monthStr]);

  const fetchWishlist = useCallback(async () => {
    const cached = getCached<{ items: WishlistItem[]; migrationRequired: boolean }>(
      'wishlist:all'
    );
    if (cached) {
      setWishlist(cached.items);
      setMigrationRequired(cached.migrationRequired);
      setWishlistLoading(false);
    } else {
      setWishlistLoading(true);
    }
    try {
      const res = await fetch('/api/wishlist');
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json.items) ? json.items : [];
        const migReq = Boolean(json.migrationRequired);
        setWishlist(items);
        setMigrationRequired(migReq);
        setCached('wishlist:all', { items, migrationRequired: migReq });
      }
    } catch (err) {
      console.error('Erro ao buscar lista de desejos:', err);
    } finally {
      setWishlistLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShared();
  }, [fetchShared]);

  useEffect(() => {
    fetchWishlist();
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user?.id === 'matheus' || d?.user?.id === 'julia') {
          setCurrentUserId(d.user.id);
        }
      })
      .catch(() => {});
  }, [fetchWishlist]);

  const handleSettle = async () => {
    if (!data?.fromUser || !data?.toUser || data.transferAmount <= 0) return;
    setSavingSettlement(true);
    try {
      const res = await fetch('/api/shared', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: monthStr,
          from_user: data.fromUser,
          to_user: data.toUser,
          amount: data.transferAmount,
        }),
      });
      if (res.ok) {
        await fetchShared();
        showToast({ message: 'Acerto do mês registrado!', tone: 'success' });
      }
    } finally {
      setSavingSettlement(false);
    }
  };

  const handleUndoSettle = async () => {
    setSavingSettlement(true);
    try {
      const res = await fetch(`/api/shared?month=${monthStr}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchShared();
        showToast({ message: 'Acerto desfeito.', tone: 'default' });
      }
    } finally {
      setSavingSettlement(false);
    }
  };

  const handleChangeStatus = async (tx: Transaction, nextStatus: PaymentStatus) => {
    const prevStatus = getPaymentStatus(tx, todayStr);
    const res = await fetch('/api/shared', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: tx.id,
        shared_group_id: tx.shared_group_id || null,
        is_paid: nextStatus === 'paid',
        payment_status: nextStatus,
      }),
    });
    if (!res.ok) {
      showToast({ message: 'Erro ao atualizar status.', tone: 'error' });
      return;
    }
    fetchShared();
    showToast({
      message: nextStatus === 'paid' ? 'Marcado como pago' : 'Status atualizado',
      tone: 'success',
      actionLabel: prevStatus !== nextStatus ? 'Desfazer' : undefined,
      onAction:
        prevStatus !== nextStatus
          ? async () => {
              await fetch('/api/shared', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: tx.id,
                  shared_group_id: tx.shared_group_id || null,
                  is_paid: prevStatus === 'paid',
                  payment_status: prevStatus,
                }),
              });
              fetchShared();
            }
          : undefined,
    });
  };

  const resetWishForm = () => {
    setEditingWish(null);
    setWishUrl('');
    setWishTitle('');
    setWishPrice('');
    setWishImageUrl('');
    setWishStoreName('');
    setWishPriority('media');
    setWishNotes('');
    setPreviewNotice(null);
    setShowWishForm(false);
  };

  const handleFetchFromLink = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? wishUrl).trim();
    if (!targetUrl) return;
    setFetchingPreview(true);
    setPreviewNotice(null);
    try {
      const res = await fetch('/api/wishlist/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (!res.ok) {
        setPreviewNotice('Não foi possível ler esse link. Preencha os campos manualmente.');
        return;
      }
      const scraped = await res.json();
      if (scraped.store_name) setWishStoreName(scraped.store_name);
      if (scraped.image_url) setWishImageUrl(scraped.image_url);
      if (scraped.title && !wishTitle.trim()) setWishTitle(scraped.title);
      if (scraped.price !== null && scraped.price !== undefined) {
        setWishPrice(String(scraped.price));
      }
      if (scraped.blocked) {
        setPreviewNotice(
          'A loja limitou a leitura automática. Se faltar foto ou valor, você pode preencher manualmente.'
        );
      } else if (!scraped.title && scraped.price === null) {
        setPreviewNotice(
          'Link reconhecido, mas não encontramos o preço automático nesta página. Informe o valor manualmente.'
        );
      } else if (scraped.price !== null) {
        setPreviewNotice('Dados e preço capturados do site.');
      }
    } catch {
      setPreviewNotice('Erro ao consultar o link. Preencha título e valor manualmente.');
    } finally {
      setFetchingPreview(false);
    }
  };

  const handleSaveWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wishTitle.trim()) return;
    setSavingWish(true);
    try {
      const parsedPrice = parseFloat(wishPrice.replace(',', '.'));
      const payload = {
        title: wishTitle.trim(),
        url: wishUrl.trim() || null,
        image_url: wishImageUrl.trim() || null,
        store_name: wishStoreName.trim() || null,
        current_price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
        priority: wishPriority,
        notes: wishNotes.trim() || null,
      };

      const res = await fetch(
        editingWish ? `/api/wishlist/${editingWish.id}` : '/api/wishlist',
        {
          method: editingWish ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (res.ok) {
        resetWishForm();
        await fetchWishlist();
      }
    } finally {
      setSavingWish(false);
    }
  };

  const handleEditWish = (item: WishlistItem) => {
    setEditingWish(item);
    setWishUrl(item.url || '');
    setWishTitle(item.title);
    setWishPrice(item.current_price ? String(item.current_price) : '');
    setWishImageUrl(item.image_url || '');
    setWishStoreName(item.store_name || '');
    setWishPriority(item.priority || 'media');
    setWishNotes(item.notes || '');
    setPreviewNotice(null);
    setShowWishForm(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDeleteWish = async (id: string) => {
    if (confirmDeleteWishId !== id) {
      setConfirmDeleteWishId(id);
      return;
    }
    await fetch(`/api/wishlist/${id}`, { method: 'DELETE' });
    setConfirmDeleteWishId(null);
    fetchWishlist();
  };

  const handleReopenWish = async (item: WishlistItem) => {
    await fetch(`/api/wishlist/${item.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'wanted', shared_group_id: null }),
    });
    fetchWishlist();
  };

  const handleStartBuyWish = (item: WishlistItem) => {
    setEditingTx(undefined);
    setBuyingWishItem(item);
    setIsTxModalOpen(true);
  };

  const handleTxSavedWithData = async (savedTx: Transaction) => {
    if (buyingWishItem) {
      await fetch(`/api/wishlist/${buyingWishItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'bought',
          shared_group_id: savedTx.shared_group_id || null,
          current_price: savedTx.shared_total_amount ?? buyingWishItem.current_price,
        }),
      });
      setBuyingWishItem(null);
      await fetchWishlist();
      setActiveTab('bought');
    }
  };

  const filteredTransactions = useMemo(() => {
    let list = data?.transactions || [];
    if (statusFilter !== 'all') {
      list = list.filter((t) => getPaymentStatus(t, todayStr) === statusFilter);
    }
    if (payerFilter !== 'all') {
      list = list.filter((t) => (t.shared_paid_by || 'matheus') === payerFilter);
    }
    return list;
  }, [data?.transactions, statusFilter, payerFilter, todayStr]);

  const wantedItems = useMemo(
    () => wishlist.filter((w) => w.status === 'wanted'),
    [wishlist]
  );
  const boughtListItems = useMemo(
    () => wishlist.filter((w) => w.status === 'bought'),
    [wishlist]
  );

  const priceDropsCount = useMemo(
    () =>
      wantedItems.filter((w) => {
        if (!w.current_price) return false;
        const droppedFromInitial = Boolean(
          w.initial_price && w.current_price < w.initial_price
        );
        const droppedFromPrev = Boolean(
          w.previous_price && w.current_price < w.previous_price
        );
        const hitTarget = Boolean(
          w.target_price && w.current_price <= w.target_price
        );
        return droppedFromInitial || droppedFromPrev || hitTarget;
      }).length,
    [wantedItems]
  );

  const wantedTotal = useMemo(
    () => wantedItems.reduce((sum, item) => sum + (item.current_price || 0), 0),
    [wantedItems]
  );

  const statusSummary = data?.statusSummary || {
    paid: { count: 0, total: 0 },
    overdue: { count: 0, total: 0 },
    upcoming: { count: 0, total: 0 },
  };

  const matheusShare =
    data?.matheusShare ?? (data ? Math.round((data.totalShared / 2) * 100) / 100 : 0);
  const juliaShare =
    data?.juliaShare ?? (data ? Math.round((data.totalShared / 2) * 100) / 100 : 0);

  const userLabel = (uid: 'matheus' | 'julia' | null) =>
    uid === 'matheus' ? 'Matheus' : uid === 'julia' ? 'Julia' : '';

  const parsedWishPrice = parseFloat(wishPrice.replace(',', '.'));

  return (
    <div className="space-y-5 py-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-bark text-2xl font-medium tracking-tight">
            Casal
          </h1>
          <p className="text-xs text-stone">
            Compras divididas 50/50 e desejos do casal
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <EyeToggle />
          <Link
            href="/settings"
            className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
            aria-label="Configurações"
            title="Configurações"
          >
            <Settings size={18} strokeWidth={1.8} />
          </Link>
        </div>
      </div>

      {/* Mode Switch: Comprado vs Queremos comprar */}
      <div className="bg-sand rounded-2xl p-1 grid grid-cols-2 gap-1 border border-pebble">
        <button
          type="button"
          onClick={() => setActiveTab('bought')}
          className={`py-2 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'bought'
              ? 'bg-bark text-cream shadow-sm'
              : 'text-stone hover:text-bark'
          }`}
        >
          <ShoppingBag size={14} strokeWidth={1.9} />
          <span>Comprado</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wishlist')}
          className={`py-2 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'wishlist'
              ? 'bg-bark text-cream shadow-sm'
              : 'text-stone hover:text-bark'
          }`}
        >
          <Bookmark size={14} strokeWidth={1.9} />
          <span>Queremos comprar</span>
          {wantedItems.length > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                priceDropsCount > 0
                  ? 'bg-moss text-white'
                  : activeTab === 'wishlist'
                    ? 'bg-cream/20 text-cream'
                    : 'bg-cream text-bark border border-pebble'
              }`}
            >
              {wantedItems.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'bought' ? (
        <>
          {/* Month Selector (mesmo padrão da Tela Inicial e Calendário) */}
          <div className="flex justify-between items-center">
            <button
              type="button"
              onClick={() => setCurrentMonth((prev) => subMonths(prev, 1))}
              className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2} />
            </button>
            <div className="flex items-center gap-2">
              <h2 className="text-bark font-semibold capitalize">
                {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
              </h2>
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => setCurrentMonth(new Date())}
                  className="px-2 py-0.5 rounded-lg bg-moss/12 text-moss hover:bg-moss hover:text-white text-[10px] font-semibold transition-colors"
                >
                  Atual
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}
              className="p-2 rounded-xl bg-cream border border-pebble text-stone hover:text-bark transition-colors"
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>

          {loading ? (
            <LoadingSkeleton type="card" />
          ) : data ? (
            <>
              {/* Summary Card */}
              <div className="bg-cream border border-pebble rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-stone text-xs font-medium uppercase tracking-wider">
                      Total compartilhado
                    </p>
                    <p className="font-display text-bark text-3xl font-semibold mt-1 tabular-nums">
                      {valuesHidden ? '••••••' : formatCurrency(data.totalShared)}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-moss/10 flex items-center justify-center">
                    <Users className="w-5 h-5 text-moss" strokeWidth={1.8} />
                  </div>
                </div>

                {/* Clear 50/50 split vs Upfront Payer */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-pebble">
                  <div className="bg-sand border border-pebble rounded-xl p-3">
                    <p className="text-[11px] text-stone">Parte do Matheus (50%)</p>
                    <p className="text-sm font-semibold text-bark mt-0.5 tabular-nums">
                      {valuesHidden ? '••••' : formatCurrency(matheusShare)}
                    </p>
                    <p className="text-[10px] text-stone mt-1 tabular-nums">
                      Pagou na compra:{' '}
                      <span className="font-medium text-bark">
                        {valuesHidden ? '••••' : formatCurrency(data.matheusPaid)}
                      </span>
                    </p>
                  </div>
                  <div className="bg-sand border border-pebble rounded-xl p-3">
                    <p className="text-[11px] text-stone">Parte da Julia (50%)</p>
                    <p className="text-sm font-semibold text-bark mt-0.5 tabular-nums">
                      {valuesHidden ? '••••' : formatCurrency(juliaShare)}
                    </p>
                    <p className="text-[10px] text-stone mt-1 tabular-nums">
                      Pagou na compra:{' '}
                      <span className="font-medium text-bark">
                        {valuesHidden ? '••••' : formatCurrency(data.juliaPaid)}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Settlement banner */}
                <div className="bg-sand border border-pebble rounded-xl p-3.5 space-y-2.5">
                  {data.settlement ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 size={16} className="text-moss shrink-0" />
                        <p className="text-xs font-medium text-bark">
                          Mês acertado ({userLabel(data.settlement.from_user)} →{' '}
                          {userLabel(data.settlement.to_user)}:{' '}
                          <span className="tabular-nums">
                            {valuesHidden ? '••••' : formatCurrency(data.settlement.amount)}
                          </span>
                          )
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleUndoSettle}
                        disabled={savingSettlement}
                        className="inline-flex items-center gap-1 text-[11px] text-stone hover:text-bark shrink-0"
                      >
                        <RotateCcw size={12} />
                        <span>Desfazer</span>
                      </button>
                    </div>
                  ) : data.fromUser && data.toUser && data.transferAmount > 0 ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-bark">
                          {userLabel(data.fromUser)} deve{' '}
                          <span className="text-clay tabular-nums">
                            {valuesHidden ? '••••' : formatCurrency(data.transferAmount)}
                          </span>{' '}
                          para {userLabel(data.toUser)}
                        </p>
                        <p className="text-[11px] text-stone mt-0.5">
                          Cada compra dividida aparece pela metade no extrato de cada um
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSettle}
                        disabled={savingSettlement}
                        className="px-3.5 py-2 rounded-xl bg-moss hover:bg-bark text-white text-xs font-medium transition-colors shrink-0 disabled:opacity-50"
                      >
                        {savingSettlement ? 'Salvando...' : 'Acertar'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-stone text-center">
                      Tudo equilibrado entre Matheus e Julia neste mês.
                    </p>
                  )}
                </div>
              </div>

              {/* Cohesive Payment Status Strip */}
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
                    {valuesHidden ? '••••' : formatCurrency(statusSummary.paid.total, true)}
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
                    {valuesHidden ? '••••' : formatCurrency(statusSummary.overdue.total, true)}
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
                    {valuesHidden ? '••••' : formatCurrency(statusSummary.upcoming.total, true)}
                  </p>
                </button>
              </div>

              {/* List */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2 px-1 flex-wrap">
                  <p className="text-stone text-xs font-medium uppercase tracking-wider">
                    Lançamentos compartilhados ({filteredTransactions.length})
                  </p>
                  {(data.transactions.length > 0 || payerFilter !== 'all') && (
                    <div className="bg-sand border border-pebble rounded-lg p-0.5 flex gap-0.5">
                      {(
                        [
                          ['all', 'Todos'],
                          ['matheus', 'Matheus'],
                          ['julia', 'Julia'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPayerFilter(key)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                            payerFilter === key
                              ? 'bg-bark text-cream'
                              : 'text-stone hover:text-bark'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {filteredTransactions.length > 0 && (
                  <p className="text-[11px] text-stone px-1 mb-2.5">
                    Toque no status ou segure um item para alterar.
                  </p>
                )}
                {filteredTransactions.length === 0 ? (
                  <EmptyState
                    title="Nenhuma despesa encontrada"
                    description={
                      statusFilter !== 'all'
                        ? 'Nenhuma despesa compartilhada neste status.'
                        : 'Toque no botão + para lançar uma compra dividida 50/50.'
                    }
                  />
                ) : (
                  <TransactionList
                    transactions={filteredTransactions}
                    showCasalMeta
                    onChangeStatus={handleChangeStatus}
                    onTransactionClick={(tx) => {
                      if (tx.user_id && tx.user_id !== currentUserId) return;
                      setBuyingWishItem(null);
                      setEditingTx(tx);
                      setIsTxModalOpen(true);
                    }}
                  />
                )}
              </div>
            </>
          ) : null}
        </>
      ) : (
        /* Wishlist Tab ("Queremos comprar") */
        <div className="space-y-4">
          {migrationRequired && (
            <div className="bg-clay/10 border border-clay/35 rounded-2xl p-4 text-xs text-bark space-y-1">
              <p className="font-semibold text-clay">Tabela da lista ainda não criada</p>
              <p className="text-stone leading-relaxed">
                Rode o arquivo <code className="font-mono text-bark">supabase/migration_v5.sql</code> no SQL Editor do Supabase para salvar a lista de desejos do casal.
              </p>
            </div>
          )}

          {/* Wishlist Summary */}
          <div className="bg-cream border border-pebble rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-stone text-[11px] font-medium uppercase tracking-wider">
                Total planejado ({wantedItems.length}{' '}
                {wantedItems.length === 1 ? 'item' : 'itens'})
              </p>
              <p className="font-display text-bark text-2xl font-semibold tabular-nums mt-0.5">
                {valuesHidden ? '••••••' : formatCurrency(wantedTotal)}
              </p>
              {wantedTotal > 0 && (
                <p className="text-[11px] text-moss tabular-nums">
                  {valuesHidden ? '••••' : `${formatCurrency(wantedTotal / 2)} cada`}
                </p>
              )}
            </div>
            <div className="w-10 h-10 rounded-full bg-moss/10 flex items-center justify-center shrink-0">
              <Bookmark className="w-5 h-5 text-moss" strokeWidth={1.8} />
            </div>
          </div>

          {/* Add / Edit Wishlist Form */}
          {showWishForm && (
            <form
              onSubmit={handleSaveWish}
              className="bg-cream border border-pebble rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-bark uppercase tracking-wider">
                  {editingWish ? 'Editar item desejado' : 'Nova ideia para comprar'}
                </h3>
                <button
                  type="button"
                  onClick={resetWishForm}
                  className="w-7 h-7 rounded-lg bg-sand text-stone hover:text-bark flex items-center justify-center"
                  aria-label="Fechar formulário"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Product URL + Auto Fetch */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-stone block">
                  Link do produto (Mercado Livre, Amazon, etc.)
                </label>
                <div className="flex gap-2">
                  <div className="flex-1 flex items-center bg-sand border border-pebble rounded-xl px-3 min-w-0 focus-within:border-bark">
                    <Link2 size={14} className="text-stone shrink-0 mr-2" />
                    <input
                      type="url"
                      value={wishUrl}
                      onChange={(e) => setWishUrl(e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text');
                        if (pasted && pasted.startsWith('http')) {
                          setTimeout(() => handleFetchFromLink(pasted), 50);
                        }
                      }}
                      placeholder="https://www.mercadolivre.com.br/..."
                      className="w-full min-w-0 py-2.5 bg-transparent text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleFetchFromLink()}
                    disabled={!wishUrl.trim() || fetchingPreview}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-bark hover:bg-soil text-cream text-xs font-medium shrink-0 disabled:opacity-50"
                  >
                    <Search size={13} className={fetchingPreview ? 'animate-pulse' : ''} />
                    <span>{fetchingPreview ? 'Buscando...' : 'Buscar'}</span>
                  </button>
                </div>
                {previewNotice && (
                  <p className="text-[11px] text-soil">{previewNotice}</p>
                )}
              </div>

              {/* Product Image URL, Upload, or Preset Icon */}
              <div className="space-y-2.5">
                <label className="text-[11px] font-medium text-stone block">
                  Foto ou ícone do produto
                </label>
                <div className="flex items-center gap-2">
                  {(() => {
                    const preset = parsePresetProductIcon(wishImageUrl);
                    if (preset) {
                      const PresetIcon = preset.Icon;
                      return (
                        <div
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: preset.color }}
                        >
                          <PresetIcon size={20} strokeWidth={1.9} />
                        </div>
                      );
                    }
                    if (wishImageUrl && !brokenImages['__preview__']) {
                      return (
                        <img
                          src={wishImageUrl}
                          alt={wishTitle || 'Prévia'}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, __preview__: true }))
                          }
                          className="w-11 h-11 rounded-xl object-contain p-0.5 bg-cream border border-pebble shrink-0"
                        />
                      );
                    }
                    return (
                      <div className="w-11 h-11 rounded-xl bg-sand border border-pebble flex items-center justify-center text-stone shrink-0">
                        <Package size={16} />
                      </div>
                    );
                  })()}
                  <input
                    type="url"
                    value={
                      wishImageUrl.startsWith('data:') || wishImageUrl.startsWith('icon:')
                        ? ''
                        : wishImageUrl
                    }
                    onChange={(e) => {
                      setBrokenImages((prev) => ({ ...prev, __preview__: false }));
                      setWishImageUrl(e.target.value);
                    }}
                    placeholder={
                      wishImageUrl.startsWith('data:')
                        ? 'Foto enviada do aparelho'
                        : wishImageUrl.startsWith('icon:')
                          ? 'Ícone selecionado abaixo'
                          : 'https://... (link da foto)'
                    }
                    className="flex-1 min-w-0 px-3 py-2 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sand hover:bg-pebble/50 border border-pebble text-bark text-xs font-medium cursor-pointer shrink-0">
                    <ImagePlus size={14} />
                    <span>Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageToDataUrl(file);
                          setBrokenImages((prev) => ({ ...prev, __preview__: false }));
                          setWishImageUrl(dataUrl);
                        } catch {
                          setPreviewNotice('Não foi possível carregar essa foto.');
                        }
                      }}
                    />
                  </label>
                  {wishImageUrl && (
                    <button
                      type="button"
                      onClick={() => setWishImageUrl('')}
                      className="w-8 h-8 rounded-lg bg-sand text-stone hover:text-clay flex items-center justify-center shrink-0"
                      title="Limpar foto ou ícone"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Preset Product Icons (PETECA style) */}
                <div>
                  <span className="text-[10px] text-stone block mb-1.5">
                    Ou escolha um ícone no estilo do app:
                  </span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {PRODUCT_ICON_OPTIONS.map((opt) => {
                      const IconComp = opt.Icon;
                      const encoded = `icon:${opt.key}:${opt.color}`;
                      const selected = wishImageUrl.startsWith(`icon:${opt.key}`);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setBrokenImages((prev) => ({ ...prev, __preview__: false }));
                            setWishImageUrl(selected ? '' : encoded);
                          }}
                          title={opt.label}
                          aria-label={opt.label}
                          className={`h-9 rounded-xl flex items-center justify-center transition-all border ${
                            selected
                              ? 'text-white border-transparent scale-105 shadow-sm'
                              : 'bg-sand border-pebble text-stone hover:text-bark'
                          }`}
                          style={selected ? { backgroundColor: opt.color } : undefined}
                        >
                          <IconComp size={15} strokeWidth={1.9} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone mb-1 block">
                  Título do produto
                </label>
                <input
                  type="text"
                  value={wishTitle}
                  onChange={(e) => setWishTitle(e.target.value)}
                  placeholder="Ex.: Aspirador Robô Xiaomi"
                  required
                  className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone mb-1 block">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={wishPrice}
                  onChange={(e) => setWishPrice(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone tabular-nums focus:outline-none focus:border-bark"
                />
              </div>

              {Number.isFinite(parsedWishPrice) && parsedWishPrice > 0 && (
                <p className="text-[11px] text-moss tabular-nums">
                  Se comprarem juntos: {formatCurrency(parsedWishPrice / 2, true)} para cada um
                </p>
              )}

              <div>
                <label className="text-[11px] font-medium text-stone mb-1.5 block">
                  Prioridade para o casal
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['alta', 'media', 'baixa'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setWishPriority(p)}
                      className={`py-2 rounded-xl text-xs font-medium border transition-colors ${
                        wishPriority === p
                          ? 'bg-bark text-cream border-bark'
                          : 'bg-sand border-pebble text-stone hover:text-bark'
                      }`}
                    >
                      {PRIORITY_LABELS[p].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-stone mb-1 block">
                  Observações (modelo, cor, cupom...)
                </label>
                <input
                  type="text"
                  value={wishNotes}
                  onChange={(e) => setWishNotes(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-w-0 px-3.5 py-2.5 bg-sand border border-pebble rounded-xl text-base sm:text-sm text-bark placeholder:text-stone focus:outline-none focus:border-bark"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingWish || !wishTitle.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-moss hover:bg-bark text-white text-xs font-medium transition-colors disabled:opacity-50"
                >
                  {savingWish ? 'Salvando...' : editingWish ? 'Salvar alterações' : 'Salvar ideia'}
                </button>
                <button
                  type="button"
                  onClick={resetWishForm}
                  className="px-4 py-2.5 rounded-xl bg-sand border border-pebble text-stone hover:text-bark text-xs font-medium"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Wanted List */}
          {wishlistLoading ? (
            <LoadingSkeleton type="card" />
          ) : wantedItems.length === 0 ? (
            <EmptyState
              title="Lista de desejos vazia"
              description="Cole o link de um produto (ex.: Mercado Livre) para salvar foto, acompanhar o preço e marcar quando comprarem."
              actionLabel="Adicionar primeira ideia"
              onAction={() => {
                resetWishForm();
                setShowWishForm(true);
              }}
            />
          ) : (
            <div className="space-y-3">
              {wantedItems
                .filter((item) => !(showWishForm && editingWish && item.id === editingWish.id))
                .map((item) => {
                const refPrice =
                  item.previous_price && item.current_price && item.previous_price > item.current_price
                    ? item.previous_price
                    : item.initial_price && item.current_price && item.initial_price > item.current_price
                      ? item.initial_price
                      : null;
                const priceDiff =
                  refPrice && item.current_price ? refPrice - item.current_price : 0;
                const dropPct =
                  refPrice && priceDiff > 0 ? Math.round((priceDiff / refPrice) * 100) : 0;
                const priorityMeta = PRIORITY_LABELS[item.priority] || PRIORITY_LABELS.media;

                return (
                  <div
                    key={item.id}
                    className="bg-cream border border-pebble rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      {(() => {
                        const preset = parsePresetProductIcon(item.image_url);
                        if (preset) {
                          const PresetIcon = preset.Icon;
                          return (
                            <div
                              className="w-20 h-20 rounded-xl flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: preset.color }}
                            >
                              <PresetIcon size={28} strokeWidth={1.8} />
                            </div>
                          );
                        }
                        if (item.image_url && !brokenImages[item.id]) {
                          return (
                            <img
                              src={item.image_url}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="w-20 h-20 rounded-xl object-contain p-1 bg-cream border border-pebble shrink-0"
                            />
                          );
                        }
                        return (
                          <div className="w-20 h-20 rounded-xl bg-sand border border-pebble flex items-center justify-center text-stone shrink-0">
                            <Package size={24} strokeWidth={1.6} />
                          </div>
                        );
                      })()}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium ${priorityMeta.cls}`}
                          >
                            Prioridade {priorityMeta.label}
                          </span>
                          <span className="text-[10px] text-stone">
                            por {userLabel(item.added_by)}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-bark leading-snug line-clamp-2">
                          {item.title}
                        </h3>

                        {item.current_price ? (
                          <div className="space-y-0.5">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="value text-base font-semibold text-bark tabular-nums">
                                {valuesHidden
                                  ? '••••'
                                  : formatCurrency(item.current_price, true)}
                              </span>
                              {refPrice && (
                                <span className="text-xs text-stone line-through tabular-nums">
                                  {valuesHidden ? '••••' : formatCurrency(refPrice, true)}
                                </span>
                              )}
                              <span className="text-[11px] text-stone tabular-nums">
                                ({valuesHidden ? '••••' : formatCurrency(item.current_price / 2, true)} cada)
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-stone">Sem valor informado</p>
                        )}

                        {priceDiff > 0 && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-moss/15 text-moss text-[11px] font-semibold">
                            <TrendingDown size={13} strokeWidth={2.2} />
                            <span>
                              {valuesHidden
                                ? 'Ficou mais barato!'
                                : `Ficou mais barato! -${dropPct}% (-${formatCurrency(priceDiff, true)})`}
                            </span>
                          </div>
                        )}

                        {item.notes && (
                          <p className="text-[11px] text-stone leading-relaxed">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-pebble/80 flex-wrap">
                      <div className="flex items-center gap-1">
                        {sanitizeExternalUrl(item.url) && (
                          <a
                            href={sanitizeExternalUrl(item.url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sand hover:bg-pebble/50 text-bark text-[11px] font-medium transition-colors"
                          >
                            <ExternalLink size={12} />
                            <span>Ver site</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEditWish(item)}
                          className="w-8 h-8 rounded-lg hover:bg-sand text-stone hover:text-bark flex items-center justify-center transition-colors"
                          aria-label={`Editar ${item.title}`}
                        >
                          <Pencil size={13} />
                        </button>
                        {confirmDeleteWishId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteWish(item.id)}
                              className="px-2 py-1 rounded-lg bg-clay text-white text-[11px] font-medium"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWishId(null)}
                              className="px-2 py-1 rounded-lg bg-sand text-stone text-[11px]"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteWish(item.id)}
                            className="w-8 h-8 rounded-lg hover:bg-sand text-stone hover:text-clay flex items-center justify-center transition-colors"
                            aria-label={`Excluir ${item.title}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleStartBuyWish(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-moss hover:bg-bark text-white text-xs font-medium transition-colors"
                      >
                        <Check size={13} strokeWidth={2.2} />
                        <span>Compramos!</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bought items archive from Wishlist */}
          {boughtListItems.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <p className="text-stone text-xs font-medium uppercase tracking-wider px-1">
                Já comprados da lista ({boughtListItems.length})
              </p>
              <div className="bg-cream border border-pebble rounded-2xl divide-y divide-pebble overflow-hidden">
                {boughtListItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 opacity-75"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {(() => {
                        const preset = parsePresetProductIcon(item.image_url);
                        if (preset) {
                          const PresetIcon = preset.Icon;
                          return (
                            <div
                              className="w-10 h-10 rounded-lg flex items-center justify-center text-white grayscale shrink-0"
                              style={{ backgroundColor: preset.color }}
                            >
                              <PresetIcon size={17} strokeWidth={1.9} />
                            </div>
                          );
                        }
                        if (item.image_url && !brokenImages[`bought-${item.id}`]) {
                          return (
                            <img
                              src={item.image_url}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`bought-${item.id}`]: true,
                                }))
                              }
                              className="w-10 h-10 rounded-lg object-contain p-0.5 bg-cream border border-pebble grayscale shrink-0"
                            />
                          );
                        }
                        return (
                          <div className="w-10 h-10 rounded-lg bg-sand flex items-center justify-center text-stone shrink-0">
                            <Check size={15} />
                          </div>
                        );
                      })()}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-stone line-through truncate">
                          {item.title}
                        </p>
                        {item.current_price && (
                          <p className="text-[11px] text-stone tabular-nums">
                            {valuesHidden ? '••••' : formatCurrency(item.current_price, true)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReopenWish(item)}
                        className="px-2.5 py-1 rounded-lg bg-sand text-stone hover:text-bark text-[11px] font-medium"
                      >
                        Voltar à lista
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWish(item.id)}
                        className="w-8 h-8 rounded-lg hover:bg-sand text-stone hover:text-clay flex items-center justify-center"
                        aria-label={`Remover ${item.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Action Button (+) */}
      <button
        type="button"
        onClick={() => {
          if (activeTab === 'bought') {
            setEditingTx(undefined);
            setBuyingWishItem(null);
            setIsTxModalOpen(true);
          } else {
            resetWishForm();
            setShowWishForm(true);
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
        }}
        className="fixed bottom-24 right-4 w-14 h-14 bg-bark text-cream rounded-2xl shadow-md flex items-center justify-center hover:bg-soil transition-colors z-20"
        aria-label={activeTab === 'bought' ? 'Lançar compra no Casal' : 'Nova ideia'}
      >
        <Plus size={24} strokeWidth={2} />
      </button>

      {/* Transaction Modal for direct couple launch or converting a wishlist item */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setBuyingWishItem(null);
          setEditingTx(undefined);
        }}
        transaction={editingTx}
        type="expense"
        defaultShared={true}
        defaultPaidBy={currentUserId}
        initialValues={
          buyingWishItem
            ? {
                description: buyingWishItem.title,
                amount: buyingWishItem.current_price ?? undefined,
                notes: buyingWishItem.notes || undefined,
              }
            : undefined
        }
        onSavedWithData={handleTxSavedWithData}
        onSaved={() => {
          setIsTxModalOpen(false);
          setEditingTx(undefined);
          fetchShared();
        }}
      />
    </div>
  );
}
