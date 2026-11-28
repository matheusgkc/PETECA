import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getSessionUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ goal: getUserStore(user.id).treeGoal });
  }

  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('app_settings')
      .select('tree_goal')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ goal: Number(data?.tree_goal ?? 15000) });
  } catch {
    return NextResponse.json({ goal: 15000 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = Number(body?.goal);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return NextResponse.json(
        { error: 'A meta deve ser um valor maior que zero.' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      store.treeGoal = parsed;
      saveUserStores();
      return NextResponse.json({ goal: store.treeGoal });
    }

    const supabase = createServerClient();
    const { data, error } = await supabase
      .from('app_settings')
      .upsert(
        {
          user_id: user.id,
          tree_goal: parsed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('tree_goal')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ goal: Number(data.tree_goal) });
  } catch {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }
}
