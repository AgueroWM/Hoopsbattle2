import { useCallback, useEffect, useState } from 'react';
import { publicData, supabase } from './supabase';
import { essai, live } from './essai';
import { deviceId, getLocal, setLocal } from './device';

/* ------------------------------------------------------------------
   PHOTOS DES TRIBUNES — le public envoie, l'organisation valide.
   - vraie base : stockage « tribunes » + table highlights (10_photos_tribunes.sql)
   - mode essai : les photos restent dans ce navigateur (petites, pour ne pas saturer)
------------------------------------------------------------------- */

export interface Photo {
  id: string;
  url: string;
  matchId: number | null;
  name: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

const ESSAI_KEY = 'hb_photos_essai_v1';
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hb-photos-essai') : null;
const essaiList = () => getLocal<Photo[]>(ESSAI_KEY, []);
/** Mode essai : les photos validées sur cet appareil (le feed les montre). */
export const essaiApprovedPhotos = () => essaiList().filter((p) => p.status === 'approved');
const essaiSave = (list: Photo[]) => {
  // la place est comptée dans le navigateur : on garde les plus récentes
  for (let keep = list.length; keep >= 0; keep -= 2) {
    if (setLocal(ESSAI_KEY, list.slice(-keep))) break;
  }
  bc?.postMessage('change');
  window.dispatchEvent(new Event('hb-photos-change'));
};

const MESSAGES: Record<string, string> = {
  trop_de_photos: 'Doucement : 5 photos au plus toutes les 10 minutes.',
  match_invalide: 'Les photos s’envoient pendant les matchs de l’Édition III.',
  setup: 'L’envoi de photos n’est pas encore ouvert.',
  offline: 'Pas de réseau : la photo n’est pas partie. Réessaie.',
  photo_invalide: 'Cette photo n’a pas pu être enregistrée. Réessaie.',
  image: 'Cette image n’a pas pu être lue. Essaie une autre photo.',
};
export const photoMessage = (code: string) => MESSAGES[code] ?? 'L’envoi a échoué. Réessaie.';

/* ---------------- compression (sur le téléphone, avant l'envoi) ---------------- */

async function decode(file: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return { src: b, w: b.width, h: b.height, done: () => b.close() };
    } catch {
      /* on essaie autrement */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((ok) => c.toBlob(ok, type, q));

export async function compress(file: Blob, max = 1600, quality = 0.82): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const img = await decode(file);
  const k = Math.min(1, max / Math.max(img.w, img.h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.w * k));
  c.height = Math.max(1, Math.round(img.h * k));
  c.getContext('2d')!.drawImage(img.src, 0, 0, c.width, c.height);
  img.done();
  const webp = await toBlob(c, 'image/webp', quality);
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };
  const jpg = await toBlob(c, 'image/jpeg', quality + 0.04);
  if (!jpg) throw new Error('image');
  return { blob: jpg, ext: 'jpg' };
}

const dataUrl = (b: Blob) =>
  new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = ko;
    r.readAsDataURL(b);
  });

/* ---------------- envoi ----------------
   Pensé pour un réseau qui coupe :
   - la photo est réduite sur le téléphone (≈ 200 Ko) + une vignette (≈ 30 Ko) pour le feed
   - l'adresse de la photo est fixée AVANT l'envoi : renvoyer deux fois la même photo ne la double pas
   - sans réseau, elle attend dans le téléphone (boîte d'envoi) et part toute seule au retour du réseau
------------------------------------------------------------------ */

type SendResult = { ok: true; queued?: boolean } | { ok: false; code: string };

