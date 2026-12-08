import logoUrl from './logo-ball.png';
import * as THREE from 'three';

/**
 * Texture de ballon procédurale (aucun fichier à télécharger).
 * Coutures : deux grands cercles perpendiculaires + deux petits cercles latéraux, comme un vrai ballon.
 */
export function makeBallTextures(size = 1024) {
  const W = size;
  const H = size / 2;

  // --- couleur ---
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const d = img.data;

  // --- relief (picots) ---
  const b = document.createElement('canvas');
  b.width = W;
  b.height = H;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  // picots : petits disques clairs répartis aléatoirement
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  bctx.fillStyle = '#c4c4c4';
  for (let i = 0; i < W * H * 0.035; i++) {
    const x = rand() * W;
    const y = rand() * H;
    bctx.beginPath();
    bctx.arc(x, y, 0.9 + rand() * 0.9, 0, Math.PI * 2);
    bctx.fill();
  }
  const bump = bctx.getImageData(0, 0, W, H);

  const SMALL_R = 0.93; // rayon angulaire des coutures latérales (rad)
  const SEAM = 0.022;
  for (let y = 0; y < H; y++) {
    const theta = (y / H) * Math.PI;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    for (let x = 0; x < W; x++) {
      const phi = (x / W) * Math.PI * 2;
      const dx = -Math.cos(phi) * st;
      const dy = ct;
      const dz = Math.sin(phi) * st;
      const g1 = Math.abs(dy); // équateur (normale Y)
      const g2 = Math.abs(dx); // méridien (normale X)
      const s1 = Math.abs(Math.acos(Math.max(-1, Math.min(1, dz))) - SMALL_R);
      const s2 = Math.abs(Math.acos(Math.max(-1, Math.min(1, -dz))) - SMALL_R);
      const dist = Math.min(g1, g2, s1, s2);
      const i = (y * W + x) * 4;
      const n = bump.data[i] / 255;
      if (dist < SEAM) {
        const k = dist / SEAM;
        const v = 14 + 18 * k;
        d[i] = v;
        d[i + 1] = v * 0.8;
        d[i + 2] = v * 0.7;
        bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = 40 + 40 * k;
      } else {
        // orange cuir avec variations douces
        const vary = Math.sin(x * 0.013 + y * 0.021) * 6 + Math.sin(x * 0.051 - y * 0.037) * 4;
        d[i] = 186 + vary + n * 16;
        d[i + 1] = 84 + vary * 0.55 + n * 9;
        d[i + 2] = 36 + n * 6;
      }
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bump, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(b);
  // le logo HOOPS BATTLE imprimé sur deux panneaux (comme le ballon de l'intro Cinéma)
  const logo = new Image();
  logo.onload = () => {
    printLogo(ctx, bctx, W, H, logo);
    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
  };
  logo.src = logoUrl;
  return { map, bumpMap };
}

/** Panneaux du ballon qui portent le logo : centre, haut, droite (droite × haut = centre). */
export const BALL_PANELS: { p: [number, number, number]; u: [number, number, number]; r: [number, number, number] }[] = [
  { p: [Math.SQRT1_2, Math.SQRT1_2, 0], u: [-Math.SQRT1_2, Math.SQRT1_2, 0], r: [0, 0, -1] },
  { p: [-Math.SQRT1_2, Math.SQRT1_2, 0], u: [Math.SQRT1_2, Math.SQRT1_2, 0], r: [0, 0, 1] },
];

function printLogo(ctx: CanvasRenderingContext2D, bctx: CanvasRenderingContext2D, W: number, H: number, logo: HTMLImageElement) {
  const lc = document.createElement('canvas');
  lc.width = logo.naturalWidth;
  lc.height = logo.naturalHeight;
  const lctx = lc.getContext('2d')!;
  lctx.drawImage(logo, 0, 0);
  const L = lctx.getImageData(0, 0, lc.width, lc.height).data;
  const lw = lc.width;
  const lh = lc.height;
  const HALF = 0.56;
  const AR = lw / lh;
  const img = ctx.getImageData(0, 0, W, H);
  const bump = bctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const theta = (y / H) * Math.PI;
    const st = Math.sin(theta);
    const dy = Math.cos(theta);
    for (let x = 0; x < W; x++) {
      const phi = (x / W) * Math.PI * 2;
      const dx = -Math.cos(phi) * st;
      const dz = Math.sin(phi) * st;
      for (const { p, u, r } of BALL_PANELS) {
        if (dx * p[0] + dy * p[1] + dz * p[2] < 0.25) continue;
        const a = Math.asin(Math.max(-1, Math.min(1, dx * r[0] + dy * r[1] + dz * r[2])));
        const b = Math.asin(Math.max(-1, Math.min(1, dx * u[0] + dy * u[1] + dz * u[2])));
        const lu = a / (2 * HALF) + 0.5;
        const lv = 0.5 - b / ((2 * HALF) / AR);
        if (lu < 0 || lu >= 1 || lv < 0 || lv >= 1) continue;
        const j = ((lv * lh) | 0) * lw * 4 + ((lu * lw) | 0) * 4;
        const al = (L[j + 3] / 255) * 0.95;
        if (al <= 0) continue;
        const i = (y * W + x) * 4;
        // encre sur le cuir : on garde 18 % du cuir
        for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * (1 - al) + (L[j + k] * 0.82 + d[i + k] * 0.18) * al;
        bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = bump.data[i] * (1 - al) + 128 * al;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bump, 0, 0);
}

/** Terrain extérieur en béton, raquettes rouges : le même que dans l'intro Cinéma. */
export function makeCourtTexture() {
  const W = 2048;
  const H = 1100;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  // béton extérieur (comme le terrain de l'Édition II et l'intro Cinéma)
  g.fillStyle = '#26272a';
  g.fillRect(0, 0, W, H);
  let sd = 11;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const v = 28 + rnd() * 22;
    g.fillStyle = `rgba(${v},${v},${v + 2},${0.05 + rnd() * 0.09})`;
    const r = 6 + rnd() * 60;
    g.beginPath();
    g.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2);
    g.fill();
  }
  const vg = g.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.65);
  vg.addColorStop(0, 'rgba(255,200,150,0.06)');
  vg.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);

  const line = (w = 7, color = 'rgba(244,241,234,0.85)') => {
    g.strokeStyle = color;
    g.lineWidth = w;
  };
  const m = 60; // marge
  const cw = W - 2 * m;
  const ch = H - 2 * m;
  // raquettes peintes en rouge (comme au terrain)
  const keyW = cw * 0.19;
  const keyH = ch * 0.36;
  g.fillStyle = 'rgba(150,38,40,0.92)';
  g.fillRect(m, H / 2 - keyH / 2, keyW, keyH);
  g.fillRect(W - m - keyW, H / 2 - keyH / 2, keyW, keyH);
  // rond central rouge
  g.fillStyle = 'rgba(150,38,40,0.92)';
  g.beginPath();
  g.arc(W / 2, H / 2, ch * 0.13, 0, Math.PI * 2);
  g.fill();

  line();
  g.strokeRect(m, m, cw, ch);
  g.beginPath();
  g.moveTo(W / 2, m);
  g.lineTo(W / 2, H - m);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, H / 2, ch * 0.13, 0, Math.PI * 2);
  g.stroke();
  g.strokeRect(m, H / 2 - keyH / 2, keyW, keyH);
  g.strokeRect(W - m - keyW, H / 2 - keyH / 2, keyW, keyH);
  // lignes à 3 points
  line(7);
  const r3 = ch * 0.47;
  g.beginPath();
  g.arc(m + cw * 0.055, H / 2, r3, -Math.PI / 2, Math.PI / 2);
  g.stroke();
  g.beginPath();
  g.arc(W - m - cw * 0.055, H / 2, r3, Math.PI / 2, (3 * Math.PI) / 2);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Halo radial doux pour les faisceaux et reflets. */
export function makeGlowTexture(color = '255,200,120') {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, `rgba(${color},1)`);
  grd.addColorStop(0.35, `rgba(${color},0.35)`);
  grd.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
