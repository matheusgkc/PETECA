export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'income' | 'expense';
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string;
  category?: Category;
  merchant: string | null;
  date: string;
  time: string | null;
  is_fixed: boolean;
  is_recurring: boolean;
  recurrence_interval: 'daily' | 'weekly' | 'monthly' | 'yearly' | null;
  recurrence_day: number | null;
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
  recurrence_interval: 'daily' | 'weekly' | 'monthly' | 'yearly';
  recurrence_day: number | null;
  next_date: string;
  is_active: boolean;
}

export interface TransactionFormData {
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string;
  merchant?: string;
  date: string;
  is_fixed: boolean;
  is_recurring: boolean;
  recurrence_interval?: string;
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
