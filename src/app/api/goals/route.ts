import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';
import type { SavingsGoal } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(getUserStore(user.id).savingsGoals);
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('savings_goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json([]);
    }

    return NextResponse.json(
      (data || []).map((g) => ({
        ...g,
        target_amount: Number(g.target_amount),
        current_amount: Number(g.current_amount),
      }))
    );
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const target_amount = Number(body?.target_amount);
    const current_amount = Math.max(0, Number(body?.current_amount ?? 0) || 0);

    if (!name || !Number.isFinite(target_amount) || target_amount <= 0) {
      return NextResponse.json(
        { error: 'Nome e valor objetivo positivo são obrigatórios' },
        { status: 400 }
      );
    }

    const color = body?.color || '#5F7A3A';
    const icon = body?.icon || 'sprout';

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const now = new Date().toISOString();
      if (store.savingsGoals.length > 0) {
        const updated: SavingsGoal = {
          ...store.savingsGoals[0],
          name,
          target_amount,
          current_amount,
          color,
          icon,
          updated_at: now,
        };
        store.savingsGoals = [updated];
        saveUserStores();
        return NextResponse.json(updated, { status: 201 });
      }
      const created: SavingsGoal = {
        id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        target_amount,
        current_amount,
        color,
        icon,
        created_at: now,
        updated_at: now,
      };
      store.savingsGoals = [created];
      saveUserStores();
      return NextResponse.json(created, { status: 201 });
    }

    const supabase = createServerClient();
    const { data: existingList } = await supabase
      .from('savings_goals')
      .select('id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    let data;
    let error;

    if (existingList && existingList.length > 0) {
      const primaryId = existingList[0].id;
      const updateRes = await supabase
        .from('savings_goals')
        .update({
          name,
          target_amount,
          current_amount,
          color,
          icon,
          updated_at: new Date().toISOString(),
        })
        .eq('id', primaryId)
        .eq('user_id', user.id)
        .select()
        .single();
      data = updateRes.data;
      error = updateRes.error;

      // Enforce single caixinha: clean up any extra rows if they exist
      if (!error && existingList.length > 1) {
        const extraIds = existingList.slice(1).map((r) => r.id);
        await supabase
          .from('savings_goals')
          .delete()
          .in('id', extraIds)
          .eq('user_id', user.id);
      }
    } else {
      const insertRes = await supabase
        .from('savings_goals')
        .insert({
          user_id: user.id,
          name,
          target_amount,
          current_amount,
          color,
          icon,
        })
        .select()
        .single();
      data = insertRes.data;
      error = insertRes.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        ...data,
        target_amount: Number(data.target_amount),
        current_amount: Number(data.current_amount),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
