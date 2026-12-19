import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const rawAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabaseUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
const supabaseAnonKey = typeof rawAnonKey === 'string' ? rawAnonKey.trim() : '';

function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let client = null;
let configError = null;

if (!supabaseUrl || !supabaseAnonKey) {
  const missing = [];
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey) {
    missing.push('VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY)');
  }
  configError = `Missing Supabase environment variable(s): ${missing.join(', ')}.`;
} else if (!isValidHttpUrl(supabaseUrl)) {
  configError = `Invalid VITE_SUPABASE_URL: "${supabaseUrl}". Expected a full http:// or https:// URL.`;
} else {
  try {
    client = createClient(supabaseUrl, supabaseAnonKey);
  } catch (err) {
    configError = `Failed to initialize Supabase client: ${err?.message || String(err)}`;
  }
}

if (configError) {
  console.warn(`[SkillSync] ${configError}`);
}

export const supabase = client;
export const isSupabaseConfigured = Boolean(client);
export const supabaseConfigError = configError;

/**
 * Safely checks the current Supabase auth session without throwing when
 * Supabase is unconfigured or unavailable.
 */
export async function getSafeSession() {
  if (!isSupabaseConfigured || !supabase?.auth) {
    return { session: null, error: null, configured: false };
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.error('[SkillSync] Supabase session error:', error.message);
      return { session: null, error, configured: true };
    }
    return { session: data?.session ?? null, error: null, configured: true };
  } catch (err) {
    console.error('[SkillSync] Failed to check Supabase session:', err);
    return { session: null, error: err, configured: true };
  }
}
