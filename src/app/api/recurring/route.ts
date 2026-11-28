import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import { processRecurringForUser, syncAndMaterializeRecurring } from '@/lib/recurring';
import { RecurringTemplate } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await syncAndMaterializeRecurring(user.id);

    if (!isSupabaseConfigured()) {
      return NextResponse.json(getUserStore(user.id).recurringTemplates);
    }

    const supabase = createServerClient();
    const { data: templates, error } = await supabase
      .from('recurring_templates')
      .select('*, category:categories(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      (templates || []).map((t) => ({ ...t, amount: Number(t.amount) }))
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

    if (body._action === 'process') {
      return processRecurringForUser(user.id);
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const cat = store.categories.find((c) => c.id === body.category_id);
      const newTpl: RecurringTemplate = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: body.type,
        amount: Number(body.amount),
        description: body.description,
        category_id: body.category_id || '',
        category: cat,
        recurrence_interval: body.recurrence_interval || 'monthly',
        recurrence_day: body.recurrence_day || null,
        next_date: body.next_date || new Date().toISOString().split('T')[0],
        is_active: true,
      };
      store.recurringTemplates.push(newTpl);
      saveUserStores();
      return NextResponse.json(newTpl, { status: 201 });
    }

    const supabase = createServerClient();
    const { data: template, error: templateError } = await supabase
      .from('recurring_templates')
      .insert({
        user_id: user.id,
        type: body.type,
        amount: body.amount,
        description: body.description,
        category_id: body.category_id || null,
        recurrence_interval: body.recurrence_interval,
        next_date: body.next_date || new Date().toISOString().split('T')[0],
        is_active: true,
      })
      .select('*, category:categories(*)')
      .single();

    if (templateError) {
      return NextResponse.json(
        { error: templateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json(template, { status: 201 });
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
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'Template id is required' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.recurringTemplates.findIndex((t) => t.id === id);
      if (idx !== -1) {
        store.recurringTemplates[idx] = { ...store.recurringTemplates[idx], ...updates };
        saveUserStores();
        return NextResponse.json(store.recurringTemplates[idx]);
      }
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const supabase = createServerClient();
    const { data: template, error } = await supabase
      .from('recurring_templates')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*, category:categories(*)')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(template);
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
        { error: 'Template id is required' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.recurringTemplates.findIndex((t) => t.id === id);
      if (idx !== -1) {
        store.recurringTemplates[idx].is_active = false;
        saveUserStores();
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('recurring_templates')
      .update({ is_active: false })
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
