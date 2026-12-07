import { useEffect, useState } from 'react';
import { useTournament } from '../data/store';
import { dayKey, fmtShortDay, fmtTime } from '../lib/format';

/** Le dernier score confirmé reste lisible pendant la reprise du réseau. */
export function ScoreConnection() {
  const { t, refresh } = useTournament();
  const [online, setOnline] = useState(navigator.onLine);
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  if (!t || t.source === 'demo' || (online && t.source !== 'cache')) return null;
  const at = new Date(t.loadedAt).toISOString();
  const day = dayKey(at) === dayKey(new Date().toISOString()) ? '' : ` le ${fmtShortDay(at)}`;
  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-ink px-3 py-2 text-center text-sm text-amber">
      <span role="status">{online ? 'Actualisation interrompue' : 'Hors ligne'} · Dernier score reçu{day} à {fmtTime(at)} (Pointe-Noire)</span>
      {online && <button type="button" disabled={retrying} className="px-2 py-1 font-bold underline disabled:opacity-60" onClick={async () => {
        setRetrying(true);
        try { await refresh(); } finally { setRetrying(false); }
      }}>{retrying ? 'Actualisation…' : 'Réessayer'}</button>}
    </div>
  );
}
