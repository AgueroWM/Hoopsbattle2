import { supabase } from '../lib/supabase';
import { live } from '../lib/essai';
import { getLocal, setLocal } from '../lib/device';

/* ------------------------------------------------------------------
   Écritures de l'espace organisation.
   - Base branchée : on écrit dans Supabase (droits vérifiés par la base : rôle staff/admin).
   - Sans base (mode démo) : on écrit dans ce navigateur uniquement. Le site affiche alors
     ces changements sur CET appareil, pour pouvoir tout essayer sans rien casser.
------------------------------------------------------------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export interface DemoOverlay {
  editions: Record<string, Row>;
  teams: Record<string, Row>;
  players: Record<string, Row>;
  matches: Record<string, Row>;
  editionTeams: Record<string, number[]>;
  deleted: { players: number[]; matches: number[] };
  nextId: number;
}

const KEY = 'hb_admin_demo';
/** bucket déjà utilisé par la V1 pour les médias */
const BUCKET = 'hoops-media';
export const EMPTY_OVERLAY: DemoOverlay = { editions: {}, teams: {}, players: {}, matches: {}, editionTeams: {}, deleted: { players: [], matches: [] }, nextId: 90001 };

export const isDemo = () => !live();
export const overlay = (): DemoOverlay => ({ ...EMPTY_OVERLAY, ...getLocal<DemoOverlay>(KEY, EMPTY_OVERLAY) });
export const hasDemoChanges = () => {
  const o = overlay();
  return Object.keys(o.editions).length + Object.keys(o.teams).length + Object.keys(o.players).length + Object.keys(o.matches).length + Object.keys(o.editionTeams).length + o.deleted.players.length + o.deleted.matches.length > 0;
};

function save(o: DemoOverlay) {
  setLocal(KEY, o);
  // prévient les autres onglets (écran géant ouvert à côté, par exemple)
  window.dispatchEvent(new Event('hb-admin-change'));
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  localStorage.removeItem('hb_essai_plays'); // les actions saisies dans la console d'essai
  window.dispatchEvent(new Event('hb-admin-change'));
}

/** Appliqué au chargement des données de démo (src/data/source.ts). */
export function applyOverlay<T extends { teams: Row[]; players: Row[]; matches: Row[]; editions?: Row[]; edition_teams?: Row[] }>(raw: T): T {
  const o = overlay();
  const merge = (rows: Row[] = [], extra: Record<string, Row>, deleted: number[] = []) => {
    const byId = new Map(rows.map((r) => [Number(r.id), r]));
    for (const r of Object.values(extra)) byId.set(Number(r.id), { ...(byId.get(Number(r.id)) || {}), ...r });
    return [...byId.values()].filter((r) => !deleted.includes(Number(r.id)));
  };
  const edition_teams = [...(raw.edition_teams || [])];
  for (const [ed, ids] of Object.entries(o.editionTeams)) {
    const keep = edition_teams.filter((r) => String(r.edition_id) !== ed);
    edition_teams.length = 0;
    edition_teams.push(...keep, ...ids.map((id, i) => ({ edition_id: Number(ed), team_id: id, sort_order: i })));
  }
  return {
    ...raw,
    teams: merge(raw.teams, o.teams),
    players: merge(raw.players, o.players, o.deleted.players),
    matches: merge(raw.matches, o.matches, o.deleted.matches),
    editions: merge(raw.editions || [], o.editions),
    edition_teams,
  };
}

type Res = { ok: boolean; error?: string; id?: number };
const fail = (e: { message: string } | null): Res => ({ ok: false, error: e?.message.includes('row-level security') ? 'Ton compte n’a pas les droits nécessaires pour ça (voir avec la Direction).' : e?.message || 'Erreur inconnue' });

export async function saveEdition(id: number, patch: Row): Promise<Res> {
  if (live() && supabase) {
    const { error } = await supabase.from('editions').upsert({ id, ...patch });
    return error ? fail(error) : { ok: true };
  }
  const o = overlay();
  o.editions[id] = { ...(o.editions[id] || { id }), ...patch, id };
  save(o);
  return { ok: true };
}

export async function saveTeam(row: Row): Promise<Res> {
  if (live() && supabase) {
    const q = row.id ? supabase.from('teams').update(row).eq('id', row.id).select('id').single() : supabase.from('teams').insert(row).select('id').single();
    const { data, error } = await q;
    return error ? fail(error) : { ok: true, id: Number(data?.id) };
  }
  const o = overlay();
  const id = row.id ?? o.nextId++;
  o.teams[id] = { ...(o.teams[id] || {}), ...row, id };
  save(o);
  return { ok: true, id };
}

