/** Normalise la casse : "MOUANGUI Isaac" -> "Mouangui Isaac", "NO LIMIT" -> "No Limit", garde "TTB". */
export function prettyName(raw: string | null | undefined): string {
  if (!raw) return '';
  const words = raw.trim().replace(/\s+/g, ' ').split(' ');
  // un sigle seul (TTB, 667) reste tel quel ; sinon "NO LIMIT" -> "No Limit"
  if (words.length === 1 && words[0].length <= 4) return words[0];
  return words
    .map((w) => {
      const letters = w.replace(/[^A-Za-zÀ-ÿ]/g, '');
      const isUpper = letters.length > 0 && letters === letters.toUpperCase();
      const isLower = letters.length > 0 && letters === letters.toLowerCase();
      if (isUpper && letters.length <= 1) return w;
      if (isUpper || isLower) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      return w;
    })
    .join(' ');
}

/** "Mouangui Isaac" -> { first: "Isaac", last: "Mouangui" } — convention NOM Prénom des feuilles de match. */
export function splitName(name: string): { first: string; last: string } {
  const parts = name.split(' ');
  if (parts.length < 2) return { first: '', last: name };
  return { last: parts[0], first: parts.slice(1).join(' ') };
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

const tz = 'Africa/Brazzaville';

export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz });
export const fmtShortDay = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: tz });
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz });
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString('fr-CA', { timeZone: tz });

export function periodLabel(p: number, periods = 2) {
  if (p > periods) return `Prol. ${p - periods}`;
  if (periods === 4) return `QT ${p}`;
  return p === 2 ? '2e MT' : '1re MT';
}

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

export const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;

/** « M01 · P01 · Premier tour » devient « Match 1 · Poule 1 · Premier tour » (les codes internes restent côté staff) */
export function matchTag(m: { code?: string | null; pool?: string | null; round?: string | null }): string {
  const n = (v: string | null | undefined, re: RegExp, word: string) => {
    const x = v && re.exec(v);
    return x ? `${word} ${Number(x[1])}` : v;
  };
  return [n(m.code, /^M0*(\d+)$/i, 'Match'), n(m.pool, /^P0*(\d+)$/i, 'Poule'), m.round].filter(Boolean).join(' · ');
}

/** « Gagnant M01 » devient « Gagnant match 1 » */
export const sourceLabel = (v: string | null | undefined) => (v ? v.replace(/\bM0*(\d+)\b/g, (_, n) => `match ${n}`) : v);