export async function sendPhoto(matchId: number, file: File, name: string): Promise<SendResult> {
  let img: { blob: Blob; ext: 'webp' | 'jpg' };
  let mini: { blob: Blob; ext: 'webp' | 'jpg' } | null = null;
  try {
    img = live() ? await compress(file) : await compress(file, 900, 0.72);
    if (live()) mini = await compress(file, 640, 0.7).catch(() => null);
  } catch {
    return { ok: false, code: 'image' };
  }
  if (!live()) {
    const url = await dataUrl(img.blob);
    essaiSave([...essaiList(), { id: `essai-${Date.now()}`, url, matchId, name: name.trim().slice(0, 30) || null, status: 'pending', createdAt: Date.now() }]);
    return { ok: true };
  }
  const item: Outgoing = { id: crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, matchId, name, ext: img.ext, blob: img.blob, mini: mini?.blob ?? null, at: Date.now() };
  const r = await deliver(item);
  if (r.ok || r.code !== 'offline') return r;
  // pas de réseau : la photo attend dans le téléphone et partira toute seule
  if (await outbox.put(item)) {
    startOutbox();
    return { ok: true, queued: true };
  }
  return r;
}

interface Outgoing { id: string; matchId: number; name: string; ext: 'webp' | 'jpg'; blob: Blob; mini: Blob | null; at: number }

async function deliver(o: Outgoing): Promise<SendResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, code: 'offline' };
  const path = `envois/${o.matchId}/${o.id}.${o.ext}`;
  const type = o.ext === 'webp' ? 'image/webp' : 'image/jpeg';
  try {
    const up = await supabase!.storage.from('tribunes').upload(path, o.blob, { contentType: type, upsert: false, cacheControl: '31536000' });
    // déjà là (un envoi précédent coupé après le stockage) : on continue
    if (up.error && !/exists|duplicate/i.test(up.error.message)) return { ok: false, code: /bucket|not found/i.test(up.error.message) ? 'setup' : /fetch|network|timeout/i.test(up.error.message) ? 'offline' : 'upload' };
    if (o.mini) await supabase!.storage.from('tribunes').upload(`envois/${o.matchId}/${o.id}-mini.webp`, o.mini, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' }).catch(() => null);
    const url = supabase!.storage.from('tribunes').getPublicUrl(path).data.publicUrl;
    const r = await supabase!.rpc('photo_envoyer', { p_match: o.matchId, p_url: url, p_nom: o.name, p_appareil: deviceId() });
    if (r.error) {
      const m = r.error.message ?? '';
      return { ok: false, code: Object.keys(MESSAGES).find((c) => m.includes(c)) ?? (r.error.code === 'PGRST202' ? 'setup' : /fetch|network/i.test(m) ? 'offline' : 'inconnu') };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'offline' };
  }
}

/* --- la boîte d'envoi (IndexedDB : les photos y survivent à la fermeture de la page) --- */
const outbox = (() => {
  const open = () =>
    new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open('hb-boite-envoi', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    return new Promise<T>((ok, ko) => {
      const req = fn(db.transaction('photos', mode).objectStore('photos'));
      req.onsuccess = () => ok(req.result);
      req.onerror = () => ko(req.error);
    }).finally(() => db.close());
  };
  return {
    put: (o: Outgoing) => tx('readwrite', (s) => s.put(o)).then(() => true, () => false),
    all: () => tx<Outgoing[]>('readonly', (s) => s.getAll()).catch(() => [] as Outgoing[]),
    del: (id: string) => tx('readwrite', (s) => s.delete(id)).catch(() => undefined),
  };
})();

let flushing = false;
/** Renvoie les photos en attente. Appelée au retour du réseau, à l'ouverture du site et toutes les 30 s. */
export async function flushOutbox(): Promise<number> {
  if (flushing || !live() || typeof indexedDB === 'undefined') return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const o of await outbox.all()) {
      if (Date.now() - o.at > 24 * 3600e3) {
        await outbox.del(o.id); // plus d'un jour : trop tard pour ce match
        continue;
      }
      const r = await deliver(o);
      if (r.ok || r.code !== 'offline') {
        await outbox.del(o.id); // partie, ou refusée pour de bon (on ne réessaie pas à l'infini)
        if (r.ok) sent++;
      } else break; // toujours pas de réseau : on réessaiera
    }
  } finally {
    flushing = false;
  }
  if (sent) window.dispatchEvent(new CustomEvent('hb-outbox-sent', { detail: sent }));
  return sent;
}
/** Nombre de photos en attente dans le téléphone. */
export const pendingOutbox = () => (typeof indexedDB === 'undefined' ? Promise.resolve(0) : outbox.all().then((l) => l.length));

