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

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.categories.findIndex((c) => c.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Category not found' }, { status: 404 });
      }
      store.categories[idx] = { ...store.categories[idx], ...body };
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
      .update(body)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(category);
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
