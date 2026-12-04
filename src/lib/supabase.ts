import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let recoveryActive =
  typeof window !== 'undefined' &&
  (window.location.hash.includes('type=recovery') ||
    window.location.search.includes('type=recovery') ||
    window.location.search.includes('reset=1'));

export function isPasswordRecoveryActive(): boolean {
  return recoveryActive;
}

export function clearPasswordRecoveryFlag(): void {
  recoveryActive = false;
}

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

if (supabase) {
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      recoveryActive = true;
    }
  });
}
