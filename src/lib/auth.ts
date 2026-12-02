export type UserId = 'matheus' | 'julia';

export interface AppUser {
  id: UserId;
  username: string;
  displayName: string;
}

interface AccountRecord extends AppUser {
  password: string;
}

const ACCOUNTS: Record<UserId, AccountRecord> = {
  matheus: {
    id: 'matheus',
    username: 'matheus',
    displayName: 'Matheus',
    password: '1234',
  },
  julia: {
    id: 'julia',
    username: 'julia',
    displayName: 'Julia',
    password: '1234',
  },
};

export const SESSION_COOKIE_NAME = 'peteca_session';
export const PERSISTENT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days
export const EPHEMERAL_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function getSessionSecret(): string {
  return process.env.API_SECRET_KEY && process.env.API_SECRET_KEY !== 'your_api_secret_key'
    ? process.env.API_SECRET_KEY
    : 'peteca-nature-session-secret-2026';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = existingSalt
    ? null
    : globalThis.crypto.getRandomValues(new Uint8Array(12));
  const salt = existingSalt || toHex(saltBytes!);
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return `${salt}:${toHex(new Uint8Array(digest))}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
  userId: UserId
): Promise<boolean> {
  if (!storedHash || !storedHash.includes(':')) {
    return ACCOUNTS[userId].password === password;
  }
  const [salt] = storedHash.split(':');
  const candidate = await hashPassword(password, salt);
  if (candidate.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}

async function signPayload(payloadB64: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(getSessionSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  return toBase64Url(new Uint8Array(sig));
}

export function normalizeUserId(raw: unknown): UserId | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'matheus' || clean === 'julia') return clean;
  return null;
}

export function getUserById(id: string | null | undefined): AppUser | null {
  const uid = normalizeUserId(id);
  if (!uid) return null;
  const { password: _, ...user } = ACCOUNTS[uid];
  return user;
}

export function authenticateUser(username: string, password: string): AppUser | null {
  const uid = normalizeUserId(username);
  if (!uid) return null;
  const account = ACCOUNTS[uid];
  if (account.password !== password) return null;
  const { password: _, ...user } = account;
  return user;
}

export async function createSessionToken(
  userId: UserId,
  rememberMe: boolean = true
): Promise<string> {
  const ttl = rememberMe
    ? PERSISTENT_SESSION_TTL_SECONDS
    : EPHEMERAL_SESSION_TTL_SECONDS;
  const payload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + ttl,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigB64 = await signPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<AppUser | null> {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const expectedSig = await signPayload(payloadB64);
    if (expectedSig.length !== sigB64.length) return null;

    let diff = 0;
    for (let i = 0; i < expectedSig.length; i++) {
      diff |= expectedSig.charCodeAt(i) ^ sigB64.charCodeAt(i);
    }
    if (diff !== 0) return null;

    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as {
      uid?: string;
      exp?: number;
    };

    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return getUserById(decoded.uid);
  } catch {
    return null;
  }
}

export function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionUserFromRequest(request: Request): Promise<AppUser | null> {
  const cookieHeader = request.headers.get('cookie');
  const token = parseCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  return verifySessionToken(token);
}
