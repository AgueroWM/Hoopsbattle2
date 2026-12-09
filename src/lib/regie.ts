import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { live } from './essai';
import { getLocal, setLocal } from './device';
import { formatOf, type DunkFormat } from './dunk';

/* ------------------------------------------------------------------
   Régie de l'écran géant : l'admin choisit ce que montre /ecran.
   - même navigateur (démo, ou admin + écran sur le même ordinateur) : BroadcastChannel
   - production : table `screen_state` (une seule ligne) + temps réel Supabase
     → un écran qui redémarre retrouve tout de suite le bon affichage.
------------------------------------------------------------------- */

export type RegieMode = 'auto' | 'message' | 'team' | 'partners' | 'pause' | 'noise' | 'dunk' | 'photos';

export interface RegieState {
  mode: RegieMode;
  title?: string;
  sub?: string;
  teamId?: number | null;
  /** mode « dunk » : l'écran sacre le vainqueur de la finale (entre deux passages) */
  champion?: boolean;
  /** bandeau défilant en bas, quel que soit le mode */
  ticker?: string;
  /** le direct YouTube du concours (identifiant), proposé sur les téléphones (/slam-dunk) */
  stream?: string;
  /** le format du concours de dunk (juges, tours, vote du public) : les téléphones s'y adaptent */
  dunk?: DunkFormat;
  at: number;
}

export const REGIE_IDLE: RegieState = { mode: 'auto', at: 0 };
const KEY = 'hb_regie';
const CH = 'hb-regie';

export const REGIE_MODES: { id: RegieMode; label: string; help: string }[] = [
  { id: 'auto', label: 'Automatique', help: 'L’écran suit le match tout seul : affiche, direct, résultat, MVP du public.' },
  { id: 'message', label: 'Annonce', help: 'Un message en très grand : « Mi-temps : tirage au sort du maillot », « Prochain match à 18 h »…' },
  { id: 'team', label: 'Équipe à l’honneur', help: 'La révélation d’une équipe : logo, nom, couleur. Idéal pour les entrées sur le terrain.' },
  { id: 'dunk', label: 'Slam dunk', help: 'Le concours de dunk : dunkeur, compte à rebours du vote, QR code, puis les notes des juges et du public.' },
  { id: 'photos', label: 'Photos du public', help: 'Les photos validées du public défilent en grand, avec le QR code pour envoyer la sienne.' },
  { id: 'noise', label: 'Faites du bruit', help: 'L’écran demande aux tribunes de faire du bruit et montre les 🔥 envoyés depuis les téléphones.' },
  { id: 'partners', label: 'Partenaires', help: 'Merci aux partenaires, en plein écran. Pour les temps morts et les pauses.' },
  { id: 'pause', label: 'Pause', help: 'Logo + QR code du site. Entre deux matchs ou en cas de retard.' },
];

let bc: BroadcastChannel | null = null;
const channel = () => (bc ??= typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CH) : null);

/** Le format du concours actuellement partagé (un envoi qui ne le précise pas le garde). */
async function sharedDunk(): Promise<DunkFormat | undefined> {
  const local = getLocal<RegieState>(KEY, REGIE_IDLE).dunk;
  if (!live() || !supabase) return local;
  const { data } = await supabase.from('screen_state').select('state').eq('id', 1).maybeSingle();
  return (data?.state as RegieState | undefined)?.dunk ?? local;
}

export async function sendRegie(state: Omit<RegieState, 'at'>): Promise<{ ok: boolean; error?: string }> {
  const keep = 'dunk' in state ? {} : { dunk: await sharedDunk().catch(() => undefined) };
  const s: RegieState = { ...keep, ...state, at: Date.now() };
  setLocal(KEY, s);
  channel()?.postMessage(s);
  if (live() && supabase) {
    const { error } = await supabase.from('screen_state').upsert({ id: 1, state: s, updated_at: new Date().toISOString() });
    if (error) return { ok: false, error: /screen_state/.test(error.message) ? 'Table screen_state absente : lance 01_schema.sql (voir supabase/nouveau-projet/README.md).' : error.message };
  }
  return { ok: true };
}

export function useRegie(): RegieState {
  const [s, set] = useState<RegieState>(() => getLocal(KEY, REGIE_IDLE));
  useEffect(() => {
    const apply = (n: RegieState | null | undefined) => n && set((cur) => (n.at >= cur.at ? n : cur));
    const c = channel();
    const onMsg = (e: MessageEvent) => apply(e.data as RegieState);
    c?.addEventListener('message', onMsg);
    const onStorage = (e: StorageEvent) => e.key === KEY && e.newValue && apply(JSON.parse(e.newValue));
    window.addEventListener('storage', onStorage);
    let remove: (() => void) | undefined;
    if (live() && supabase) {
      supabase
        .from('screen_state')
        .select('state')
        .eq('id', 1)
        .maybeSingle()
        .then(({ data }) => apply(data?.state as RegieState));
      const ch = supabase
        .channel(`regie-${Math.random().toString(36).slice(2)}`) // un canal par écouteur : plusieurs blocs de la même page peuvent suivre la régie
        .on('postgres_changes', { event: '*', schema: 'public', table: 'screen_state' }, (p) => apply((p.new as { state?: RegieState })?.state))
        .subscribe();
      remove = () => supabase?.removeChannel(ch);
    }
    return () => {
      c?.removeEventListener('message', onMsg);
      window.removeEventListener('storage', onStorage);
      remove?.();
    };
  }, []);
  return s;
}

/** Le format du concours de dunk, tel que réglé par la régie (sinon le format par défaut). */
export const useDunkFormat = (): DunkFormat => formatOf(useRegie().dunk);
