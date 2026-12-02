import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import { deleteRecurringSeries, getBrazilTodayDate } from '@/lib/recurring';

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

    const todayStr = getBrazilTodayDate();

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.recurringTemplates.findIndex((t) => t.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Template not found' }, { status: 404 });
      }
      const prevTpl = store.recurringTemplates[idx];
      const next = { ...prevTpl, ...updates };
      if (updates.category_id !== undefined) {
        next.category = store.categories.find((c) => c.id === next.category_id);
      }
      store.recurringTemplates[idx] = next;

      // Propagate template edits (name, amount, interval, etc.) to recurring transactions
      const prevDescLower = prevTpl.description.trim().toLowerCase();
      for (const tx of store.transactions) {
        if (
          tx.is_recurring &&
          tx.type === prevTpl.type &&
          tx.description.trim().toLowerCase() === prevDescLower
        ) {
          if (typeof updates.description === 'string') {
            tx.description = updates.description;
          }
          if (tx.is_paid === false || tx.date >= todayStr) {
            if (typeof updates.amount === 'number') tx.amount = updates.amount;
            if (updates.recurrence_interval) {
              tx.recurrence_interval =
                updates.recurrence_interval as typeof tx.recurrence_interval;
            }
            if (updates.recurrence_day !== undefined) {
              tx.recurrence_day = updates.recurrence_day as number | null;
            }
            if (updates.category_id !== undefined) {
              tx.category_id = (updates.category_id as string) || '';
              tx.category = store.categories.find((c) => c.id === tx.category_id);
            }
            if (updates.wallet_id !== undefined) {
              tx.wallet_id = (updates.wallet_id as string) || null;
            }
          }
          tx.updated_at = new Date().toISOString();
        }
      }

      saveUserStores();
      return NextResponse.json(store.recurringTemplates[idx]);
    }

    const supabase = createServerClient();
    const { data: prevTpl } = await supabase
      .from('recurring_templates')
      .select('id, type, description, recurrence_interval')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .maybeSingle();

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

    if (prevTpl) {
      const oldDesc = prevTpl.description.trim();

      // Always propagate renamed description to matching recurring transactions so it shows in Extrato/Home
      if (typeof updates.description === 'string' && updates.description !== oldDesc) {
        await supabase
          .from('transactions')
          .update({
            description: updates.description,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', user.id)
          .eq('is_recurring', true)
          .eq('type', prevTpl.type)
          .ilike('description', oldDesc);
      }

      // Propagate amount/interval/day/category/wallet to unpaid or future occurrences
      const futureTxUpdates: Record<string, unknown> = {};
      if (typeof updates.amount === 'number') futureTxUpdates.amount = updates.amount;
      if (updates.recurrence_interval) {
        futureTxUpdates.recurrence_interval = updates.recurrence_interval;
      }
      if (updates.recurrence_day !== undefined) {
        futureTxUpdates.recurrence_day = updates.recurrence_day;
      }
      if (updates.category_id !== undefined) futureTxUpdates.category_id = updates.category_id;
      if (updates.wallet_id !== undefined) futureTxUpdates.wallet_id = updates.wallet_id;

      if (Object.keys(futureTxUpdates).length > 0) {
        const targetDesc =
          typeof updates.description === 'string' ? updates.description : oldDesc;
        await supabase
          .from('transactions')
          .update({
            ...futureTxUpdates,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', user.id)
          .eq('is_recurring', true)
          .eq('type', prevTpl.type)
          .ilike('description', targetDesc)
          .or(`is_paid.eq.false,date.gte.${todayStr}`);
      }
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
