/** Environment-based configuration (EXPO_PUBLIC_* are inlined at bundle time). No secrets here: the anon key is public by design. */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Netlify site origin that serves /api/auth/* functions. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && API_URL);
export const ADMIN_EMAILS = ['infsmvu@gmail.com'];
export const isAdminEmail = (e = '') => ADMIN_EMAILS.includes(String(e).trim().toLowerCase());
