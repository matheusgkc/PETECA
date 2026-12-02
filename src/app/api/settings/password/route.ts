import { NextRequest, NextResponse } from 'next/server';
import {
  getSessionUserFromRequest,
  hashPassword,
  verifyPassword,
} from '@/lib/auth';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getUserStore, saveUserStores } from '@/lib/mock-data';

export async function PUT(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body?.newPassword === 'string' ? body.newPassword.trim() : '';

    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: 'A nova senha deve ter pelo menos 4 caracteres.' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getUserStore(user.id);
      const valid = await verifyPassword(
        currentPassword,
        store.passwordHash ?? null,
        user.id
      );
      if (!valid) {
        return NextResponse.json(
          { error: 'Senha atual incorreta.' },
          { status: 400 }
        );
      }
      store.passwordHash = await hashPassword(newPassword);
      saveUserStores();
      return NextResponse.json({ success: true });
    }

    const supabase = createServerClient();
    const { data: settings } = await supabase
      .from('app_settings')
      .select('password_hash, tree_goal')
      .eq('user_id', user.id)
      .maybeSingle();

    const valid = await verifyPassword(
      currentPassword,
      settings?.password_hash ?? null,
      user.id
    );
    if (!valid) {
      return NextResponse.json(
        { error: 'Senha atual incorreta.' },
        { status: 400 }
      );
    }

    const nextHash = await hashPassword(newPassword);
    const { error } = await supabase
      .from('app_settings')
      .upsert(
        {
          user_id: user.id,
          tree_goal: settings?.tree_goal ?? 15000,
          password_hash: nextHash,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: 'Erro ao atualizar senha.' },
      { status: 500 }
    );
  }
}
