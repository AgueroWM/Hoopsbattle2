import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, FileWarning, X } from 'lucide-react';
import type { Tournament } from '../data/types';
import { supabase } from '../lib/supabase';
import { live } from '../lib/essai';

/* ------------------------------------------------------------------
   Ce que la Direction doit trancher, en haut de chaque page de l'espace organisation :
   - une correction après la clôture a changé le vainqueur alors que le match suivant
     avait déjà commencé (13_correction_apres_cloture.sql, vue conflits_qualification) ;
   - un nouvel import du classeur propose autre chose qu'une correction du staff
     (14_reprise_import_effectifs.sql, table import_desaccords).
   Invisible tant qu'il n'y a rien à trancher (et en mode essai, ou si la base n'est pas à jour).
------------------------------------------------------------------- */

interface Conflit {
  match_id: number;
  match_tour: string | null;
  suivant_id: number;
  suivant_tour: string | null;
  suivant_statut: string;
  vainqueur_selon_score: number | null;
  equipe_engagee: number | null;
}
interface Desaccord {
  id: number;
  entite: 'equipe' | 'joueur';
  code: string;
  champ: string;
  valeur_site: string | null;
  valeur_classeur: string | null;
}
const CHAMP: Record<string, string> = { name: 'nom', team_id: 'équipe', avatar_url: 'portrait', archive_player_id: 'fiche Édition I', captain: 'capitaine', roster_order: 'ordre', pool_code: 'poule', seed_rank: 'tête de série' };

export function AlertesDirection({ t }: { t: Tournament }) {
  const [conflits, setConflits] = useState<Conflit[]>([]);
  const [desaccords, setDesaccords] = useState<Desaccord[]>([]);
  const [noms, setNoms] = useState<Record<string, string>>({});
  const actif = live() && !!supabase;

  const lire = useCallback(async () => {
    if (!actif) return;
    const [c, d] = await Promise.all([supabase!.from('conflits_qualification').select('*'), supabase!.from('import_desaccords').select('*').order('id')]);
    // vue ou table absentes (base pas encore à jour) : on n'affiche rien
    setConflits(c.error ? [] : (c.data as Conflit[]));
    const list = d.error ? [] : (d.data as Desaccord[]);
    setDesaccords(list);
    // les noms affichés sur le site, pour reconnaître les codes du classeur (J002, E03…)
    const codes = [...new Set(list.map((x) => x.code))];
    if (codes.length) {
      const [p, e] = await Promise.all([supabase!.from('players').select('edition2_code,name').in('edition2_code', codes), supabase!.from('teams').select('edition2_code,name').in('edition2_code', codes)]);
      setNoms(Object.fromEntries([...(p.data ?? []), ...(e.data ?? [])].map((r: { edition2_code: string; name: string }) => [r.edition2_code, r.name])));
    }
  }, [actif]);

  useEffect(() => {
    void lire();
    const iv = window.setInterval(() => document.visibilityState === 'visible' && void lire(), 15000);
    return () => clearInterval(iv);
  }, [lire]);

  if (!conflits.length && !desaccords.length) return null;
  const team = (id: number | null) => (id ? t.teams.get(id)?.name ?? `équipe ${id}` : '—');
  const tour = (id: number, label: string | null) => label ?? `match ${id}`;

  return (
    <div className="mb-6 space-y-3">
      {conflits.map((c) => (
        <div key={c.match_id} role="alert" className="flex items-start gap-3 rounded-2xl bg-crimson/15 p-4 ring-1 ring-crimson/60">
          <AlertTriangle size={22} className="mt-0.5 shrink-0 text-crimson-hot" />
          <div className="text-sm">
            <div className="font-cond text-base font-extrabold uppercase tracking-wider">Qualification à trancher</div>
            <p className="mt-1 text-chalk/80">
              Après correction, <b>{team(c.vainqueur_selon_score)}</b> gagne {tour(c.match_id, c.match_tour)}, mais <b>{team(c.equipe_engagee)}</b> est déjà engagée en {tour(c.suivant_id, c.suivant_tour)} ({c.suivant_statut === 'live' ? 'en cours' : 'terminé'}). Rien n’a été changé automatiquement.
            </p>
            <p className="mt-1 text-chalk/55">Soit la correction est une erreur : annule-la dans la console du match. Soit elle est juste : la Direction décide de la suite du tableau.</p>
          </div>
        </div>
      ))}
      {desaccords.length > 0 && (
        <div className="rounded-2xl bg-amber/10 p-4 ring-1 ring-amber/40">
          <div className="flex items-center gap-2 font-cond text-base font-extrabold uppercase tracking-wider text-amber">
            <FileWarning size={18} /> Import du classeur : {desaccords.length} correction{desaccords.length > 1 ? 's' : ''} du staff gardée{desaccords.length > 1 ? 's' : ''}
          </div>
          <p className="mt-1 text-sm text-chalk/65">Le classeur propose autre chose que ce que le staff a corrigé sur le site. Le site garde la correction du staff. Vérifie, puis marque comme vu.</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {desaccords.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2">
                <span className="min-w-0 flex-1">
                  <b>{noms[d.code] ?? d.code}</b> <span className="text-chalk/40">({d.code})</span> · {CHAMP[d.champ] ?? d.champ} : site « {d.valeur_site ?? '—'} », classeur « {d.valeur_classeur ?? '—'} »
                </span>
                <button
                  onClick={async () => {
                    const { error } = await supabase!.from('import_desaccords').delete().eq('id', d.id);
                    if (!error) setDesaccords((x) => x.filter((y) => y.id !== d.id));
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-white/8 px-2.5 py-1 font-cond text-xs font-bold uppercase tracking-wider hover:bg-white/15"
                >
                  <X size={12} /> Vu
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
