import { useState } from 'react';
import { CalendarDays, MapPin, Save } from 'lucide-react';
import type { Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { edition } from '../lib/edition';
import { useTournament } from '../data/store';
import { useCountdown } from '../lib/hooks';
import { saveEdition } from './api';
import { Card, Field, Head, Help, inputCls, useToast } from './ui';

/** Congo (Pointe-Noire) = UTC+1 toute l'année : on saisit et on affiche en heure locale du tournoi. */
const toLocalInput = (iso?: string | null) => (iso ? new Date(+new Date(iso) + 3600e3).toISOString().slice(0, 16) : '');
const fromLocalInput = (v: string) => (v ? `${v}:00+01:00` : null);

export default function EditionAdmin({ t }: { t: Tournament }) {
  const id = EVENT.currentEdition;
  const db = t.editions.get(id);
  const { refresh } = useTournament();
  const toast = useToast();
  const [f, setF] = useState({
    starts_on: db?.startsOn || '',
    ends_on: db?.endsOn || '',
    kickoff: toLocalInput(db?.kickoff),
    venue: db?.venue || '',
    dates_label: db?.datesLabel || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  // aperçu : la même logique que l'accueil, appliquée aux valeurs en cours de saisie
  const preview = edition({ ...t, editions: new Map(t.editions).set(id, { id, startsOn: f.starts_on || null, endsOn: f.ends_on || null, kickoff: fromLocalInput(f.kickoff), venue: f.venue || null, datesLabel: f.dates_label || null }) }, id);
  const cd = useCountdown(preview.kickoff ?? undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.ends_on && f.starts_on && f.ends_on < f.starts_on) return toast.show('La date de fin est avant la date de début.', false);
    setBusy(true);
    const r = await saveEdition(id, { starts_on: f.starts_on || null, ends_on: f.ends_on || null, kickoff: fromLocalInput(f.kickoff), venue: f.venue || null, dates_label: f.dates_label || null });
    setBusy(false);
    if (!r.ok) return toast.show(r.error || 'Échec', false);
    toast.show('Enregistré : le site est à jour');
    refresh();
  };

  return (
    <div className="max-w-5xl">
      {toast.node}
      <Head eyebrow="Édition" title={`${preview.label} : quand et où ?`}>
        Ces trois informations allument tout le site : les dates sur l’accueil, le compte à rebours, le lieu sur les affiches et l’écran géant.
      </Head>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Premier jour">
                <input type="date" value={f.starts_on} onChange={set('starts_on')} className={inputCls} />
              </Field>
              <Field label="Dernier jour" hint="Laisse vide pour un seul jour">
                <input type="date" value={f.ends_on} onChange={set('ends_on')} className={inputCls} />
              </Field>
            </div>
            <Field label="Coup d’envoi du premier match" hint="Heure du Congo. Lance le compte à rebours sur l’accueil.">
              <input type="datetime-local" value={f.kickoff} onChange={set('kickoff')} className={inputCls} />
            </Field>
            <Field label="Lieu" hint="Le nom que tout le monde connaît : « Terrain du lycée Savorgnan », « Gymnase … »">
              <input value={f.venue} onChange={set('venue')} placeholder="Nom du terrain, quartier" className={inputCls} />
            </Field>
            <Field label="Texte des dates (facultatif)" hint="Remplace le texte calculé. Ex. : « Les 3 week-ends de janvier »">
              <input value={f.dates_label} onChange={set('dates_label')} placeholder={preview.datesKnown ? preview.dates : 'Calculé à partir des dates'} className={inputCls} />
            </Field>
            <button disabled={busy} className="btn btn-primary">
              <Save size={16} /> {busy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="overflow-hidden !p-0">
            <div className="border-b border-white/5 px-5 py-3 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">Aperçu · accueil du site</div>
            <div className="relative bg-[radial-gradient(ellipse_at_0%_0%,rgba(224,24,90,0.25),transparent_60%)] p-5">
              <div className="eyebrow">{EVENT.city} · {preview.label}</div>
              <div className="mt-1 font-display text-5xl leading-[0.85]">
                HOOPS <span className="text-crimson">BATTLE</span>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
                <CalendarDays size={18} className="text-amber" />
                <div>
                  <div className="font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/50">{preview.label}</div>
                  <div className="font-cond font-bold uppercase">{preview.dates}</div>
                </div>
              </div>
              {cd && (
                <div className="mt-3 flex gap-2">
                  {[
                    [cd.d, 'j'],
                    [cd.h, 'h'],
                    [cd.m, 'min'],
                    [cd.s, 's'],
                  ].map(([v, u]) => (
                    <div key={u} className="flex-1 rounded-xl bg-white/5 py-2 text-center ring-1 ring-white/10">
                      <div className="stat-num text-2xl">{String(v).padStart(2, '0')}</div>
                      <div className="font-cond text-[10px] font-bold uppercase text-chalk/45">{u}</div>
                    </div>
                  ))}
                </div>
              )}
              {preview.venue && (
                <div className="mt-3 flex items-center gap-2 text-sm text-chalk/70">
                  <MapPin size={15} className="text-crimson" /> {preview.venue}
                </div>
              )}
            </div>
          </Card>
          <Help>
            <p>Tant qu’aucune date n’est saisie, le site écrit « Dates bientôt annoncées » et n’affiche aucun compte à rebours. On ne montre jamais une date inventée.</p>
            <p>Tu peux annoncer en deux temps : d’abord les dates, puis l’heure du coup d’envoi quand le calendrier est prêt.</p>
          </Help>
        </div>
      </div>
    </div>
  );
}
