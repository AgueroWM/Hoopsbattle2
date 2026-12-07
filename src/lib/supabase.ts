import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Nouveau format de clé Supabase (« publishable », sb_publishable_…) ou ancien (« anon »). Les deux sont publiques.
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** null quand le site tourne en mode démo (pas de variables d'environnement). */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { realtime: { params: { eventsPerSecond: 20 } } }) : null;

// Le flux public et son cache gardent les mêmes droits, même sur le téléphone d’un organisateur.
export const publicData = url && key ? createClient(url, key, {
  auth: { storageKey: 'hoops-public-reader', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}) : null;

export const isLive = () => supabase !== null;