export async function setAnnounced(editionId: number, teamId: number, on: boolean, current: number[]): Promise<Res> {
  if (live() && supabase) {
    const { error } = on
      ? await supabase.from('edition_teams').upsert({ edition_id: editionId, team_id: teamId, sort_order: current.length })
      : await supabase.from('edition_teams').delete().eq('edition_id', editionId).eq('team_id', teamId);
    return error ? fail(error) : { ok: true };
  }
  const o = overlay();
  const list = o.editionTeams[editionId] ?? [...current];
  o.editionTeams[editionId] = on ? [...new Set([...list, teamId])] : list.filter((x) => x !== teamId);
  save(o);
  return { ok: true };
}

export async function savePlayer(row: Row): Promise<Res> {
  if (live() && supabase) {
    const q = row.id ? supabase.from('players').update(row).eq('id', row.id).select('id').single() : supabase.from('players').insert(row).select('id').single();
    const { data, error } = await q;
    return error ? fail(error) : { ok: true, id: Number(data?.id) };
  }
  const o = overlay();
  const id = row.id ?? o.nextId++;
  o.players[id] = { ...(o.players[id] || {}), ...row, id };
  save(o);
  return { ok: true, id };
}

export async function importRoster(teamId: number, players: { name: string; number: number | null }[]): Promise<{ ok: boolean; added?: number; error?: string }> {
  if (teamId < 1000) return { ok: false, error: 'Choisis une équipe de la nouvelle édition.' };
  if (live() && supabase) {
    const { data, error } = await supabase.rpc('import_roster', { p_team: teamId, p_players: players });
    return error ? fail(error) : { ok: true, added: Number(data) };
  }
  const o = structuredClone(overlay());
  let added = 0;
  for (const p of players) {
    const name = p.name.trim().replace(/\s+/g, ' ');
    const existing = Object.values(o.players).find((row) => row.team_id === teamId && row.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (existing.number !== p.number) return { ok: false, error: `Vérifier le numéro de ${name}.` };
      continue;
    }
    const id = o.nextId++;
    o.players[id] = { id, name, number: p.number, team_id: teamId };
    added++;
  }
  save(o);
  return { ok: true, added };
}

export async function deletePlayer(id: number): Promise<Res> {
  if (live() && supabase) {
    const { error } = await supabase.from('players').delete().eq('id', id);
    return error ? fail(error) : { ok: true };
  }
  const o = overlay();
  delete o.players[id];
  o.deleted.players = [...new Set([...o.deleted.players, id])];
  save(o);
  return { ok: true };
}

export async function saveMatch(row: Row): Promise<Res> {
  if (live() && supabase) {
    const q = row.id ? supabase.from('matches').update(row).eq('id', row.id).select('id').single() : supabase.from('matches').insert(row).select('id').single();
    const { data, error } = await q;
    return error ? fail(error) : { ok: true, id: Number(data?.id) };
  }
  const o = overlay();
  const id = row.id ?? o.nextId++;
  o.matches[id] = { status: 'scheduled', score_team_a: 0, score_team_b: 0, quarter: 1, ...(o.matches[id] || {}), ...row, id };
  save(o);
  return { ok: true, id };
}

export async function deleteMatch(id: number): Promise<Res> {
  if (live() && supabase) {
    const { error } = await supabase.from('matches').delete().eq('id', id);
    return error ? fail(error) : { ok: true };
  }
  const o = overlay();
  delete o.matches[id];
  o.deleted.matches = [...new Set([...o.deleted.matches, id])];
  save(o);
  return { ok: true };
}

/** Image choisie sur l'appareil → envoyée dans le stockage Supabase (bucket « hoops-media »), ou gardée en local en démo. */
/** `name` : chemin fixe sous le dossier (ex. une photo de la galerie). Déjà envoyé : on réutilise le fichier en place. */
export async function uploadImage(file: File, folder: 'teams' | 'players', name?: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const small = await shrink(file, folder === 'teams' ? 512 : 640);
  if (live() && supabase) {
    const path = name ? `${folder}/${name}.webp` : `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, small, { contentType: 'image/webp', upsert: false });
    const already = !!name && !!error && /exist|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`);
    if (error && !already) return { ok: false, error: /bucket/i.test(error.message) ? 'Espace de stockage « hoops-media » absent ou fermé : lance 01_schema.sql (supabase/nouveau-projet).' : error.message };
    return { ok: true, url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
  }
  return { ok: true, url: await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(small);
  }) };
}

/** Redimensionne et convertit en WebP (photos de téléphone : 4 Mo → ~60 Ko). */
async function shrink(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/webp', 0.86));
}
