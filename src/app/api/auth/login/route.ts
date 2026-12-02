import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  getUserById,
  normalizeUserId,
  PERSISTENT_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from '@/lib/auth';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabase';
import { getUserStore } from '@/lib/mock-data';

const FUNNY_LOGIN_ERRORS = [
  'Ops, essa senha caiu fora da quadra! A peteca não passou.',
  'Senha errada! Nem a árvore do saldo deixou essa passar.',
  'Errou a senha! Tá tentando espiar o saldo escondido, é?',
  'Cofre trancado! Essa senha não abre nem cofrinho de barro.',
  'Quase lá! Respira fundo, lembra da senha e tenta de novo.',
];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const rememberMe = Boolean(body?.rememberMe);

    const uid = normalizeUserId(username);
    const user = uid ? getUserById(uid) : null;

    let valid = false;
    if (uid && user) {
      let storedHash: string | null | undefined = null;
      if (!isSupabaseConfigured()) {
        storedHash = getUserStore(uid).passwordHash ?? null;
      } else {
        try {
          const supabase = createServerClient();
          const { data } = await supabase
            .from('app_settings')
            .select('password_hash')
            .eq('user_id', uid)
            .maybeSingle();
          storedHash = data?.password_hash ?? null;
        } catch {
          storedHash = null;
        }
      }
      valid = await verifyPassword(password, storedHash, uid);
    }

    if (!valid || !user) {
      const message =
        FUNNY_LOGIN_ERRORS[Math.floor(Math.random() * FUNNY_LOGIN_ERRORS.length)];
      return NextResponse.json({ error: message }, { status: 401 });
    }

    const token = await createSessionToken(user.id, rememberMe);
    const response = NextResponse.json({ user, rememberMe });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      ...(rememberMe ? { maxAge: PERSISTENT_SESSION_TTL_SECONDS } : {}),
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: 'Erro ao realizar login.' },
      { status: 400 }
    );
  }
}
