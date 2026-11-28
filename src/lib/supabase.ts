import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from './mock-data';

export { isSupabaseConfigured };

let browserClient: SupabaseClient | null = null;

function normalizeSupabaseUrl(rawUrl: string | undefined): string {
  const url = (rawUrl || 'https://placeholder.supabase.co').trim();
  return url.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

export function getSupabaseClient(): SupabaseClient {
  const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

  if (typeof window === 'undefined') {
    return createClient(supabaseUrl, supabaseAnonKey);
  }

  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey);
  }

  return browserClient;
}

export function createServerClient(): SupabaseClient {
  const supabaseUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'placeholder-key';

  return createClient(supabaseUrl, serviceKey);
}
