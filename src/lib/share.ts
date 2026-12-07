import type { Badge } from './stats';
import { EVENT } from '../config/event';
import { initials, splitName } from './format';

/* ------------------------------------------------------------------
   Rendu des cartes partageables (Story 1080×1920 / Post 1080×1350)
   100 % canvas : fonctionne hors ligne, pas de dépendance serveur.
------------------------------------------------------------------- */

export type CardFormat = 'story' | 'post';
const SIZE: Record<CardFormat, [number, number]> = { story: [1080, 1920], post: [1080, 1350] };

const C = {
  ink: '#05070f',
  night: '#0a0f1f',
  chalk: '#f4f1ea',
  muted: '#9aa3b8',
  amber: '#f7a823',
  crimson: '#e0185a',
  navy: '#123c8c',
  blue: '#2f6bff',
  green: '#29d391',
};
const TONE: Record<Badge['tone'], string> = { gold: '#ffcf4d', crimson: C.crimson, amber: C.amber, blue: C.blue, green: C.green };

async function ensureFonts() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load('150px Anton'),
    document.fonts.load('700 40px "Barlow Condensed"'),
    document.fonts.load('800 40px "Barlow Condensed"'),
    document.fonts.load('italic 800 40px "Barlow Condensed"'),
  ]).catch(() => undefined);
}

function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    setTimeout(() => resolve(null), 6000);
  });
}

function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('PNG indisponible'));
  }, 'image/png'));
}

function fitText(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, start: number, min = 40) {
  let px = start;
  g.font = font(px);
  while (g.measureText(text).width > maxW && px > min) {
    px -= 4;
    g.font = font(px);
  }
  return px;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawCover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = Math.max(w / img.width, h / img.height);
  const iw = img.width * r;
  const ih = img.height * r;
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2.6, iw, ih);
}

function background(g: CanvasRenderingContext2D, W: number, H: number, accent: string, watermark?: string) {
  // fond nuit, légèrement bleuté en haut
  const base = g.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#0c1226');
  base.addColorStop(0.55, '#070b17');
  base.addColorStop(1, C.ink);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  // lumière de la couleur d'équipe, derrière le visuel principal (aucun trait, aucune bande)
  const halo = g.createRadialGradient(W * 0.5, H * 0.27, 10, W * 0.5, H * 0.27, W * 0.95);
  halo.addColorStop(0, accent + '70');
  halo.addColorStop(0.4, accent + '1c');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  // braise cramoisie très douce en bas à gauche, ambre en bas à droite
  const low = g.createRadialGradient(0, H, 10, 0, H, W * 0.9);
  low.addColorStop(0, 'rgba(224,24,90,0.20)');
  low.addColorStop(1, 'rgba(224,24,90,0)');
  g.fillStyle = low;
  g.fillRect(0, 0, W, H);
  const warm = g.createRadialGradient(W, H * 0.82, 10, W, H * 0.82, W * 0.7);
  warm.addColorStop(0, 'rgba(247,168,35,0.10)');
  warm.addColorStop(1, 'rgba(247,168,35,0)');
  g.fillStyle = warm;
  g.fillRect(0, 0, W, H);
  // filigrane (numéro du joueur), à peine visible
  if (watermark) {
    g.save();
    g.font = `${Math.round(W * 0.9)}px Anton`;
    g.textAlign = 'right';
    g.textBaseline = 'alphabetic';
    g.globalAlpha = 0.035;
    g.fillStyle = C.chalk;
    g.fillText(watermark, W + 30, H * 0.5);
    g.restore();
  }
  // vignette : les bords plongent dans le noir, le regard reste au centre
  const vig = g.createRadialGradient(W / 2, H * 0.45, W * 0.45, W / 2, H * 0.45, Math.hypot(W, H) * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);
  // grain fin (texture photo)
  const noise = g.createImageData(256, 256);
  for (let i = 0; i < noise.data.length; i += 4) {
    const v = Math.random() * 255;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
    noise.data[i + 3] = 10;
  }
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  tile.getContext('2d')!.putImageData(noise, 0, 0);
  g.fillStyle = g.createPattern(tile, 'repeat')!;
  g.fillRect(0, 0, W, H);
}

