export type WalletKind = 'checking' | 'cash' | 'credit_card' | 'savings';

export type PaymentStatus = 'paid' | 'overdue' | 'upcoming';

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  color: string;
  initial_balance: number;
  closing_day?: number | null;
  due_day?: number | null;
  is_active?: boolean;
  current_balance?: number;
  current_invoice?: number;
  created_at?: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'income' | 'expense';
  monthly_limit?: number | null;
}

export interface Transaction {
  id: string;
  user_id?: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string;
  category?: Category;
  wallet_id?: string | null;
  wallet?: Wallet;
  merchant: string | null;
  date: string;
  due_date?: string | null;
  time: string | null;
  is_fixed: boolean;
  is_recurring: boolean;
  recurrence_interval: 'daily' | 'weekly' | 'monthly' | 'yearly' | null;
  recurrence_day: number | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
  is_shared?: boolean;
  shared_paid_by?: string | null;
  shared_split_ratio?: number | null;
  shared_group_id?: string | null;
  shared_total_amount?: number | null;
  is_paid?: boolean;
  payment_status?: PaymentStatus | null;
  is_disabled_recurring?: boolean;
  needs_review?: boolean;
  source: 'manual' | 'apple_pay' | 'recurring' | 'import';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MerchantCategory {
  id: string;
  merchant_name: string;
  category_id: string;
  category?: Category;
  usage_count: number;
}

export interface RecurringTemplate {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string;
  category?: Category;
  wallet_id?: string | null;
  wallet?: Wallet;
  recurrence_interval: 'daily' | 'weekly' | 'monthly' | 'yearly';
  recurrence_day: number | null;
  next_date: string;
  is_active: boolean;
}

export interface SavingsGoal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  color: string;
  icon: string;
  created_at?: string;
  updated_at?: string;
}

export interface SharedSettlement {
  id: string;
  month: string;
  from_user: 'matheus' | 'julia';
  to_user: 'matheus' | 'julia';
  amount: number;
  settled_at: string;
}

export type WishlistPriority = 'alta' | 'media' | 'baixa';

export interface WishlistItem {
  id: string;
  title: string;
  url?: string | null;
  image_url?: string | null;
  store_name?: string | null;
  initial_price?: number | null;
  current_price?: number | null;
  previous_price?: number | null;
  target_price?: number | null;
  lowest_price?: number | null;
  priority: WishlistPriority;
  notes?: string | null;
  added_by: 'matheus' | 'julia';
  status: 'wanted' | 'bought';
  bought_at?: string | null;
  shared_group_id?: string | null;
  last_checked_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TransactionFormData {
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string;
  wallet_id?: string | null;
  merchant?: string;
  date: string;
  due_date?: string | null;
  is_fixed: boolean;
  is_recurring: boolean;
  recurrence_interval?: string;
  installments?: number;
  installment_amount_mode?: 'per_installment' | 'total';
  is_shared?: boolean;
  shared_paid_by?: string | null;
  is_paid?: boolean;
  payment_status?: PaymentStatus | null;
  needs_review?: boolean;
  notes?: string;
}

export interface PeriodFilter {
  type: 'day' | 'week' | 'month' | 'year' | 'custom';
  startDate: string;
  endDate: string;
}

export interface MonthlyReport {
  month: string;
  totalIncome: number;
  totalExpense: number;
  balance: number;
  byCategory: CategorySummary[];
  comparisonWithPrevious: {
    incomeChange: number;
    expenseChange: number;
    balanceChange: number;
  };
}

export interface CategorySummary {
  category: Category;
  total: number;
  percentage: number;
  count: number;
  previousTotal: number;
  change: number;
  monthlyLimit?: number | null;
}

export interface DaySummary {
  date: string;
  income: number;
  expense: number;
  transactions: Transaction[];
}

export interface ApplePayPayload {
  amount: number;
  merchant: string;
  date?: string;
  time?: string;
  api_key: string;
}
