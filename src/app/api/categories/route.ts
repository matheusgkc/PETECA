import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

function normalizeMonthlyLimit(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(getUserStore(user.id).categories);
    }

    const supabase = createServerClient();
    const { data: categories, error } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', user.id)
      .order('type')
      .order('name');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      (categories || []).map((c) => ({
        ...c,
        monthly_limit:
          c.monthly_limit !== null && c.monthly_limit !== undefined
            ? Number(c.monthly_limit)
            : null,
      }))
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const cleanName = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!cleanName) {
      return NextResponse.json({ error: 'Nome da categoria é obrigatório' }, { status: 400 });
    }
    const cleanType = body?.type === 'income' ? 'income' : 'expense';
    const monthlyLimit =
      cleanType === 'income' ? null : normalizeMonthlyLimit(body.monthly_limit);

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const newCat = {
        id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        icon: typeof body.icon === 'string' && body.icon ? body.icon : 'tag',
        color: typeof body.color === 'string' && body.color ? body.color : '#5F7A3A',
        type: cleanType as 'income' | 'expense',
        monthly_limit: monthlyLimit,
      };
      store.categories.push(newCat);
      saveUserStores();
      return NextResponse.json(newCat, { status: 201 });
    }

    const supabase = createServerClient();
    const payload: Record<string, unknown> = {
      name: cleanName,
      icon: typeof body.icon === 'string' && body.icon ? body.icon : 'tag',
      color: typeof body.color === 'string' && body.color ? body.color : '#5F7A3A',
      type: cleanType,
      user_id: user.id,
      monthly_limit: monthlyLimit,
    };

    const { data: category, error } = await supabase
      .from('categories')
      .insert(payload)
      .select()
      .single();

    if (error) {
      // Fallback if monthly_limit column is not yet added in Supabase
      if (error.message.toLowerCase().includes('monthly_limit')) {
        delete payload.monthly_limit;
        const retry = await supabase
          .from('categories')
          .insert(payload)
          .select()
          .single();
        if (retry.error) {
          return NextResponse.json({ error: retry.error.message }, { status: 500 });
        }
        return NextResponse.json(retry.data, { status: 201 });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        ...category,
        monthly_limit:
          category.monthly_limit !== null && category.monthly_limit !== undefined
            ? Number(category.monthly_limit)
            : null,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const id = typeof body?.id === 'string' ? body.id : '';

    if (!id) {
      return NextResponse.json(
        { error: 'Category id is required' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
    if (typeof body.icon === 'string' && body.icon.trim()) updates.icon = body.icon.trim();
    if (typeof body.color === 'string' && body.color.trim()) updates.color = body.color.trim();
    if (body.type === 'income' || body.type === 'expense') updates.type = body.type;
    if ('monthly_limit' in body) {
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
      const idx = store.categories.findIndex((c) => c.id === id);
      if (idx !== -1) {
        store.categories[idx] = { ...store.categories[idx], ...updates };
        store.transactions.forEach((tx) => {
          if (tx.category_id === id) {
            tx.category = store.categories[idx];
          }
        });
        saveUserStores();
        return NextResponse.json(store.categories[idx]);
      }
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const supabase = createServerClient();
    const { data: category, error } = await supabase
      .from('categories')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      if (error.message.toLowerCase().includes('monthly_limit')) {
        delete updates.monthly_limit;
        const retry = await supabase
          .from('categories')
          .update(updates)
          .eq('id', id)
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
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Category id is required' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.categories.findIndex((c) => c.id === id);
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
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
