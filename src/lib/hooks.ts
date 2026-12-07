import { useEffect, useState } from 'react';

/** Compte à rebours vers une date ISO ; null si pas de date ou si elle est passée (jamais de chiffres inventés). */
export function useCountdown(iso: string | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [iso]);
  if (!iso) return null;
  const diff = +new Date(iso) - now;
  if (!(diff > 0)) return null;
  return { d: Math.floor(diff / 864e5), h: Math.floor((diff / 36e5) % 24), m: Math.floor((diff / 6e4) % 60), s: Math.floor((diff / 1e3) % 60) };
}
