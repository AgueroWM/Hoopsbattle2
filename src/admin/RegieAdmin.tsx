import { useEffect, useRef, useState } from 'react';
import { Camera, ExternalLink, Flame, Megaphone, Radio, Send, Sparkles, Volume2, Handshake, Coffee, Wand2 } from 'lucide-react';
import type { Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import { getLocal } from '../lib/device';
import { REGIE_IDLE, REGIE_MODES, sendRegie, useDunkFormat, type RegieMode, type RegieState } from '../lib/regie';
import DunkRegie from './DunkRegie';
import { live } from '../lib/essai';
import { TeamLogo } from '../components/ui';
import { Card, Field, Head, Help, inputCls, useToast } from './ui';
import { parseYouTube } from '../lib/stream';

const ICONS: Record<RegieMode, typeof Radio> = { auto: Wand2, message: Megaphone, team: Sparkles, dunk: Flame, photos: Camera, noise: Volume2, partners: Handshake, pause: Coffee };

/** Messages prêts à l'emploi : un clic, c'est à l'écran. */
const PRESETS: { title: string; sub?: string }[] = [
  { title: 'MI-TEMPS', sub: 'Reprise dans 5 minutes' },
  { title: 'TEMPS MORT' },
  { title: 'PROCHAIN MATCH DANS 10 MIN' },
  { title: 'DERNIÈRE MINUTE', sub: 'Tout le monde debout' },
  { title: 'MERCI POINTE-NOIRE', sub: 'À très vite pour la suite' },
];

export default function RegieAdmin({ t }: { t: Tournament }) {
  const toast = useToast();
  const [cur, setCur] = useState<RegieState>(() => getLocal('hb_regie', REGIE_IDLE));
  const [mode, setMode] = useState<RegieMode>(cur.mode);
  const [title, setTitle] = useState(cur.title ?? '');
  const [sub, setSub] = useState(cur.sub ?? '');
  const [teamId, setTeamId] = useState<number | null>(cur.teamId ?? null);
  const [ticker, setTicker] = useState(cur.ticker ?? '');
  const [stream, setStream] = useState(cur.stream ?? '');
  const teams = editionTeamIds(t, EVENT.currentEdition);
  const pickable = teams.length ? teams : [...t.teams.keys()];
  const format = useDunkFormat();

  const send = async (state: Omit<RegieState, 'at'>) => {
    // le direct du concours suit chaque envoi (les téléphones le gardent)
    const s = { ...state, stream: stream ? parseYouTube(stream) : undefined };
    const r = await sendRegie(s);
    if (!r.ok) return toast.show(r.error || 'Échec', false);
    setCur({ ...s, at: Date.now() });
    toast.show(s.mode === 'auto' ? 'Retour au mode automatique' : 'À l’écran');
  };
  const go = () => send({ mode, title: title || undefined, sub: sub || undefined, teamId: mode === 'team' ? teamId : null, ticker: ticker || undefined });

  return (
    <div className="max-w-7xl">
      {toast.node}
      <Head eyebrow="Régie" title="Ce que voit le terrain">
        L’écran géant (/ecran) suit le match tout seul. Ici, tu prends la main quand il faut : annonce, entrée d’une équipe, « Faites du bruit », partenaires. Un clic sur « Automatique » rend la main.
      </Head>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_1.15fr]">
        <div className="space-y-5">
          {/* état */}
          <div className={`flex items-center gap-3 rounded-2xl px-4 py-3 ring-1 ${cur.mode === 'auto' ? 'bg-win/10 ring-win/30' : 'bg-flame/15 ring-flame/40'}`}>
            <span className={`relative flex h-3 w-3 ${cur.mode === 'auto' ? '' : 'animate-pulse'}`}>
              <span className={`h-3 w-3 rounded-full ${cur.mode === 'auto' ? 'bg-win' : 'bg-flame'}`} />
            </span>
            <div className="flex-1 font-cond text-sm font-bold uppercase tracking-wider">
              À l’écran : {REGIE_MODES.find((m) => m.id === cur.mode)?.label}
              {cur.mode === 'message' && cur.title ? ` · « ${cur.title} »` : ''}
              {cur.mode === 'team' && cur.teamId ? ` · ${t.teams.get(cur.teamId)?.name}` : ''}
              {cur.mode === 'dunk' && cur.champion ? ' · le sacre du champion' : ''}
            </div>
            {cur.mode !== 'auto' && (
              <button onClick={() => send({ mode: 'auto', ticker: ticker || undefined })} className="rounded-full bg-white/10 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider hover:bg-white/20">
                Rendre la main
              </button>
            )}
          </div>

          <DunkRegie
            t={t}
            // annoncer un dunkeur : l'écran passe au concours (et quitte le sacre s'il était affiché)
            onScreen={() => void ((cur.mode !== 'dunk' || cur.champion) && send({ mode: 'dunk', ticker: ticker || undefined }))}
            champion={cur.mode === 'dunk' && !!cur.champion}
            onChampion={(on) => void send({ mode: 'dunk', champion: on || undefined, ticker: ticker || undefined })}
            format={format}
            onFormat={(f) => {
              const { at: _at, ...rest } = cur;
              void _at;
              void send({ ...rest, dunk: f });
            }}
          />

          {/* modes */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {REGIE_MODES.map((m) => {
              const Icon = ICONS[m.id];
              return (
                <button key={m.id} onClick={() => setMode(m.id)} className={`rounded-2xl p-4 text-left ring-1 transition ${mode === m.id ? 'bg-white/[0.1] ring-amber' : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.06]'}`}>
                  <Icon size={20} className={mode === m.id ? 'text-amber' : 'text-chalk/50'} />
                  <div className="mt-2 font-cond text-sm font-bold uppercase tracking-wider">{m.label}</div>
                </button>
              );
            })}
          </div>
          <p className="text-sm text-chalk/60">{REGIE_MODES.find((m) => m.id === mode)?.help}</p>

          <Card className="space-y-4">
            {mode === 'message' && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => (
                    <button key={p.title} onClick={() => (setTitle(p.title), setSub(p.sub ?? ''))} className="rounded-full bg-white/5 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider text-chalk/70 ring-1 ring-white/10 hover:bg-white/10">
                      {p.title}
                    </button>
                  ))}
                </div>
                <Field label="Message (très gros)">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="MI-TEMPS" className={`${inputCls} font-display text-2xl`} />
                </Field>
                <Field label="Sous-titre (facultatif)">
                  <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Reprise dans 5 minutes" className={inputCls} />
                </Field>
              </>
            )}
            {mode === 'team' && (
              <>
                <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                  {pickable.map((id) => {
                    const tm = t.teams.get(id)!;
                    return (
                      <button key={id} onClick={() => setTeamId(id)} className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left ring-1 transition ${teamId === id ? 'bg-white/[0.1] ring-amber' : 'bg-white/[0.03] ring-white/5 hover:bg-white/[0.06]'}`}>
                        <TeamLogo team={tm} size={26} />
                        <span className="truncate font-cond text-xs font-bold uppercase">{tm.name}</span>
                      </button>
                    );
                  })}
                </div>
                <Field label="Petit texte au-dessus" hint="Par défaut : « Nouvelle équipe · Édition III »">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Entrée sur le terrain" className={inputCls} />
                </Field>
                <Field label="Sous-titre (facultatif)">
                  <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Finalistes de l’Édition II" className={inputCls} />
                </Field>
              </>
            )}
            {(mode === 'pause' || mode === 'partners') && (
              <Field label="Texte (facultatif)">
                <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder={mode === 'pause' ? 'Le match reprend à 17 h 30' : 'Ils rendent le tournoi possible'} className={inputCls} />
              </Field>
            )}
            {mode === 'dunk' && <p className="text-sm text-chalk/60">L’écran suit le concours tout seul : il passe en « Slam dunk » dès que tu annonces un dunkeur dans le panneau ci-dessus.</p>}
            {mode === 'photos' && <p className="text-sm text-chalk/60">Seules les photos validées (section Photos) passent à l’écran, les plus récentes d’abord.</p>}
            {mode === 'noise' && <p className="text-sm text-chalk/60">La jauge monte à chaque 🔥 envoyé depuis la page Live d’un téléphone, et redescend toute seule. Laisse 30 secondes, puis rends la main.</p>}
            {mode === 'auto' && <p className="text-sm text-chalk/60">L’écran choisit seul : match en direct, prochain match avec compte à rebours, résultat final avec le MVP du public.</p>}

            <Field label="Bandeau défilant (tous les modes)" hint="Laisse vide pour l’enlever.">
              <input value={ticker} onChange={(e) => setTicker(e.target.value)} placeholder="Boissons fraîches au stand · Suis @omega_sport242" className={inputCls} />
            </Field>
            <Field label="Direct YouTube du slam dunk (téléphones)" hint="Colle le lien du direct : les spectateurs le regardent au-dessus du vote. Pris en compte au prochain envoi.">
              <input value={stream} onChange={(e) => setStream(e.target.value)} placeholder="youtube.com/live/…" className={inputCls} />
            </Field>

            <button onClick={go} disabled={mode === 'team' && !teamId} className="btn btn-primary w-full !py-4 text-base">
              <Send size={18} /> Envoyer à l’écran
            </button>
          </Card>
        </div>

        <div className="space-y-5">
          <ScreenPreview />
          <Help title="Installation le jour J">
            <p>
              1. Sur l’ordinateur branché à la TV ou au vidéoprojecteur : ouvre <b>hoopscg.com/ecran</b> et appuie sur <b>F</b> pour le plein écran.
            </p>
            <p>2. Sur ton téléphone : ouvre cet espace, section Régie. Tout ce que tu envoies arrive sur l’écran en moins d’une seconde.</p>
            <p>3. Si l’écran redémarre, il reprend tout seul le dernier affichage envoyé.</p>
            {!live() && <p className="text-amber">Mode essai : la régie ne fonctionne qu’entre onglets de ce navigateur (ouvre /ecran dans un autre onglet pour essayer).</p>}
          </Help>
        </div>
      </div>
    </div>
  );
}

/** L'écran géant, en vrai, en miniature : même page, même navigateur → réagit en direct. */
function ScreenPreview() {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.4);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / 1600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <Card className="overflow-hidden !p-0">
      <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
        <span className="flex items-center gap-2 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">
          <Radio size={13} className="text-flame" /> Écran géant · aperçu en direct
        </span>
        <a href="/ecran" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-cond text-xs font-bold uppercase tracking-wider text-amber">
          Ouvrir <ExternalLink size={12} />
        </a>
      </div>
      <div ref={box} className="relative aspect-video overflow-hidden bg-black">
        <iframe src="/ecran?apercu=1" title="Aperçu de l’écran géant" className="pointer-events-none absolute left-0 top-0 origin-top-left border-0" style={{ width: 1600, height: 900, transform: `scale(${k})` }} />
      </div>
    </Card>
  );
}
