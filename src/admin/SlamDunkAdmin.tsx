import { useState } from 'react';
import { ExternalLink, Radio, Save } from 'lucide-react';
import type { Tournament } from '../data/types';
import { getLocal } from '../lib/device';
import { REGIE_IDLE, sendRegie, useRegie, type RegieState } from '../lib/regie';
import { parseYouTube } from '../lib/stream';
import { formatOf } from '../lib/dunk';
import DunkRegie from './DunkRegie';
import { Card, Field, Head, Help, inputCls, useToast } from './ui';
import { ADMIN_PATH } from '../config/acces';

/* ------------------------------------------------------------------
   Slam dunk (espace organisation) : le concours pas à pas + son direct YouTube.
   La régie de l'écran géant n'est plus dans le menu (pas d'écran garanti sur place) :
   s'il y en a un, /ecran suit le concours tout seul.
------------------------------------------------------------------- */
export default function SlamDunkAdmin({ t }: { t: Tournament }) {
  const toast = useToast();
  const shared = useRegie();
  const cur: RegieState = shared.at ? shared : getLocal('hb_regie', REGIE_IDLE);
  const [stream, setStream] = useState(cur.stream ?? '');

  const send = async (patch: Partial<Omit<RegieState, 'at'>>, ok?: string) => {
    const { at: _at, ...base } = cur;
    void _at;
    const r = await sendRegie({ ...base, ...patch, stream: stream.trim() ? parseYouTube(stream) : undefined });
    if (!r.ok) return toast.show(r.error || 'Échec de l’envoi', false);
    if (ok) toast.show(ok);
  };

  return (
    <div className="max-w-5xl">
      {toast.node}
      <Head eyebrow="Slam dunk" title="Le concours, pas à pas">
        Les boutons dans l’ordre : annoncer le dunkeur, ouvrir le vote du public, saisir les notes des juges, révéler le résultat. Les téléphones (page Slam dunk) suivent chaque étape en direct. Le format (nombre de juges, tours, vote du public) se modifie dans la régie, entre deux passages.
      </Head>

      <div className="space-y-5">
        <DunkRegie
          t={t}
          // un écran géant éventuel passe tout seul au concours
          onScreen={() => void ((cur.mode !== 'dunk' || cur.champion) && send({ mode: 'dunk', champion: undefined }))}
          champion={cur.mode === 'dunk' && !!cur.champion}
          onChampion={(on) => void send({ mode: 'dunk', champion: on || undefined })}
          format={formatOf(cur.dunk)}
          onFormat={(f) => void send({ dunk: f }, 'Format enregistré : les téléphones l’affichent.')}
        />

        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-wider">
            <Radio size={16} className="text-[#ff0033]" /> Le direct YouTube du concours
          </div>
          <Field label="Lien du direct" hint="Colle le lien du direct YouTube : les spectateurs le regardent au-dessus du vote, sur leur téléphone.">
            <div className="flex gap-2">
              <input value={stream} onChange={(e) => setStream(e.target.value)} placeholder="youtube.com/live/…" className={inputCls} />
              <button onClick={() => send({}, stream.trim() ? 'Direct envoyé aux téléphones' : 'Direct retiré')} className="btn btn-primary shrink-0 !px-4 !py-2.5 text-sm">
                <Save size={15} /> Envoyer
              </button>
            </div>
          </Field>
          {cur.stream && <p className="text-xs text-chalk/50">En ce moment : youtube.com/watch?v={cur.stream}</p>}
        </Card>

        <Help title="Un écran sur place ?">
          <p>
            Pas obligatoire. S’il y a une TV ou un vidéoprojecteur, ouvre <b>/ecran</b> sur l’ordinateur branché et appuie sur <b>F</b> : il affiche le concours tout seul (dunkeur, compte à rebours, QR code, notes).
          </p>
          <p>
            <a href="/ecran" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-amber">
              Ouvrir l’écran <ExternalLink size={12} />
            </a>
            <span className="mx-2 text-chalk/30">·</span>
            <a href={`${ADMIN_PATH}/regie`} className="text-chalk/60 underline-offset-2 hover:underline">
              Régie avancée de l’écran (annonces, partenaires…)
            </a>
          </p>
        </Help>
      </div>
    </div>
  );
}
