'use client';

import { useState, useEffect, useCallback } from 'react';

interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category_id: string | null;
  merchant: string | null;
  date: string;
  time: string | null;
  is_fixed: boolean;
  is_recurring: boolean;
  recurrence_interval: string | null;
  source: string;
  notes: string | null;
  created_at: string;
  updated_at: string | null;
  category: {
    id: string;
    name: string;
    icon: string;
    color: string;
    type: string;
  } | null;
}

interface Summary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
}

interface Filters {
  startDate?: string;
  endDate?: string;
  type?: 'income' | 'expense';
  category_id?: string;
  source?: string;
  search?: string;
}

export function useTransactions() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary>({
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
  });

  const fetchTransactions = useCallback(async (filters?: Filters) => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (filters?.startDate) params.set('startDate', filters.startDate);
      if (filters?.endDate) params.set('endDate', filters.endDate);
      if (filters?.type) params.set('type', filters.type);
      if (filters?.category_id) params.set('category_id', filters.category_id);
      if (filters?.source) params.set('source', filters.source);
      if (filters?.search) params.set('search', filters.search);

      const queryString = params.toString();
      const url = `/api/transactions${queryString ? `?${queryString}` : ''}`;

      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch transactions');
      }

      setTransactions(data.transactions);
      setSummary(data.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, []);

  const createTransaction = useCallback(async (data: Record<string, unknown>) => {
    try {
      setError(null);
      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to create transaction');
      }

      await fetchTransactions();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      throw err;
    }
  }, [fetchTransactions]);

  const updateTransaction = useCallback(async (id: string, data: Record<string, unknown>) => {
    try {
      setError(null);
      const response = await fetch('/api/transactions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...data }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to update transaction');
      }

      await fetchTransactions();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      throw err;
    }
  }, [fetchTransactions]);

  const deleteTransaction = useCallback(async (id: string) => {
    try {
      setError(null);
      const response = await fetch(`/api/transactions?id=${id}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to delete transaction');
      }

      await fetchTransactions();
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      throw err;
    }
  }, [fetchTransactions]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  return {
    transactions,
    loading,
    error,
    summary,
    fetchTransactions,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  };
}
