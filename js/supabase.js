// ─────────────────────────────────────────────────────────────────────────────
//  GEOSOC UCC — Supabase Client
//  Replace the two constants below with your project credentials.
//  Find them at: supabase.com → your project → Settings → API
// ─────────────────────────────────────────────────────────────────────────────

const SUPABASE_URL  = 'https://xfvoneyyjbvsoxpcyiqv.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhmdm9uZXl5amJ2c294cGN5aXF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY0OTgwNTcsImV4cCI6MjA4MjA3NDA1N30.uJt0RMcqunRuKjRBtwyh85hVoFgtrYaE6l6oEUrTMIA';

// Creates a shared `sb` client used by every page
const { createClient } = supabase;
const sb = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  }
});

function getSupabaseAuthRedirectUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}