let started = false;
export function startOutbox() {
  if (started || typeof window === 'undefined' || typeof indexedDB === 'undefined') return;
  started = true;
  window.addEventListener('online', () => void flushOutbox());
  window.setInterval(() => void flushOutbox(), 30000);
  void flushOutbox();
}

/* ---------------- lecture (validées pour le public, en attente pour l'organisation) ---------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
const fromRow = (r: any): Photo => ({
  id: String(r.id),
  url: r.media_url,
  matchId: r.match_id === null ? null : Number(r.match_id),
  name: r.user_name ?? null,
  status: r.status,
  createdAt: Date.parse(r.created_at) || 0,
});

export function usePhotos(opts: { matchId?: number | null; status?: Photo['status']; limit?: number; poll?: number }) {
  const { matchId = null, status = 'approved', limit = 40, poll } = opts;
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [ready, setReady] = useState(false);
  const real = live();

  const refresh = useCallback(async () => {
    if (!real) {
      setPhotos(
        essaiList()
          .filter((p) => p.status === status && (matchId === null || p.matchId === matchId))
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, limit),
      );
      setReady(true);
      return;
    }
    // le public lit avec le client « lecteur » (photos validées seulement) ; l'organisation avec sa session
    const client = status === 'approved' ? publicData : supabase;
    if (!client) return;
    let q = client.from('highlights').select('id, media_url, match_id, user_name, status, created_at').eq('media_type', 'image').eq('status', status);
    if (matchId !== null) q = q.eq('match_id', matchId);
    const { data, error } = await q.order('created_at', { ascending: status === 'pending' }).limit(limit);
    if (!error && data) setPhotos(data.map(fromRow));
    setReady(true);
  }, [real, matchId, status, limit]);

  useEffect(() => {
    let alive = true;
    let t = 0;
    const later = () => {
      clearTimeout(t);
      t = window.setTimeout(() => alive && void refresh(), 400);
    };
    void refresh();
    const iv = window.setInterval(() => document.visibilityState === 'visible' && void refresh(), poll ?? (status === 'pending' ? 10000 : 30000));
    let stop = () => {};
    if (real && supabase) {
      const ch = supabase
        .channel(`photos-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'highlights' }, later)
        .subscribe();
      stop = () => void supabase?.removeChannel(ch);
    } else {
      bc?.addEventListener('message', later);
      window.addEventListener('hb-photos-change', later);
      const onStorage = (e: StorageEvent) => e.key === ESSAI_KEY && later();
      window.addEventListener('storage', onStorage);
      stop = () => {
        bc?.removeEventListener('message', later);
        window.removeEventListener('hb-photos-change', later);
        window.removeEventListener('storage', onStorage);
      };
    }
    return () => {
      alive = false;
      clearTimeout(t);
      clearInterval(iv);
      stop();
    };
  }, [refresh, real, status, poll]);

  return { photos, ready, refresh };
}

/** Valider (ok) ou refuser une photo. */
export async function moderate(id: string, ok: boolean): Promise<string | null> {
  if (!live()) {
    essaiSave(essaiList().map((p) => (p.id === id ? { ...p, status: ok ? 'approved' : 'rejected' } : p)));
    return null;
  }
  const { data, error } = await supabase!.from('highlights').update({ status: ok ? 'approved' : 'rejected' }).eq('id', Number(id)).select('id');
  if (error) return error.message;
  if (!data?.length) return 'Ce compte ne peut pas valider les photos.';
  return null;
}

/** L'envoi de photos est ouvert pour ce match ? (édition en cours, en direct ou terminé dans la journée ; partout en mode essai) */
export const photosOpen = (m: { status: string; start: string; editionId: number }, current: number) =>
  essai() ||
  (m.editionId === current && (m.status === 'live' || (m.status === 'finished' && Date.now() - +new Date(m.start) < 12 * 3600e3)));
