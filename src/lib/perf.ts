/** Détections d'appareil : on adapte l'expérience aux téléphones d'entrée de gamme et aux forfaits data. */

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function isLowPower(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData) return true;
  if (nav.connection?.effectiveType && /(^|-)2g|3g/.test(nav.connection.effectiveType)) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 3) return true;
  if (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4) return true;
  return false;
}

/** Faut-il charger la 3D ? (non : mouvement réduit, pas de WebGL, mode économie de données) */
export function canRun3D(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !prefersReducedMotion() && hasWebGL() && !nav.connection?.saveData;
}

export function vibrate(pattern: number | number[]) {
  try {
    // avant le premier toucher, le navigateur refuse (et l'écrit dans la console) : on n'essaie pas
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS : pas de vibration */
  }
}
