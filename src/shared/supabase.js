import { createClient } from '@supabase/supabase-js';

const config = typeof window === 'undefined' ? null : window.VYROBET_SUPABASE_CONFIG;

const supabaseClient = config?.url && config?.anonKey
  ? createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  : null;

export default supabaseClient;