function header(g: CanvasRenderingContext2D, W: number, y: number, sub: string) {
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = '64px Anton';
  g.fillStyle = C.chalk;
  g.fillText('HOOPS', 70, y);
  const w = g.measureText('HOOPS ').width;
  g.fillStyle = C.crimson;
  g.fillText('BATTLE', 70 + w, y);
  g.font = '700 30px "Barlow Condensed"';
  g.fillStyle = C.amber;
  g.textAlign = 'right';
  g.fillText(sub.toUpperCase(), W - 70, y - 6);
  g.fillStyle = 'rgba(244,241,234,0.1)';
  g.fillRect(70, y + 26, W - 140, 1.5);
}

function footer(g: CanvasRenderingContext2D, W: number, H: number, path: string) {
  g.fillStyle = 'rgba(244,241,234,0.1)';
  g.fillRect(70, H - 120, W - 140, 1.5);
  g.textBaseline = 'alphabetic';
  g.font = '700 32px "Barlow Condensed"';
  g.textAlign = 'left';
  g.fillStyle = C.chalk;
  g.fillText(`${EVENT.siteUrl.replace(/^https?:\/\/(www\.)?/, '')}${path}`, 70, H - 62);
  g.textAlign = 'right';
  g.fillStyle = C.amber;
  g.fillText(`${EVENT.hashtag}  ·  STATS OFFICIELLES`, W - 70, H - 62);
}

function badgePills(g: CanvasRenderingContext2D, badges: Badge[], x: number, y: number, maxW: number, gap = 22, h = 84) {
  let cy = y;
  for (const b of badges) {
    const label = b.label.toUpperCase();
    g.font = '800 38px "Barlow Condensed"';
    const detail = b.detail ? `  ${b.detail}` : '';
    roundRect(g, x, cy, maxW, h, h / 2);
    const glass = g.createLinearGradient(x, 0, x + maxW, 0);
    glass.addColorStop(0, TONE[b.tone] + '26');
    glass.addColorStop(0.35, 'rgba(255,255,255,0.05)');
    glass.addColorStop(1, 'rgba(255,255,255,0.03)');
    g.fillStyle = glass;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = TONE[b.tone];
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = '40px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
    g.fillText(b.icon, x + 34, cy + h / 2 + 2);
    g.fillStyle = C.chalk;
    const px = fitText(g, label, (p) => `800 ${p}px "Barlow Condensed"`, maxW - 120 - (detail ? 160 : 0), 38, 24);
    g.font = `800 ${px}px "Barlow Condensed"`;
    g.fillText(label, x + 96, cy + h / 2 + 2);
    if (detail) {
      g.textAlign = 'right';
      g.fillStyle = TONE[b.tone];
      g.font = '800 36px "Barlow Condensed"';
      g.fillText(b.detail!.toUpperCase(), x + maxW - 28, cy + h / 2 + 2);
    }
    cy += h + gap;
  }
  return cy;
}

function statBlock(g: CanvasRenderingContext2D, items: { value: string; label: string; hot?: boolean }[], y: number, W: number, big: number) {
  const colW = (W - 140) / items.length;
  items.forEach((it, i) => {
    const cx = 70 + colW * i + colW / 2;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `${big}px Anton`;
    g.fillStyle = it.hot ? C.amber : C.chalk;
    g.fillText(it.value, cx, y);
    g.font = `700 ${Math.round(big * 0.2)}px "Barlow Condensed"`;
    g.fillStyle = C.muted;
    g.fillText(it.label, cx, y + big * 0.28);
    if (i > 0) {
      g.fillStyle = 'rgba(244,241,234,0.08)';
      g.fillRect(70 + colW * i, y - big * 0.7, 1.5, big * 0.9);
    }
  });
}

