import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

function normalizeMonthlyLimit(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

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
    if (typeof body?.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body?.icon === 'string' && body.icon.trim()) {
      updates.icon = body.icon.trim();
    }
    if (typeof body?.color === 'string' && body.color.trim()) {
      updates.color = body.color.trim();
    }
    if (body?.type === 'income' || body?.type === 'expense') {
      updates.type = body.type;
    }
    if ('monthly_limit' in (body || {})) {
      updates.monthly_limit =
        updates.type === 'income'
          ? null
          : normalizeMonthlyLimit(body.monthly_limit);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Nenhum campo válido para atualizar' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.categories.findIndex((c) => c.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Category not found' }, { status: 404 });
      }
      store.categories[idx] = { ...store.categories[idx], ...updates };
      store.transactions.forEach((tx) => {
        if (tx.category_id === params.id) {
          tx.category = store.categories[idx];
        }
      });
      saveUserStores();
      return NextResponse.json(store.categories[idx]);
    }

    const supabase = createServerClient();
    const { data: category, error } = await supabase
      .from('categories')
      .update(updates)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      if (error.message.toLowerCase().includes('monthly_limit')) {
        delete updates.monthly_limit;
        const retry = await supabase
          .from('categories')
          .update(updates)
          .eq('id', params.id)
          .eq('user_id', user.id)
          .select()
          .single();
        if (retry.error) {
          return NextResponse.json({ error: retry.error.message }, { status: 500 });
        }
        return NextResponse.json(retry.data);
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ...category,
      monthly_limit:
        category.monthly_limit !== null && category.monthly_limit !== undefined
          ? Number(category.monthly_limit)
          : null,
    });
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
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
      const idx = store.categories.findIndex((c) => c.id === params.id);
      if (idx !== -1) {
        store.categories.splice(idx, 1);
        saveUserStores();
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', params.id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
