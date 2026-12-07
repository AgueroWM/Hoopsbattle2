import { useCallback, useEffect, useRef, useState } from 'react';
import { publicData, supabase } from './supabase';
import { essai, live } from './essai';
import { getLocal, setLocal } from './device';
import { compress, essaiApprovedPhotos } from './photos';
import { EVENT } from '../config/event';
import { ARCHIVE_MEDIA } from '../data/feedArchive';

/* ------------------------------------------------------------------
   LE FEED — photos et vidéos du tournoi, pensé pour un réseau moyen.

   Le protocole, du plus léger au plus lourd :
   1. instantané : la dernière version du feed est gardée sur le téléphone → affichée tout de suite,
      même hors ligne ; le réseau ne sert qu'à la mettre à jour
   2. page par page : 12 publications à la fois, seulement les colonnes utiles
   3. l'image arrive en trois temps : une couleur (0 octet) → une vignette (~30 Ko) → la photo entière
      seulement quand on l'ouvre
   4. les vidéos ne se chargent jamais toutes seules sur un réseau lent : une affiche, puis la version
      légère (~1 Mo) au toucher. Si la lecture bloque, on bascule tout seul sur la version légère.
      Les vidéos longues passent par YouTube, qui adapte la qualité au réseau de chacun.
   5. l'envoi : la photo est réduite sur le téléphone (≈ 200 Ko) ; sans réseau, elle attend dans le
      téléphone et part toute seule au retour du réseau (voir photos.ts)
   6. en direct : une nouvelle publication arrive par le temps réel (ou toutes les 45 s) et s'annonce
      par une pastille « Nouveau », sans faire sauter la page
------------------------------------------------------------------- */

export type PostKind = 'image' | 'video' | 'youtube';

export interface Post {
  id: string;
  kind: PostKind;
  /** photo entière, vidéo (bonne qualité) ou identifiant YouTube */
  full: string;
  /** vidéo légère (réseau lent), si elle existe */
  lite: string | null;
  /** la vignette, affichée en premier */
  thumb: string;
  /** l'image floue de 200 octets, affichée avant la vignette */
  lqip: string | null;
  color: string;
  /** largeur / hauteur */
  ratio: number;
  caption: string | null;
  author: string | null;
  official: boolean;
  matchId: number | null;
  editionId: number | null;
  createdAt: number;
  duration: number | null;
  /** tailles en octets (pour l'afficher : « 1,2 Mo ») */
  bytes: { full?: number; lite?: number } | null;
  /** publication locale en cours d'envoi (organisation) */
  local?: 'sending' | 'failed';
}

const PAGE = 12;
const CACHE_KEY = 'hb_feed_v1';
const ESSAI_KEY = 'hb_feed_essai_v1';
const PUBLIC_TITLE = 'Photo des tribunes';
const COLUMNS = 'id, title, media_type, media_url, poster_url, match_id, edition_id, user_name, created_at';

/* ---------------- réseau : lent ? économie de data ? ---------------- */

type Conn = { saveData?: boolean; effectiveType?: string; addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };
const conn = (): Conn | undefined => (typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: Conn }).connection : undefined);
export type Saver = 'auto' | 'on' | 'off';
export const saverPref = (): Saver => getLocal<Saver>('hb_data_saver', 'auto');
export const setSaverPref = (v: Saver) => {
  setLocal('hb_data_saver', v);
  window.dispatchEvent(new Event('hb-saver'));
};
/** Réseau lent annoncé par le téléphone (2G/3G, ou « économie de données » activée). */
export const slowNetwork = () => {
  const c = conn();
  return !!c && (!!c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType ?? ''));
};
/** Économiser la data : choix de la personne, sinon automatique selon le réseau. */
export const dataSaver = () => {
  const p = saverPref();
  return p === 'on' || (p === 'auto' && slowNetwork());
};

