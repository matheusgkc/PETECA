import fs from 'fs';
import path from 'path';
import {
  Category,
  Transaction,
  RecurringTemplate,
  Wallet,
  SavingsGoal,
  SharedSettlement,
  WishlistItem,
} from './types';
import { format, subDays, startOfMonth } from 'date-fns';
import type { UserId } from './auth';

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      url.startsWith('https://') &&
      !url.includes('your_supabase_url') &&
      key &&
      key !== 'your_supabase_anon_key' &&
      key.length > 20
  );
}

export const initialCategories: Category[] = [
  { id: 'cat-1', name: 'Alimentação', icon: 'utensils', color: '#C47A35', type: 'expense', monthly_limit: null },
  { id: 'cat-2', name: 'Transporte', icon: 'car', color: '#4F6D7A', type: 'expense', monthly_limit: null },
  { id: 'cat-3', name: 'Moradia', icon: 'home', color: '#7B4A2D', type: 'expense', monthly_limit: null },
  { id: 'cat-4', name: 'Saúde', icon: 'heart-pulse', color: '#5F7A3A', type: 'expense', monthly_limit: null },
  { id: 'cat-5', name: 'Educação', icon: 'book-open', color: '#D4A359', type: 'expense', monthly_limit: null },
  { id: 'cat-6', name: 'Lazer', icon: 'gamepad-2', color: '#B85D43', type: 'expense', monthly_limit: null },
  { id: 'cat-7', name: 'Compras', icon: 'shopping-bag', color: '#8C6D46', type: 'expense', monthly_limit: null },
  { id: 'cat-8', name: 'Assinaturas', icon: 'smartphone', color: '#6B705C', type: 'expense', monthly_limit: null },
  { id: 'cat-9', name: 'Investimentos', icon: 'trending-up', color: '#3A5A40', type: 'expense', monthly_limit: null },
  { id: 'cat-10', name: 'Outros', icon: 'tag', color: '#9C8B7A', type: 'expense', monthly_limit: null },
  { id: 'cat-11', name: 'Salário', icon: 'wallet', color: '#5F7A3A', type: 'income', monthly_limit: null },
  { id: 'cat-12', name: 'Freelance', icon: 'briefcase', color: '#4F6D7A', type: 'income', monthly_limit: null },
  { id: 'cat-13', name: 'Rendimentos', icon: 'sprout', color: '#3A5A40', type: 'income', monthly_limit: null },
];

export function buildInitialWallets(userId: string): Wallet[] {
  return [
    {
      id: `wal-${userId}-1`,
      name: 'Conta Principal',
      kind: 'checking',
      color: '#5F7A3A',
      initial_balance: 0,
      closing_day: null,
      due_day: null,
      is_active: true,
    },
    {
      id: `wal-${userId}-2`,
      name: 'Cartão de Crédito',
      kind: 'credit_card',
      color: '#7B4A2D',
      initial_balance: 0,
      closing_day: 10,
      due_day: 17,
      is_active: true,
    },
  ];
}

export interface MerchantCategoryEntry {
  id: string;
  merchant_name: string;
  category_id: string;
  usage_count: number;
}

export interface UserStore {
  categories: Category[];
  wallets: Wallet[];
  transactions: Transaction[];
  merchantCategories: MerchantCategoryEntry[];
  recurringTemplates: RecurringTemplate[];
  savingsGoals: SavingsGoal[];
  treeGoal: number;
  passwordHash?: string | null;
}

type StoresMap = {
  matheus: UserStore;
  julia: UserStore;
  sharedSettlements?: SharedSettlement[];
  coupleWishlist?: WishlistItem[];
};