export interface PlayerCardInput {
  format: CardFormat;
  name: string;
  number: number | null;
  avatar: string | null;
  teamName: string;
  teamColor: string;
  teamLogo: string | null;
  ovr?: number;
  archetype?: string;
  /** ex. "vs La Meute · 50–48 · Victoire" */
  context: string;
  sub: string;
  primary: { value: string; label: string; hot?: boolean }[];
  secondary: { value: string; label: string }[];
  badges: Badge[];
  path: string;
}

export async function renderPlayerCard(p: PlayerCardInput): Promise<Blob> {
  await ensureFonts();
  const [W, H] = SIZE[p.format];
  const story = p.format === 'story';
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const [avatar, logo] = await Promise.all([loadImage(p.avatar), loadImage(p.teamLogo)]);

  background(g, W, H, p.teamColor, p.number !== null ? `${p.number}` : undefined);
  header(g, W, 120, p.sub);

  // contexte (adversaire / score)
  g.textAlign = 'left';
  g.font = 'italic 800 40px "Barlow Condensed"';
  g.fillStyle = C.chalk;
  g.globalAlpha = 0.85;
  g.fillText(p.context.toUpperCase(), 70, 205);
  g.globalAlpha = 1;

  // portrait
  const R = story ? 228 : 175;
  const cx = story ? W / 2 : 70 + R;
  const cy = story ? 500 : 440;
  const ring = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  ring.addColorStop(0, p.teamColor);
  ring.addColorStop(0.5, C.amber);
  ring.addColorStop(1, C.crimson);
  g.beginPath();
  g.arc(cx, cy, R + 14, 0, Math.PI * 2);
  g.fillStyle = ring;
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  if (avatar) drawCover(g, avatar, cx - R, cy - R, R * 2, R * 2);
  else {
    const bg = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    bg.addColorStop(0, p.teamColor);
    bg.addColorStop(1, C.night);
    g.fillStyle = bg;
    g.fillRect(cx - R, cy - R, R * 2, R * 2);
    g.fillStyle = 'rgba(244,241,234,0.9)';
    g.font = `${Math.round(R * 0.9)}px Anton`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(initials(p.name), cx, cy + 8);
  }
  g.restore();

  // logo d'équipe en médaillon
  if (logo) {
    const lr = story ? 62 : 48;
    const lx = cx - R * 0.78;
    const ly = cy + R * 0.72;
    g.save();
    g.beginPath();
    g.arc(lx, ly, lr + 6, 0, Math.PI * 2);
    g.fillStyle = C.ink;
    g.fill();
    g.beginPath();
    g.arc(lx, ly, lr, 0, Math.PI * 2);
    g.clip();
    drawCover(g, logo, lx - lr, ly - lr, lr * 2, lr * 2);
    g.restore();
  }

  // note OVR
  if (p.ovr) {
    const bx = cx + R * 0.78;
    const by = cy - R * 0.72;
    const br = story ? 78 : 60;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      g[i ? 'lineTo' : 'moveTo'](bx + Math.cos(a) * br, by + Math.sin(a) * br);
    }
    g.closePath();
    g.fillStyle = C.amber;
    g.fill();
    g.fillStyle = C.ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `${Math.round(br * 0.78)}px Anton`;
    g.fillText(`${p.ovr}`, bx, by + br * 0.22);
    g.font = `800 ${Math.round(br * 0.27)}px "Barlow Condensed"`;
    g.fillText('OVR', bx, by + br * 0.56);
  }

  // nom
  const { first, last } = splitName(p.name);
  const nameX = story ? W / 2 : cx + R + 60;
  const nameW = story ? W - 140 : W - nameX - 70;
  g.textAlign = story ? 'center' : 'left';
  g.textBaseline = 'alphabetic';
  let ny = story ? cy + R + 100 : 330;
  const px = fitText(g, last.toUpperCase(), (s) => `${s}px Anton`, nameW, story ? 170 : 130, 60);
  if (first) {
    g.font = '700 54px "Barlow Condensed"';
    g.fillStyle = C.amber;
    g.fillText(first.toUpperCase(), nameX, ny);
    ny += Math.round(px * 0.92) + 18;
  } else ny += story ? 90 : 70;
  g.font = `${px}px Anton`;
  g.fillStyle = C.chalk;
  g.fillText(last.toUpperCase(), nameX, ny);
  ny += 64;
  g.font = '700 38px "Barlow Condensed"';
  g.fillStyle = C.muted;
  const meta = [p.teamName.toUpperCase(), p.number !== null ? `#${p.number}` : null, p.archetype?.toUpperCase()].filter(Boolean).join('  ·  ');
  g.fillText(meta, nameX, ny);

  // stats
  const statsY = story ? 1290 : 860;
  statBlock(g, p.primary, statsY, W, story ? 170 : 150);
  if (p.secondary.length) {
    const sy = statsY + (story ? 130 : 110);
    g.font = '800 40px "Barlow Condensed"';
    g.textAlign = 'center';
    g.fillStyle = C.chalk;
    g.fillText(p.secondary.map((s) => `${s.value} ${s.label}`).join('   ·   '), W / 2, sy);
  }

  // distinctions
  const maxBadges = story ? 3 : 2;
  badgePills(g, p.badges.slice(0, maxBadges), 70, story ? 1500 : 1040, W - 140, story ? 18 : 14, story ? 86 : 72);

  footer(g, W, H, p.path);
  return pngBlob(c);
}

