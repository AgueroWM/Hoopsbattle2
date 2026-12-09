import { useState } from 'react';
import { Link } from 'react-router';
import { KeyRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { DIRECTION_EMAIL, STATS_EMAIL } from '../config/acces';
import { inputCls } from './ui';

/**
 * Connexion de l'organisation. On tape seulement son code (statisticien ou Direction, voir supabase/compte-statisticien.sql).
 * « Se connecter avec un email » reste possible pour un compte personnel (Direction).
 */
export default function CodeLogin({ eyebrow = 'Espace organisation' }: { eyebrow?: string }) {
  const [withEmail, setWithEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setErr(null);
    try {
      let { error } = await supabase.auth.signInWithPassword({ email: withEmail ? email.trim() : STATS_EMAIL, password: code });
      // un code seul : si ce n'est pas celui du statisticien, c'est peut-être celui de la Direction
      if (!withEmail && error?.status === 400) ({ error } = await supabase.auth.signInWithPassword({ email: DIRECTION_EMAIL, password: code }));
      if (error)
        setErr(
          error.status === 400
            ? withEmail ? 'Email ou mot de passe incorrect.' : 'Code incorrect.'
            : error.status === 429
              ? 'Trop d’essais. Attends quelques minutes avant de réessayer.'
              : 'Connexion impossible. Vérifie le réseau et réessaie.',
        );
    } catch {
      setErr('Connexion impossible. Vérifie le réseau et réessaie.');
    }
    setBusy(false);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink px-6 text-center text-chalk">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white/[0.04] p-8 text-left ring-1 ring-white/10">
        <div className="eyebrow">{eyebrow}</div>
        <div className="mb-5 mt-1 font-display text-4xl">Connexion</div>
        <div className="space-y-3">
          {withEmail ? (
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Adresse email" placeholder="Email" className={inputCls} />
          ) : (
            // pour les gestionnaires de mots de passe : le compte est celui des statisticiens
            <input type="email" autoComplete="username" value={STATS_EMAIL} readOnly hidden />
          )}
          <input
            type="password"
            required
            autoFocus={!withEmail}
            autoComplete="current-password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-label={withEmail ? 'Mot de passe' : 'Code d’accès'}
            placeholder={withEmail ? 'Mot de passe' : 'Code d’accès'}
            className={inputCls}
          />
        </div>
        {err && <p role="alert" className="mt-3 text-sm text-flame-hot">{err}</p>}
        <button disabled={busy} className="btn btn-primary mt-5 w-full">
          <KeyRound size={16} /> {busy ? 'Connexion…' : 'Entrer'}
        </button>
        <button type="button" onClick={() => { setWithEmail((v) => !v); setErr(null); }} className="mt-4 block w-full text-center text-xs text-chalk/40 hover:text-chalk">
          {withEmail ? 'Entrer avec le code' : 'Se connecter avec un email'}
        </button>
        <Link to="/" className="mt-2 block text-center text-xs text-chalk/40 hover:text-chalk">
          Retour au site
        </Link>
      </form>
    </div>
  );
}
