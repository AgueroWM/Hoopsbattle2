import { supabase } from './supabase';

/* ------------------------------------------------------------------
   MODE ESSAI — pour tout essayer sans compte et sans rien casser.
   - en développement seulement : s'active avec ?essai dans l'adresse
   - ne concerne QUE cet appareil : le site y montre les vraies données de l'édition (lues, jamais écrites),
     et tout ce qu'on fait (espace organisation, console de match, concours de dunk) reste dans ce navigateur
   - rien n'est jamais envoyé à la base ; un bandeau le rappelle en permanence
------------------------------------------------------------------- */

const KEY = 'hb_essai';

/** Site en ligne : le mode essai n'existe plus (seulement en développement, pour tester la console sans base).
 *  Un ancien réglage resté sur un téléphone est effacé au chargement. */
const OUVERT = import.meta.env.DEV;
if (!OUVERT && typeof localStorage !== 'undefined') {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem('hb_essai_role');
  } catch {
    /* rien */
  }
}

export function essai(): boolean {
  if (!OUVERT) return false;
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function enterEssai(to?: string) {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* navigation privée stricte : le mode essai reste indisponible */
  }
  if (to) location.href = to;
}

export function leaveEssai() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* rien */
  }
  const u = new URL(location.href);
  u.searchParams.delete('essai');
  location.href = u.pathname + u.search;
}

/** Vraie base branchée ET pas en mode essai : les écritures partent dans Supabase. */
export const live = () => !!supabase && !essai();

// ?essai dans l'adresse : on active (avant le premier chargement des données)
if (OUVERT && typeof location !== 'undefined' && new URLSearchParams(location.search).has('essai')) {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* rien */
  }
}
