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
    const delta =
      body?.delta !== undefined && Number.isFinite(Number(body.delta))
        ? Number(body.delta)
        : null;

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const idx = store.savingsGoals.findIndex((g) => g.id === params.id);
      if (idx === -1) {
        return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
      }
      const prev = store.savingsGoals[idx];
      const nextCurrent =
        delta !== null
          ? Math.max(0, Number(prev.current_amount) + delta)
          : body.current_amount !== undefined
            ? Math.max(0, Number(body.current_amount) || 0)
            : prev.current_amount;

      store.savingsGoals[idx] = {
        ...prev,
        ...(typeof body.name === 'string' && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(body.target_amount !== undefined && Number(body.target_amount) > 0
          ? { target_amount: Number(body.target_amount) }
          : {}),
        ...(body.color ? { color: body.color } : {}),
        ...(body.icon ? { icon: body.icon } : {}),
        current_amount: nextCurrent,
        updated_at: new Date().toISOString(),
      };
      saveUserStores();
      return NextResponse.json(store.savingsGoals[idx]);
    }

    const supabase = createServerClient();
    const { data: prev } = await supabase
      .from('savings_goals')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!prev) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.name === 'string' && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (body.target_amount !== undefined && Number(body.target_amount) > 0) {
      updates.target_amount = Number(body.target_amount);
    }
    if (body.color) updates.color = body.color;
    if (body.icon) updates.icon = body.icon;
    if (delta !== null) {
      updates.current_amount = Math.max(0, Number(prev.current_amount) + delta);
    } else if (body.current_amount !== undefined) {
      updates.current_amount = Math.max(0, Number(body.current_amount) || 0);
    }

    const { data, error } = await supabase
      .from('savings_goals')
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
      target_amount: Number(data.target_amount),
      current_amount: Number(data.current_amount),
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
      const idx = store.savingsGoals.findIndex((g) => g.id === params.id);
      if (idx !== -1) {
        store.savingsGoals.splice(idx, 1);
        saveUserStores();
      }
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('savings_goals')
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
