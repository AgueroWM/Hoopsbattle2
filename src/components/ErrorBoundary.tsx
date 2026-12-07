import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router';

/** Après une mise en ligne, un onglet resté ouvert peut réclamer d'anciens fichiers qui n'existent plus. */
const isStaleChunk = (e: Error) => /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(e.message);

/** Recharge la page une seule fois par minute, pour ne jamais boucler. */
function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem('hb_chunk_reload') || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem('hb_chunk_reload', String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

/** Jamais d'écran vide : en cas d'erreur imprévue, un message et un bouton pour recharger. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[HOOPS] erreur', error, info.componentStack);
    if (isStaleChunk(error)) reloadOnce();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-ink p-8 text-center text-chalk">
        <div>
          <div className="font-display text-6xl">AIR BALL</div>
          <p className="mt-3 text-muted">Un souci d'affichage. Recharge la page, ça repart.</p>
          <button className="btn btn-primary mt-6" onClick={() => location.reload()}>
            Recharger
          </button>
          <p className="mt-6 text-xs text-chalk/30">{this.state.error.message}</p>
        </div>
      </div>
    );
  }
}

/**
 * Filet par page : si une page plante (donnée inattendue), le menu reste là et le reste du site marche.
 * Remis à zéro à chaque changement de page (clé = adresse).
 */
export class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[HOOPS] page en erreur', error, info.componentStack);
    if (isStaleChunk(error)) reloadOnce();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 pt-24 text-center">
        <div>
          <div className="font-display text-5xl md:text-6xl">AIR BALL</div>
          <p className="mt-3 text-sm text-chalk/65">Cette page a raté son tir. Le reste du site marche : tu peux recharger, ou revenir à l’accueil.</p>
          <div className="mt-6 flex justify-center gap-3">
            <button className="btn btn-primary" onClick={() => location.reload()}>
              Recharger
            </button>
            <Link to="/" className="btn btn-ghost">
              Accueil
            </Link>
          </div>
          <p className="mt-6 text-xs text-chalk/30">{this.state.error.message}</p>
        </div>
      </div>
    );
  }
}