export interface MatchCardInput {
  format: CardFormat;
  title: string;
  sub: string;
  a: { name: string; logo: string | null; color: string; score: number };
  b: { name: string; logo: string | null; color: string; score: number };
  performers: { name: string; avatar: string | null; team: string; line: string }[];
  path: string;
}

export async function renderMatchCard(m: MatchCardInput): Promise<Blob> {
  await ensureFonts();
  const [W, H] = SIZE[m.format];
  const story = m.format === 'story';
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const winner = m.a.score === m.b.score ? null : m.a.score > m.b.score ? m.a : m.b;
  const [la, lb, ...avatars] = await Promise.all([loadImage(m.a.logo), loadImage(m.b.logo), ...m.performers.map((p) => loadImage(p.avatar))]);

  background(g, W, H, winner?.color ?? C.crimson);
  header(g, W, 120, m.sub);

  g.textAlign = 'center';
  g.font = 'italic 800 52px "Barlow Condensed"';
  g.fillStyle = C.amber;
  g.fillText(m.title.toUpperCase(), W / 2, story ? 260 : 230);

  const teamY = story ? 520 : 420;
  const R = story ? 150 : 115;
  const drawTeam = (t: MatchCardInput['a'], img: HTMLImageElement | null, x: number) => {
    const isW = winner === t;
    g.beginPath();
    g.arc(x, teamY, R + 10, 0, Math.PI * 2);
    g.fillStyle = isW ? C.amber : 'rgba(244,241,234,0.2)';
    g.fill();
    g.save();
    g.beginPath();
    g.arc(x, teamY, R, 0, Math.PI * 2);
    g.clip();
    if (img) drawCover(g, img, x - R, teamY - R, R * 2, R * 2);
    else {
      g.fillStyle = t.color;
      g.fillRect(x - R, teamY - R, R * 2, R * 2);
      g.fillStyle = C.chalk;
      g.font = `${Math.round(R * 0.8)}px Anton`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(initials(t.name), x, teamY + 6);
    }
    g.restore();
    g.textBaseline = 'alphabetic';
    g.textAlign = 'center';
    const px = fitText(g, t.name.toUpperCase(), (s) => `${s}px Anton`, W / 2 - 100, 64, 34);
    g.font = `${px}px Anton`;
    g.fillStyle = isW ? C.chalk : C.muted;
    g.fillText(t.name.toUpperCase(), x, teamY + R + 90);
  };
  drawTeam(m.a, la, W * 0.27);
  drawTeam(m.b, lb, W * 0.73);

  // score
  const scoreY = story ? 1050 : 820;
  g.textAlign = 'center';
  g.font = `${story ? 280 : 220}px Anton`;
  g.fillStyle = winner === m.a ? C.chalk : C.muted;
  g.textAlign = 'right';
  g.fillText(`${m.a.score}`, W / 2 - 50, scoreY);
  g.textAlign = 'left';
  g.fillStyle = winner === m.b ? C.chalk : C.muted;
  g.fillText(`${m.b.score}`, W / 2 + 50, scoreY);
  const sh = story ? 280 : 220;
  roundRect(g, W / 2 - sh * 0.09, scoreY - sh * 0.4, sh * 0.18, sh * 0.045, sh * 0.02);
  g.fillStyle = C.crimson;
  g.fill();

  if (story && m.performers.length) {
    let y = 1220;
    g.textAlign = 'left';
    g.font = '800 34px "Barlow Condensed"';
    g.fillStyle = C.amber;
    g.fillText('LES PERFORMANCES DU MATCH', 70, y);
    y += 40;
    m.performers.slice(0, 3).forEach((p, i) => {
      const rowH = 140;
      roundRect(g, 70, y, W - 140, rowH - 20, 24);
      g.fillStyle = 'rgba(255,255,255,0.045)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.06)';
      g.lineWidth = 1.5;
      g.stroke();
      const ar = 44;
      const ax = 70 + 30 + ar;
      const ay = y + (rowH - 20) / 2;
      g.save();
      g.beginPath();
      g.arc(ax, ay, ar, 0, Math.PI * 2);
      g.clip();
      const av = avatars[i];
      if (av) drawCover(g, av, ax - ar, ay - ar, ar * 2, ar * 2);
      else {
        g.fillStyle = C.navy;
        g.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
        g.fillStyle = C.chalk;
        g.font = '40px Anton';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(initials(p.name), ax, ay + 3);
      }
      g.restore();
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.font = '800 44px "Barlow Condensed"';
      const lineW = g.measureText(p.line).width;
      const nameMax = W - 110 - lineW - 36 - (ax + ar + 28);
      g.font = `${fitText(g, p.name.toUpperCase(), (s) => `${s}px Anton`, nameMax, 44, 28)}px Anton`;
      g.fillStyle = C.chalk;
      g.fillText(p.name.toUpperCase(), ax + ar + 28, ay - 4);
      g.font = '700 32px "Barlow Condensed"';
      g.fillStyle = C.muted;
      g.fillText(p.team.toUpperCase(), ax + ar + 28, ay + 36);
      g.textAlign = 'right';
      g.font = '800 44px "Barlow Condensed"';
      g.fillStyle = C.amber;
      g.fillText(p.line, W - 110, ay + 14);
      y += rowH;
    });
  } else if (m.performers.length) {
    const p = m.performers[0];
    g.textAlign = 'center';
    g.font = '800 40px "Barlow Condensed"';
    g.fillStyle = C.amber;
    g.fillText(`MVP · ${p.name.toUpperCase()} · ${p.line}`, W / 2, scoreY + 120);
  }

  footer(g, W, H, m.path);
  return pngBlob(c);
}

/* ------------------------------------------------------------------
   Partage
------------------------------------------------------------------- */

export async function shareImage(blob: Blob, filename: string, text: string, url: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text} ${url}`, title: 'HOOPS BATTLE' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const whatsappLink = (text: string, url: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

export const slugFile = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '');
