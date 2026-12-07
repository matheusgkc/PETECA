import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { normalizeUserId, timingSafeEqualStrings } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import { Transaction } from '@/lib/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-api-key, Authorization',
};

function parseAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    let cleaned = raw.replace(/[^\d.,-]/g, '').trim();
    if (!cleaned) return null;
    if (cleaned.includes(',') && cleaned.includes('.')) {
      if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
        cleaned = cleaned.replace(/\./g, '').replace(',', '.');
      } else {
        cleaned = cleaned.replace(/,/g, '');
      }
    } else if (cleaned.includes(',')) {
      cleaned = cleaned.replace(',', '.');
    }
    const parsed = parseFloat(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { amount: rawAmount, merchant: rawMerchant, date, time, api_key, notes, user: rawUser } = body;
    const { searchParams } = new URL(request.url);
    const targetUserId = normalizeUserId(rawUser || searchParams.get('user')) ?? 'matheus';

    const headerKey =
      request.headers.get('x-api-key') ||
      request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    const providedKey = api_key || headerKey;
    const expectedKey = process.env.API_SECRET_KEY || 'your_api_secret_key';

    // Allow in dev mode if expectedKey is default or matched
    if (
      expectedKey !== 'your_api_secret_key' &&
      (typeof providedKey !== 'string' || !timingSafeEqualStrings(providedKey, expectedKey))
    ) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: corsHeaders }
      );
    }

    const amount = parseAmount(rawAmount);
    const merchant = typeof rawMerchant === 'string' ? rawMerchant.trim() : '';

    if (!amount || !merchant) {
      return NextResponse.json(
        { error: 'amount (positive number) and merchant are required' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Brazil/Sao_Paulo local date/time
    const now = new Date();
    const brDate =
      date ||
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
      }).format(now);
    const brTime =
      time ||
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(now);

    if (!isSupabaseConfigured()) {
      const store = getUserStore(targetUserId);
      let category_id = 'cat-1'; // Default: Alimentação
      let auto_categorized = false;

      // 1. Lookup in merchant_categories
      const mc = store.merchantCategories.find(
        (m) => m.merchant_name.toLowerCase() === merchant.toLowerCase()
      );
      if (mc) {
        category_id = mc.category_id;
        mc.usage_count++;
        auto_categorized = true;
      } else {
        // 2. Lookup in previous transactions
        const prevTx = store.transactions.find(
          (t) => (t.merchant || '').toLowerCase() === merchant.toLowerCase()
        );
        if (prevTx) {
          category_id = prevTx.category_id;
          auto_categorized = true;
        } else {
          // Default to Compras or Alimentação
          const defaultCat = store.categories.find((c) => c.name === 'Compras') || store.categories[0];
          category_id = defaultCat ? defaultCat.id : 'cat-1';
        }
        store.merchantCategories.push({
          id: `mc-${Date.now()}`,
          merchant_name: merchant,
          category_id,
          usage_count: 1,
        });
      }

      const defaultCard =
        store.wallets.find((w) => w.kind === 'credit_card' && w.is_active !== false) ||
        store.wallets.find((w) => w.is_active !== false);
      const cat = store.categories.find((c) => c.id === category_id);
      const newTx: Transaction = {
        id: `tx-apple-${Date.now()}`,
        user_id: targetUserId,
        type: 'expense',
        amount,
        description: merchant,
        merchant,
        category_id,
        category: cat,
        wallet_id: defaultCard?.id ?? null,
        wallet: defaultCard,
        date: brDate,
        time: brTime,
        is_fixed: false,
        is_recurring: false,
        recurrence_interval: null,
        recurrence_day: null,
        needs_review: !auto_categorized,
        source: 'apple_pay',
        notes: notes || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      store.transactions.unshift(newTx);
      saveUserStores();

      return NextResponse.json(
        {
          success: true,
          user: targetUserId,
          transaction: newTx,
          auto_categorized,
        },
        { headers: corsHeaders }
      );
    }

    const supabase = createServerClient();
    let category_id: string | null = null;
    let auto_categorized = false;

    // 1. Look up merchant in merchant_categories
    const { data: merchantCategory } = await supabase
      .from('merchant_categories')
      .select('id, category_id, usage_count')
      .eq('user_id', targetUserId)
      .ilike('merchant_name', merchant)
      .order('usage_count', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (merchantCategory?.category_id) {
      category_id = merchantCategory.category_id;
      auto_categorized = true;
    } else {
      // 2. Fallback: check previous transactions
      const { data: prevTx } = await supabase
        .from('transactions')
        .select('category_id')
        .eq('user_id', targetUserId)
        .ilike('merchant', merchant)
        .not('category_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (prevTx?.category_id) {
        category_id = prevTx.category_id;
        auto_categorized = true;
      } else {
        const { data: defaultCategory } = await supabase
          .from('categories')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('name', 'Compras')
          .eq('type', 'expense')
          .limit(1)
          .maybeSingle();

        if (defaultCategory) {
          category_id = defaultCategory.id;
        }
      }
    }

    let wallet_id: string | null = null;
    try {
      const { data: cardWallet } = await supabase
        .from('wallets')
        .select('id')
        .eq('user_id', targetUserId)
        .eq('kind', 'credit_card')
        .neq('is_active', false)
        .limit(1)
        .maybeSingle();
      if (cardWallet?.id) {
        wallet_id = cardWallet.id;
      }
    } catch {
      wallet_id = null;
    }

    const insertPayload: Record<string, unknown> = {
      user_id: targetUserId,
      type: 'expense',
      amount,
      description: merchant,
      merchant,
      category_id,
      wallet_id,
      needs_review: !auto_categorized,
      date: brDate,
      time: brTime,
      source: 'apple_pay',
      notes: notes || null,
    };

    let { data: transaction, error } = await supabase
      .from('transactions')
      .insert(insertPayload)
      .select('*, category:categories(*)')
      .single();

    if (error && (error.message.includes('needs_review') || error.message.includes('wallet_id'))) {
      delete insertPayload.needs_review;
      delete insertPayload.wallet_id;
      const retry = await supabase
        .from('transactions')
        .insert(insertPayload)
        .select('*, category:categories(*)')
        .single();
      transaction = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500, headers: corsHeaders }
      );
    }

    // Upsert merchant_categories
    if (merchantCategory) {
      await supabase
        .from('merchant_categories')
        .update({
          usage_count: merchantCategory.usage_count + 1,
          category_id: category_id || merchantCategory.category_id,
        })
        .eq('id', merchantCategory.id)
        .eq('user_id', targetUserId);
    } else if (category_id) {
      await supabase.from('merchant_categories').insert({
        user_id: targetUserId,
        merchant_name: merchant,
        category_id,
        usage_count: 1,
      });
    }

    return NextResponse.json(
      {
        success: true,
        transaction: { ...transaction, amount: Number(transaction.amount) },
        auto_categorized,
      },
      { headers: corsHeaders }
    );
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
