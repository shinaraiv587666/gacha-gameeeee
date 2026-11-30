import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnv(viteKey: string, nextKey: string): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromVite = metaEnv?.[viteKey]?.trim();
  if (fromVite) return fromVite;
  const fromNext = metaEnv?.[nextKey]?.trim();
  if (fromNext) return fromNext;
  return '';
}

export function isSupabaseConfigured(): boolean {
  const url = readEnv('VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = readEnv(
    'VITE_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
  return Boolean(url && anonKey && url.startsWith('http'));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    const url = readEnv('VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
    const anonKey = readEnv(
      'VITE_SUPABASE_ANON_KEY',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY'
    );
    cachedClient = createClient(url, anonKey, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return cachedClient;
}
