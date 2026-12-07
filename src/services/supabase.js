import { createClient } from '@supabase/supabase-js'

// Shared Supabase client. Keys come from .env (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY);
// see .env.example. Null when they're missing, so the app still runs on local data only.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && key ? createClient(url, key) : null
