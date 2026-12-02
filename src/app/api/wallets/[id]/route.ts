import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
    if (body.kind) updates.kind = body.kind;
    if (body.color) updates.color = body.color;
    if (body.initial_balance !== undefined) {
      updates.initial_balance = Number(body.initial_balance) || 0;
    }
    if (body.closing_day !== undefined) {
      updates.closing_day = body.closing_day ? Number(body.closing_day) : null;
    }
    if (body.due_day !== undefined) {
      updates.due_day = body.due_day ? Number(body.due_day) : null;
    }
    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active;
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.wallets.findIndex((w) => w.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Wallet not found' }, { status: 404 });
      }
      store.wallets[idx] = { ...store.wallets[idx], ...updates };
      saveUserStores();
      return NextResponse.json(store.wallets[idx]);
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('wallets')
      .update(updates)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ...data,
      initial_balance: Number(data.initial_balance ?? 0),
    });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.wallets.findIndex((w) => w.id === params.id);
      if (idx !== -1) {
        store.wallets.splice(idx, 1);
        store.transactions.forEach((tx) => {
          if (tx.wallet_id === params.id) {
            tx.wallet_id = null;
            tx.wallet = undefined;
          }
        });
        saveUserStores();
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('wallets')
      .delete()
      .eq('id', params.id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