function buildMatheusInitialStore(): UserStore {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(today, 1), 'yyyy-MM-dd');
  const twoDaysAgoStr = format(subDays(today, 2), 'yyyy-MM-dd');
  const fiveDaysAgoStr = format(subDays(today, 5), 'yyyy-MM-dd');
  const tenDaysAgoStr = format(subDays(today, 10), 'yyyy-MM-dd');
  const cats = initialCategories.map((c) => ({ ...c }));
  const wallets = buildInitialWallets('matheus');

  return {
    categories: cats,
    wallets,
    transactions: [
      {
        id: 'tx-1',
        type: 'income',
        amount: 8500.0,
        description: 'Salário Mensal',
        category_id: 'cat-11',
        category: cats.find((c) => c.id === 'cat-11'),
        wallet_id: wallets[0].id,
        wallet: wallets[0],
        merchant: 'Empresa Tecnologia Ltda',
        date: format(startOfMonth(today), 'yyyy-MM-dd'),
        time: '09:00:00',
        is_fixed: false,
        is_recurring: true,
        recurrence_interval: 'monthly',
        recurrence_day: 5,
        source: 'recurring',
        notes: 'Pagamento CLT',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-2',
        type: 'expense',
        amount: 1100.0,
        description: 'Aluguel do Apartamento',
        category_id: 'cat-3',
        category: cats.find((c) => c.id === 'cat-3'),
        wallet_id: wallets[0].id,
        wallet: wallets[0],
        merchant: 'Imobiliária Central',
        date: tenDaysAgoStr,
        time: '10:15:00',
        is_fixed: true,
        is_recurring: true,
        recurrence_interval: 'monthly',
        recurrence_day: 10,
        is_shared: true,
        shared_paid_by: 'matheus',
        shared_split_ratio: 0.5,
        shared_group_id: 'shared-grp-1',
        shared_total_amount: 2200.0,
        is_paid: true,
        source: 'manual',
        notes: 'Boleto pago via banco',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-3',
        type: 'expense',
        amount: 72.9,
        description: 'Pão de Açúcar Supermercado',
        category_id: 'cat-1',
        category: cats.find((c) => c.id === 'cat-1'),
        wallet_id: wallets[1].id,
        wallet: wallets[1],
        merchant: 'Pão de Açúcar',
        date: fiveDaysAgoStr,
        time: '18:42:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        is_shared: true,
        shared_paid_by: 'matheus',
        shared_split_ratio: 0.5,
        shared_group_id: 'shared-grp-2',
        shared_total_amount: 145.8,
        is_paid: true,
        source: 'apple_pay',
        notes: 'Compras da semana',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-4',
        type: 'expense',
        amount: 32.5,
        description: 'Uber Viagem',
        category_id: 'cat-2',
        category: cats.find((c) => c.id === 'cat-2'),
        wallet_id: wallets[1].id,
        wallet: wallets[1],
        merchant: 'Uber',
        date: twoDaysAgoStr,
        time: '14:20:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        source: 'apple_pay',
        notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-5',
        type: 'expense',
        amount: 49.9,
        description: 'Padaria Bella Paulista',
        category_id: 'cat-1',
        category: cats.find((c) => c.id === 'cat-1'),
        wallet_id: wallets[1].id,
        wallet: wallets[1],
        merchant: 'Padaria Bella Paulista',
        date: yesterdayStr,
        time: '08:35:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        source: 'apple_pay',
        notes: 'Café da manhã',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-6',
        type: 'expense',
        amount: 18.0,
        description: 'Café Starbucks',
        category_id: 'cat-1',
        category: cats.find((c) => c.id === 'cat-1'),
        wallet_id: wallets[1].id,
        wallet: wallets[1],
        merchant: 'Starbucks',
        date: todayStr,
        time: '11:15:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        source: 'apple_pay',
        notes: 'Expresso + Pão de queijo',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-7',
        type: 'income',
        amount: 1200.0,
        description: 'Projeto Freelance Next.js',
        category_id: 'cat-12',
        category: cats.find((c) => c.id === 'cat-12'),
        wallet_id: wallets[0].id,
        wallet: wallets[0],
        merchant: 'Cliente Web',
        date: yesterdayStr,
        time: '16:00:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        source: 'manual',
        notes: 'Parcela 1/2',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    merchantCategories: [
      { id: 'mc-1', merchant_name: 'Pão de Açúcar', category_id: 'cat-1', usage_count: 5 },
      { id: 'mc-2', merchant_name: 'Starbucks', category_id: 'cat-1', usage_count: 8 },
      { id: 'mc-3', merchant_name: 'Uber', category_id: 'cat-2', usage_count: 12 },
      { id: 'mc-4', merchant_name: 'Padaria Bella Paulista', category_id: 'cat-1', usage_count: 4 },
    ],
    recurringTemplates: [
      {
        id: 'rec-1',
        type: 'expense',
        amount: 2200.0,
        description: 'Aluguel do Apartamento',
        category_id: 'cat-3',
        category: cats.find((c) => c.id === 'cat-3'),
        wallet_id: wallets[0].id,
        recurrence_interval: 'monthly',
        recurrence_day: 10,
        next_date: format(new Date(today.getFullYear(), today.getMonth() + 1, 10), 'yyyy-MM-dd'),
        is_active: true,
      },
      {
        id: 'rec-2',
        type: 'expense',
        amount: 55.9,
        description: 'Netflix Premium',
        category_id: 'cat-8',
        category: cats.find((c) => c.id === 'cat-8'),
        wallet_id: wallets[1].id,
        recurrence_interval: 'monthly',
        recurrence_day: 15,
        next_date: format(new Date(today.getFullYear(), today.getMonth() + 1, 15), 'yyyy-MM-dd'),
        is_active: true,
      },
      {
        id: 'rec-3',
        type: 'income',
        amount: 8500.0,
        description: 'Salário Mensal',
        category_id: 'cat-11',
        category: cats.find((c) => c.id === 'cat-11'),
        wallet_id: wallets[0].id,
        recurrence_interval: 'monthly',
        recurrence_day: 5,
        next_date: format(new Date(today.getFullYear(), today.getMonth() + 1, 5), 'yyyy-MM-dd'),
        is_active: true,
      },
    ],
    savingsGoals: [
      {
        id: 'goal-1',
        name: 'Reserva de Emergência',
        target_amount: 10000,
        current_amount: 3200,
        color: '#5F7A3A',
        icon: 'sprout',
      },
    ],
    treeGoal: 15000,
    passwordHash: null,
  };
}

function buildJuliaInitialStore(): UserStore {
  const today = new Date();
  const fiveDaysAgoStr = format(subDays(today, 5), 'yyyy-MM-dd');
  const tenDaysAgoStr = format(subDays(today, 10), 'yyyy-MM-dd');
  const cats = initialCategories.map((c) => ({ ...c }));
  return {
    categories: cats,
    wallets: buildInitialWallets('julia'),
    transactions: [
      {
        id: 'tx-j-1',
        user_id: 'julia',
        type: 'expense',
        amount: 1100.0,
        description: 'Aluguel do Apartamento',
        category_id: 'cat-3',
        category: cats.find((c) => c.id === 'cat-3'),
        wallet_id: null,
        merchant: 'Imobiliária Central',
        date: tenDaysAgoStr,
        time: '10:15:00',
        is_fixed: true,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        is_shared: true,
        shared_paid_by: 'matheus',
        shared_split_ratio: 0.5,
        shared_group_id: 'shared-grp-1',
        shared_total_amount: 2200.0,
        is_paid: true,
        source: 'manual',
        notes: 'Boleto pago via banco',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'tx-j-2',
        user_id: 'julia',
        type: 'expense',
        amount: 72.9,
        description: 'Pão de Açúcar Supermercado',
        category_id: 'cat-1',
        category: cats.find((c) => c.id === 'cat-1'),
        wallet_id: null,
        merchant: 'Pão de Açúcar',
        date: fiveDaysAgoStr,
        time: '18:42:00',
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        is_shared: true,
        shared_paid_by: 'matheus',
        shared_split_ratio: 0.5,
        shared_group_id: 'shared-grp-2',
        shared_total_amount: 145.8,
        is_paid: true,
        source: 'apple_pay',
        notes: 'Compras da semana',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    merchantCategories: [],
    recurringTemplates: [],
    savingsGoals: [],
    treeGoal: 15000,
    passwordHash: null,
  };
}

const DB_FILE_PATH = path.join(process.cwd(), '.peteca-db.json');

const globalForStores = globalThis as typeof globalThis & {
  __petecaStores?: StoresMap;
};

function normalizeUserStore(userId: UserId, store: UserStore): UserStore {
  if (!Array.isArray(store.wallets)) {
    store.wallets = buildInitialWallets(userId);
  }
  if (!Array.isArray(store.savingsGoals)) {
    store.savingsGoals = [];
  }
  if (!Array.isArray(store.categories)) {
    store.categories = initialCategories.map((c) => ({ ...c }));
  }
  if (!Array.isArray(store.transactions)) {
    store.transactions = [];
  }
  if (!Array.isArray(store.merchantCategories)) {
    store.merchantCategories = [];
  }
  if (!Array.isArray(store.recurringTemplates)) {
    store.recurringTemplates = [];
  }
  return store;
}

function loadStores(): StoresMap {
  if (globalForStores.__petecaStores) {
    return globalForStores.__petecaStores;
  }

  let loaded: Partial<StoresMap> | null = null;
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
      loaded = JSON.parse(raw) as Partial<StoresMap>;
    }
  } catch {
    loaded = null;
  }

  const stores: StoresMap = {
    matheus: normalizeUserStore('matheus', loaded?.matheus ?? buildMatheusInitialStore()),
    julia: normalizeUserStore('julia', loaded?.julia ?? buildJuliaInitialStore()),
    sharedSettlements: Array.isArray(loaded?.sharedSettlements)
      ? loaded.sharedSettlements
      : [],
  };

  globalForStores.__petecaStores = stores;
  return stores;
}

export function getUserStore(userId: UserId): UserStore {
  const stores = loadStores();
  return normalizeUserStore(userId, stores[userId]);
}

export function getRootStore(): StoresMap {
  return loadStores();
}

export function saveUserStores(): void {
  const stores = loadStores();
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(stores, null, 2), 'utf8');
  } catch {
    // Ignore filesystem persistence failure in read-only runtimes
  }
}
