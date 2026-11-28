import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateUser,
  createSessionToken,
  PERSISTENT_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
} from '@/lib/auth';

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

    const user = authenticateUser(username, password);
    if (!user) {
      const message =
        FUNNY_LOGIN_ERRORS[Math.floor(Math.random() * FUNNY_LOGIN_ERRORS.length)];
      return NextResponse.json(
        { error: message },
        { status: 401 }
      );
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
