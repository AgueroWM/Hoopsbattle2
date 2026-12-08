import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// La base de l'Édition III. Ces deux valeurs sont PUBLIQUES (elles finissent de toute façon dans le site) :
// les écrire ici évite un site en mode démo si l'hébergeur n'a pas les variables d'environnement.
// Les droits restent ceux du public ; le staff doit se connecter. Ne jamais mettre ici une clé secrète.
const BASE_URL = 'https://lsphxcjnrfthklwxfdkp.supabase.co';
const BASE_KEY = 'sb_publishable_ZJ5_KT1bNDgCVBtFQsGicg_mSX62TWE';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || BASE_URL;
// Nouveau format de clé Supabase (« publishable », sb_publishable_…) ou ancien (« anon »). Les deux sont publiques.
const key = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined) || BASE_KEY;

/** null quand le site tourne en mode démo (pas de variables d'environnement). */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { realtime: { params: { eventsPerSecond: 20 } } }) : null;

// Le flux public et son cache gardent les mêmes droits, même sur le téléphone d’un organisateur.
export const publicData = url && key ? createClient(url, key, {
  auth: { storageKey: 'hoops-public-reader', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}) : null;

export const isLive = () => supabase !== null;
/** pour les envois directs (XHR avec progression) */
export const SUPABASE_URL: string = url;
export const SUPABASE_KEY: string = key;