export function useNetwork() {
  const read = () => ({ online: typeof navigator === 'undefined' ? true : navigator.onLine, saver: dataSaver(), slow: slowNetwork(), pref: saverPref() });
  const [s, set] = useState(read);
  useEffect(() => {
    const up = () => set(read());
    window.addEventListener('online', up);
    window.addEventListener('offline', up);
    window.addEventListener('hb-saver', up);
    conn()?.addEventListener?.('change', up);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', up);
      window.removeEventListener('hb-saver', up);
      conn()?.removeEventListener?.('change', up);
    };
  }, []);
  return s;
}

/* ---------------- lecture d'une ligne ---------------- */

/** Les infos rangées derrière le # de l'adresse de la vignette : #w=1080&h=1920&c=2a1f1a&d=24 */
function meta(url: string | null | undefined) {
  const out: { w?: number; h?: number; c?: string; d?: number; s?: number } = {};
  const hash = url?.split('#')[1];
  if (!hash) return out;
  for (const [k, v] of new URLSearchParams(hash)) {
    if (k === 'c' && /^[0-9a-f]{6}$/i.test(v)) out.c = `#${v}`;
    else if (k === 'w' || k === 'h' || k === 'd' || k === 's') out[k] = Number(v) || undefined;
  }
  return out;
}
const bare = (url: string) => url.split('#')[0];
const ytId = (url: string) => url.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/)?.[1] ?? null;
/** La vignette d'une photo du public : même nom, suffixe -mini (envoyée en même temps). */
export const miniOf = (url: string) => (/\/tribunes\/envois\/.+\.(webp|jpg)$/.test(url) ? url.replace(/\.(webp|jpg)$/, '-mini.webp') : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export function fromRow(r: any): Post {
  const url: string = r.media_url ?? '';
  const m = meta(r.poster_url);
  const poster = r.poster_url ? bare(r.poster_url) : null;
  const yt = r.media_type === 'video' ? ytId(url) : null;
  const archive = ARCHIVE_MEDIA[url];
  const kind: PostKind = yt ? 'youtube' : r.media_type === 'image' ? 'image' : 'video';
  const ratio = archive ? archive.w / archive.h : m.w && m.h ? m.w / m.h : yt ? (/\/shorts\//.test(url) ? 9 / 16 : 16 / 9) : kind === 'image' ? 4 / 5 : 9 / 16;
  return {
    id: String(r.id),
    kind,
    full: yt ?? (archive?.hd || url),
    lite: archive?.lite ?? null,
    thumb: archive?.poster ?? poster ?? (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : kind === 'image' ? miniOf(url) ?? url : ''),
    lqip: archive?.lqip ?? null,
    color: archive?.color ?? m.c ?? '#141a2c',
    ratio,
    caption: r.title && r.title !== PUBLIC_TITLE ? String(r.title).trim() : null,
    author: r.user_name ?? null,
    official: r.title !== PUBLIC_TITLE && !String(url).includes('/fan_uploads/'),
    matchId: r.match_id == null ? null : Number(r.match_id),
    editionId: r.edition_id == null ? null : Number(r.edition_id),
    createdAt: Date.parse(r.created_at) || 0,
    duration: archive?.dur ?? m.d ?? null,
    bytes: archive ? { full: archive.hdBytes, lite: archive.liteBytes } : m.s ? { full: m.s } : null,
  };
}

/* ---------------- mode essai : les publications restent dans ce navigateur ---------------- */

const essaiPosts = () => getLocal<Post[]>(ESSAI_KEY, []);
function saveEssai(list: Post[]) {
  for (let keep = list.length; keep >= 0; keep -= 1) if (setLocal(ESSAI_KEY, list.slice(0, keep))) break;
  window.dispatchEvent(new Event('hb-feed-change'));
}

/** Mode essai : les publications et les photos validées sur cet appareil, en tête du feed. */
function localPosts(filter: Filter): Post[] {
  if (!essai()) return [];
  const photos = essaiApprovedPhotos().map((p) =>
    fromRow({ id: p.id, title: PUBLIC_TITLE, media_type: 'image', media_url: p.url, poster_url: null, match_id: p.matchId, edition_id: EVENT.currentEdition, user_name: p.name, created_at: new Date(p.createdAt).toISOString() }),
  );
  return [...essaiPosts(), ...photos].filter((p) => keep(p, filter)).sort((a, b) => b.createdAt - a.createdAt);
}

/* ---------------- le hook du feed ---------------- */

export type Filter = 'tout' | 'photos' | 'videos' | 'archive';

async function fetchPage(from: number, filter: Filter): Promise<Post[] | null> {
  const client = publicData ?? supabase;
  if (!client) return null;
  let q = client.from('highlights').select(COLUMNS).eq('status', 'approved');
  if (filter === 'photos') q = q.eq('media_type', 'image');
  if (filter === 'videos') q = q.eq('media_type', 'video');
  if (filter === 'archive') q = q.lt('edition_id', EVENT.currentEdition);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);
  try {
    const { data, error } = await q
      .order('edition_id', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1)
      .abortSignal(controller.signal);
    if (error || !data) return null;
    return data.map(fromRow);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const dedupe = (list: Post[]) => {
  const seen = new Set<string>();
  return list.filter((p) => {
    const k = p.kind + p.full;
    if (seen.has(p.id) || seen.has(k)) return false;
    seen.add(p.id);
    seen.add(k);
    return true;
  });
};
const keep = (p: Post, f: Filter) =>
  f === 'tout' || (f === 'photos' ? p.kind === 'image' : f === 'videos' ? p.kind !== 'image' : p.editionId !== null && p.editionId < EVENT.currentEdition);

export function useFeed(opts: { filter?: Filter; limit?: number } = {}) {
  const { filter = 'tout', limit } = opts;
  const initial = filter === 'tout' ? getLocal<{ at: number; posts: Post[] }>(CACHE_KEY, { at: 0, posts: [] }).posts : [];
  const [posts, setPosts] = useState<Post[]>(initial);
  const [fresh, setFresh] = useState<Post[]>([]); // arrivées en direct, pas encore montrées
  const [state, setState] = useState<'loading' | 'ready' | 'offline'>(initial.length ? 'ready' : 'loading');
  const [fromCache, setFromCache] = useState(initial.length > 0);
  const [done, setDone] = useState(false);
  const [more, setMore] = useState(false);
  const count = useRef(0);
  const current = useRef(posts);
  current.current = posts;

  const first = useCallback(async () => {
    const page = await fetchPage(0, filter);
    if (!page) {
      // pas de réseau : on garde ce qu'on a (le cache), sinon on le dit
      setState(current.current.length ? 'ready' : 'offline');
      const local = localPosts(filter);
      if (local.length) setPosts((cur) => dedupe([...local, ...cur]));
      return;
    }
    const list = dedupe([...localPosts(filter), ...page]);
    count.current = page.length;
    setPosts(list);
    setDone(page.length < PAGE);
    setState('ready');
    setFromCache(false);
    setFresh([]);
    if (filter === 'tout') setLocal(CACHE_KEY, { at: Date.now(), posts: page.slice(0, 24) });
  }, [filter]);

  const loadMore = useCallback(async () => {
    if (more || done || limit) return;
    setMore(true);
    const page = await fetchPage(count.current, filter);
    setMore(false);
    if (!page) return;
    count.current += page.length;
    setPosts((cur) => dedupe([...cur, ...page]));
    if (page.length < PAGE) setDone(true);
  }, [more, done, filter, limit]);

  /** Montrer les publications arrivées en direct (la pastille « Nouveau »). */
  const showFresh = useCallback(() => {
    setPosts((cur) => dedupe([...fresh, ...cur]));
    setFresh([]);
  }, [fresh]);

  useEffect(() => {
    void first();
  }, [first]);

  // en direct : temps réel si possible, sinon relecture toutes les 45 s (seulement si la page est visible)
  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (!alive || document.visibilityState !== 'visible') return;
      const page = await fetchPage(0, filter);
      if (!alive || !page) return;
      const cur = current.current.filter((p) => !p.local && !p.id.startsWith('essai-'));
      const known = new Set(cur.map((p) => p.id));
      const newest = cur[0]?.createdAt ?? 0;
      const add = page.filter((p) => !known.has(p.id) && p.createdAt >= newest);
      if (add.length) setFresh((f) => dedupe([...add, ...f]));
      // une publication retirée par l'organisation disparaît aussi ici
      const inPage = new Set(page.map((p) => p.id));
      const oldest = page.length === PAGE ? (page.at(-1)?.createdAt ?? Infinity) : -Infinity;
      const gone = cur.filter((p) => !inPage.has(p.id) && p.createdAt >= oldest && p.createdAt <= (page[0]?.createdAt ?? Infinity) + 1);
      if (gone.length) setPosts((list) => list.filter((p) => !gone.some((g) => g.id === p.id)));
    };
    const iv = window.setInterval(check, 45000);
    const reload = () => void first();
    window.addEventListener('online', reload);
    window.addEventListener('hb-feed-change', reload);
    window.addEventListener('hb-photos-change', reload);
    let stop = () => {};
    if (live() && supabase) {
      let t = 0;
      const ch = supabase
        .channel(`feed-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'highlights' }, () => {
          clearTimeout(t);
          t = window.setTimeout(check, 800);
        })
        .subscribe();
      stop = () => {
        clearTimeout(t);
        void supabase?.removeChannel(ch);
      };
    }
    return () => {
      alive = false;
      clearInterval(iv);
      window.removeEventListener('online', reload);
      window.removeEventListener('hb-feed-change', reload);
      window.removeEventListener('hb-photos-change', reload);
      stop();
    };
  }, [filter, first]);

  const shown = posts.filter((p) => keep(p, filter));
  return { posts: limit ? shown.slice(0, limit) : shown, fresh, showFresh, state, fromCache, done, more, loadMore, refresh: first };
}

/* ---------------- publier (organisation) ---------------- */

const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const hex = (n: number) => n.toString(16).padStart(2, '0');

/** Mesure une image : taille et couleur moyenne (pour l'attente). */
async function measure(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  c.getContext('2d')!.drawImage(bmp, 0, 0, 1, 1);
  const [r, g, b] = c.getContext('2d')!.getImageData(0, 0, 1, 1).data;
  const out = { w: bmp.width, h: bmp.height, c: `${hex(r)}${hex(g)}${hex(b)}` };
  bmp.close();
  return out;
}

/** L'affiche d'une vidéo : une image prise à 0,5 s, et sa durée. */
export async function videoPoster(file: File): Promise<{ blob: Blob; w: number; h: number; d: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((ok, ko) => {
      v.onloadeddata = () => ok();
      v.onerror = () => ko(new Error('video'));
      window.setTimeout(() => ko(new Error('timeout')), 12000);
    });
    v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    await new Promise<void>((ok) => {
      v.onseeked = () => ok();
      window.setTimeout(ok, 3000);
    });
    const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.72));
    if (!blob) return null;
    return { blob, w: v.videoWidth, h: v.videoHeight, d: Math.round(v.duration || 0) };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envoi direct vers le stockage, avec la progression (les vidéos peuvent être longues à partir). */
function upload(path: string, blob: Blob, type: string, onProgress?: (p: number) => void): Promise<string> {
  const base = import.meta.env.VITE_SUPABASE_URL as string;
  const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string;
  return new Promise((ok, ko) => {
    void supabase!.auth.getSession().then(({ data }) => {
      const token = data.session?.access_token;
      if (!token) return ko(new Error('Connecte-toi d’abord à l’espace organisation.'));
      const x = new XMLHttpRequest();
      x.open('POST', `${base}/storage/v1/object/hoops-media/${path}`);
      x.setRequestHeader('authorization', `Bearer ${token}`);
      x.setRequestHeader('apikey', key);
      x.setRequestHeader('content-type', type);
      x.setRequestHeader('cache-control', 'max-age=31536000');
      x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      x.onload = () => {
        if (x.status < 300 || /already exists|Duplicate/i.test(x.responseText)) ok(`${base}/storage/v1/object/public/hoops-media/${path}`);
        else ko(new Error(x.status === 413 || /size/i.test(x.responseText) ? 'Fichier trop lourd pour le stockage.' : `Stockage : ${x.responseText.slice(0, 140) || x.status}`));
      };
      x.onerror = () => ko(new Error('offline'));
      x.ontimeout = () => ko(new Error('offline'));
      x.timeout = 10 * 60_000;
      x.send(blob);
    }, ko);
  });
}

/** Trois essais (1 s puis 4 s d'attente) quand c'est le réseau qui a lâché. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (const wait of [0, 1000, 4000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (!(e instanceof Error) || e.message !== 'offline') throw e;
    }
  }
  throw last;
}

export const MAX_VIDEO_MB = 45;

export interface Draft {
  kind: PostKind;
  file?: File;
  youtube?: string;
  caption: string;
  matchId: number | null;
  author: string;
}

/** Publie une photo, une vidéo ou un lien YouTube. En ligne tout de suite (publication de l'organisation). */
export async function publish(d: Draft, onProgress?: (p: number) => void): Promise<{ ok: true; post: Post } | { ok: false; error: string }> {
  const id = uid();
  const caption = d.caption.trim().slice(0, 140) || null;
  const author = d.author.trim().slice(0, 30) || 'HOOPS BATTLE';
  try {
    let row: Record<string, unknown>;
    let localPost: Partial<Post> = {};
    if (d.kind === 'youtube') {
      const v = ytId(d.youtube ?? '') ?? (/^[\w-]{11}$/.test((d.youtube ?? '').trim()) ? (d.youtube ?? '').trim() : null);
      if (!v) return { ok: false, error: 'Ce lien YouTube n’est pas reconnu.' };
      const short = /\/shorts\//.test(d.youtube ?? '');
      row = { media_type: 'video', media_url: short ? `https://www.youtube.com/shorts/${v}` : `https://youtu.be/${v}`, poster_url: `https://i.ytimg.com/vi/${v}/hqdefault.jpg#w=${short ? 9 : 16}&h=${short ? 16 : 9}` };
    } else if (d.kind === 'image') {
      if (!d.file) return { ok: false, error: 'Choisis une photo.' };
      const [full, mini] = await Promise.all([compress(d.file, 1600, 0.82), compress(d.file, 640, 0.7)]);
      const m = await measure(mini.blob);
      if (!live()) {
        localPost = { full: await asDataUrl((await compress(d.file, 900, 0.72)).blob), thumb: await asDataUrl(mini.blob) };
        row = { media_type: 'image', poster_url: `#w=${m.w}&h=${m.h}&c=${m.c}` };
      } else {
        onProgress?.(0.05);
        const url = await retry(() => upload(`highlights/${id}.${full.ext}`, full.blob, full.ext === 'webp' ? 'image/webp' : 'image/jpeg', (p) => onProgress?.(0.05 + p * 0.75)));
        const thumb = await retry(() => upload(`highlights/${id}-mini.${mini.ext}`, mini.blob, mini.ext === 'webp' ? 'image/webp' : 'image/jpeg'));
        row = { media_type: 'image', media_url: url, poster_url: `${thumb}#w=${m.w}&h=${m.h}&c=${m.c}` };
      }
    } else {
      const f = d.file;
      if (!f) return { ok: false, error: 'Choisis une vidéo.' };
      if (f.size > MAX_VIDEO_MB * 1e6) return { ok: false, error: `Vidéo trop lourde (${(f.size / 1e6).toFixed(0)} Mo, maximum ${MAX_VIDEO_MB} Mo). Publie-la sur YouTube et colle le lien : elle s’adaptera au réseau de chacun.` };
      const poster = await videoPoster(f);
      if (!poster) return { ok: false, error: 'Cette vidéo ne se lit pas dans ce navigateur (format HEVC ?). Exporte-la en MP4, ou publie-la sur YouTube et colle le lien.' };
      const pm = await measure(poster.blob);
      const ext = /quicktime|mov/i.test(f.type || f.name) ? 'mov' : /webm/.test(f.type) ? 'webm' : 'mp4';
      if (!live()) {
        // mode essai : la vidéo ne quitte pas l'appareil ; on garde l'affiche
        localPost = { full: URL.createObjectURL(f), thumb: await asDataUrl(poster.blob) };
        row = { media_type: 'video', poster_url: `#w=${poster.w}&h=${poster.h}&c=${pm.c}&d=${poster.d}&s=${f.size}` };
      } else {
        onProgress?.(0.02);
        const posterUrl = await retry(() => upload(`highlights/${id}-affiche.webp`, poster.blob, 'image/webp'));
        const url = await retry(() => upload(`highlights/${id}.${ext}`, f, f.type || 'video/mp4', (p) => onProgress?.(0.05 + p * 0.9)));
        row = { media_type: 'video', media_url: url, poster_url: `${posterUrl}#w=${poster.w}&h=${poster.h}&c=${pm.c}&d=${poster.d}&s=${f.size}` };
      }
    }
    const base = { edition_id: EVENT.currentEdition, title: caption, match_id: d.matchId, user_name: author };
    if (!live()) {
      const post = { ...fromRow({ ...base, ...row, id: `essai-${id}`, created_at: new Date().toISOString(), media_url: row.media_url ?? localPost.full }), ...localPost } as Post;
      if (post.kind === 'video' && localPost.full?.startsWith('blob:')) post.caption = `${post.caption ?? ''}${post.caption ? ' · ' : ''}(essai : vidéo visible jusqu’au rechargement)`;
      saveEssai([post, ...essaiPosts()]);
      return { ok: true, post };
    }
    // l'organisation publie : la ligne entre « en attente » (règle de la base), puis passe en ligne aussitôt
    const ins = await supabase!.from('highlights').insert({ ...base, ...row, status: 'pending' }).select('id, created_at').single();
    if (ins.error) return { ok: false, error: ins.error.message };
    const up = await supabase!.from('highlights').update({ status: 'approved' }).eq('id', ins.data.id).select('id');
    if (up.error || !up.data?.length) return { ok: false, error: 'Publié, mais en attente : ce compte ne peut pas valider. Valide-le dans « À valider ».' };
    onProgress?.(1);
    return { ok: true, post: fromRow({ ...base, ...row, id: ins.data.id, created_at: ins.data.created_at }) };
  } catch (e) {
    const m = e instanceof Error ? e.message : '';
    return { ok: false, error: m === 'offline' ? 'Le réseau a lâché trois fois. Réessaie quand ça capte mieux (rien n’a été publié).' : m || 'L’envoi a échoué.' };
  }
}

/** Retirer une publication (elle reste dans la base, invisible). */
export async function unpublish(id: string): Promise<string | null> {
  if (id.startsWith('essai-')) {
    saveEssai(essaiPosts().filter((p) => p.id !== id));
    return null;
  }
  if (!live()) return 'Mode essai : les publications réelles ne se retirent pas d’ici.';
  const { data, error } = await supabase!.from('highlights').update({ status: 'rejected' }).eq('id', Number(id)).select('id');
  if (error) return error.message;
  if (!data?.length) return 'Ce compte ne peut pas retirer de publication.';
  window.dispatchEvent(new Event('hb-feed-change'));
  return null;
}

const asDataUrl = (b: Blob) =>
  new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = ko;
    r.readAsDataURL(b);
  });

/* ---------------- petits formats ---------------- */

export const fmtBytes = (n?: number) => (!n ? '' : n < 1e6 ? `${Math.round(n / 1e3)} Ko` : `${(n / 1e6).toFixed(1).replace('.', ',')} Mo`);
export const fmtDuration = (s: number | null) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');
export function ago(ms: number, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return 'à l’instant';
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Africa/Brazzaville' });
}
