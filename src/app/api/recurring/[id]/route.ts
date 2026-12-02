import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import { deleteRecurringSeries } from '@/lib/recurring';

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
    if (typeof body.description === 'string' && body.description.trim()) {
      updates.description = body.description.trim();
    }
    if (body.amount !== undefined && Number(body.amount) > 0) {
      updates.amount = Number(body.amount);
    }
    if (body.recurrence_interval) {
      updates.recurrence_interval = body.recurrence_interval;
    }
    if (body.recurrence_day !== undefined) {
      updates.recurrence_day = body.recurrence_day
        ? Math.min(31, Math.max(1, Number(body.recurrence_day)))
        : null;
    }
    if (body.category_id !== undefined) {
      updates.category_id = body.category_id || null;
    }
    if (body.wallet_id !== undefined) {
      updates.wallet_id = body.wallet_id || null;
    }
    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active;
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.recurringTemplates.findIndex((t) => t.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Template not found' }, { status: 404 });
      }
      const next = { ...store.recurringTemplates[idx], ...updates };
      if (updates.category_id !== undefined) {
        next.category = store.categories.find((c) => c.id === next.category_id);
      }
      store.recurringTemplates[idx] = next;
      saveUserStores();
      return NextResponse.json(store.recurringTemplates[idx]);
    }

    const supabase = createServerClient();
    const { data: template, error } = await supabase
      .from('recurring_templates')
      .update(updates)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select('*, category:categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ...template, amount: Number(template.amount) });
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

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope');

    if (scope === 'all') {
      await deleteRecurringSeries(user.id, { templateId: params.id });
      return NextResponse.json({ success: true });
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      store.recurringTemplates = store.recurringTemplates.filter(
        (t) => t.id !== params.id
      );
      saveUserStores();
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('recurring_templates')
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
