import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { Vector3 } from 'three';
import { vibrate } from '../lib/perf';

/* ------------------------------------------------------------------
   LE BALLON DE L'ACCUEIL, EN 3D TEMPS RÉEL
   Le film se termine sur le ballon arrêté à nos pieds. Ici, ce ballon devient un vrai objet 3D :
   on le fait tourner au doigt, on le fait rebondir d'une touche, et on le TIRE vers le panier
   du fond d'un geste vers le haut (perspective, flou de profondeur, filet ou cercle).
   Le fond est la même image que la fin du film, rendue sans le ballon (blender/intro_cinema.py
   --noball) ; la position du ballon et du cercle vient de --dump (même caméra que le film).
   Sans WebGL (ou en « animations réduites »), l'image du film avec son ballon reste affichée.
------------------------------------------------------------------- */

type Aspect = 'land' | 'port';
// Mesuré par Blender à la dernière image du film (fractions de l'image, origine en haut à gauche)
const SPOT: Record<Aspect, { w: number; h: number; lens: number; x: number; y: number; r: number; ground: number; plate: string; rim: { x: number; y: number; half: number; net: number } }> = {
  land: { w: 1920, h: 1080, lens: 20, x: 0.41637, y: 0.75368, r: 0.062052, ground: 0.86959, plate: '/intro/plate-16x9.webp', rim: { x: 0.50005, y: 0.35935, half: 0.014577, net: 0.40414 } },
  port: { w: 1080, h: 1920, lens: 15, x: 0.37974, y: 0.70411, r: 0.089233, ground: 0.76248, plate: '/intro/plate-9x16.webp', rim: { x: 0.50007, y: 0.52613, half: 0.01928, net: 0.54489 } },
};
// la scène du film, en mètres : distance caméra → ballon au repos, caméra → cercle ; rayon du cercle
const Z0 = 1.121, Z1 = 9.041, RIM = 0.235;
// le cadre du canvas, en rayons de ballon autour de la position de repos
const BOX = { left: 2.6, right: 3.3, top: 7.5, bottom: 1.6 };
const G = 82; // gravité des rebonds sur place, en rayons/s² (9,81 m/s² pour un ballon de 12 cm)
const GM = 9.81; // gravité du tir, en m/s
const FLIGHT = 1.0; // durée du tir jusqu'au cercle (s) : caméra au ras du sol, un tir plus lent monte hors de l'écran

interface Geo {
  cx: number; cy: number; r: number; gy: number; aspect: Aspect;
  /** focale, centre optique et cercle du panier, en rayons de ballon depuis le ballon (y vers le haut) */
  f: number; px: number; py: number; hx: number; hy: number; hr: number; hn: number;
}

function coverGeo(cw: number, ch: number): Geo {
  const aspect: Aspect = window.matchMedia('(orientation: portrait)').matches ? 'port' : 'land';
  const s = SPOT[aspect];
  // même cadrage que .hb-plan : téléphone plus étroit que 9:16, toute la largeur du plan, calé en bas
  const large = aspect === 'port' && window.matchMedia('(max-aspect-ratio: 9/16)').matches;
  const k = large ? cw / s.w : Math.max(cw / s.w, ch / s.h);
  const dw = s.w * k;
  const dh = s.h * k;
  const ox = (cw - dw) / 2;
  const oy = large ? ch - dh : (ch - dh) / 2;
  const cx = ox + s.x * dw, cy = oy + s.y * dh, r = s.r * dw;
  return {
    cx, cy, r, gy: oy + s.ground * dh, aspect,
    f: ((s.lens / 36) * Math.max(dw, dh)) / r, // capteur de 36 mm calé sur le grand côté (Blender, réglage auto)
    px: (ox + dw / 2 - cx) / r, py: (cy - (oy + dh / 2)) / r,
    hx: (ox + s.rim.x * dw - cx) / r, hy: (cy - (oy + s.rim.y * dh)) / r, hr: (s.rim.half * dw) / r, hn: (cy - (oy + s.rim.net * dh)) / r,
  };
}

/* ---------------- le tir : une vraie parabole en 3D, projetée avec la caméra du film ---------------- */

type V3 = [number, number, number]; // mètres, repère caméra : x droite, y haut, z profondeur
type Outcome = 'swish' | 'in' | 'out' | 'air' | 'short' | 'long';
interface Shot { t: number; p0: V3; v: V3; outcome: Outcome; side: number; told: boolean }

const toCam = (g: Geo, ux: number, uy: number, z: number): V3 => [((ux - g.px) * z) / g.f, ((uy - g.py) * z) / g.f, z];
const toScreen = (g: Geo, p: V3) => ({ x: g.px + (p[0] / p[2]) * g.f, y: g.py + (p[1] / p[2]) * g.f, s: Z0 / p[2] });

/* La mécanique : le DOSAGE. On glisse le ballon jusqu'au panier et on lâche dans la zone lumineuse.
   k = hauteur du doigt au lâcher / hauteur du panier (1 = pile à hauteur du cercle).
   La zone se resserre à chaque panier d'affilée : facile au début, de plus en plus dur. */
export const zoneOf = (streak: number) => Math.max(0.1, 0.3 - 0.04 * Math.min(streak, 5));
const aimTolOf = (streak: number) => Math.max(0.28, 0.5 - 0.04 * Math.min(streak, 5));

/** Le verdict d'un tir : dosage (k) et direction (aim, en rayons de cercle). */
function judge(k: number, aim: number, streak: number): Outcome {
  const w = zoneOf(streak);
  if (k < 1 - w) return 'short';
  if (k > 1 + w) return k > 1.9 ? 'air' : 'long';
  const pe = Math.abs(k - 1) / w; // 0 = pile au centre de la zone, 1 = au bord
  const ae = Math.abs(aim) / aimTolOf(streak);
  if (ae > 1.8) return 'air';
  if (ae > 1) return 'out';
  if (pe < 0.5 && ae < 0.6) return 'swish';
  return Math.random() < 0.7 - pe * 0.25 ? 'in' : 'out';
}

/** aim : écart latéral (rayons de cercle) ; outcome : décidé avant (judge) ; from : hauteur de départ (en plein rebond) */
function planShot(g: Geo, aim: number, outcome: Outcome, from = 0): Shot {
  const p0 = toCam(g, 0, from, Z0);
  const rim = toCam(g, g.hx, g.hy, Z1);
  const T = FLIGHT;
  const side = Math.sign(aim) || (Math.random() < 0.5 ? -1 : 1);
  // ce qu'on voit colle au verdict : un « dedans » vise le cercle, un « sur le cercle » touche le bord
  const seen = outcome === 'swish' ? Math.max(-0.3, Math.min(0.3, aim)) : outcome === 'in' ? side * Math.min(0.7, Math.max(0.35, Math.abs(aim))) : outcome === 'out' ? side * Math.max(0.85, Math.min(1.2, Math.abs(aim))) : aim;
  const target: V3 =
    outcome === 'short' ? [rim[0] + seen * RIM, rim[1] - 0.5, Z1 - 3]
    : outcome === 'long' ? [rim[0] + seen * RIM * 0.6, rim[1] + 0.1, Z1 + 0.42]
    : [rim[0] + seen * RIM, rim[1], Z1];
  const v: V3 = [(target[0] - p0[0]) / T, (target[1] - p0[1] + (GM * T * T) / 2) / T, (target[2] - p0[2]) / T];
  return { t: 0, p0, v, outcome, side, told: false };
}

/** position du ballon pendant le tir ; après le cercle : rebond (in/out) ou chute */
function shotAt(s: Shot, t: number): V3 {
  const at = (p: V3, v: V3, u: number): V3 => [p[0] + v[0] * u, p[1] + v[1] * u - (GM * u * u) / 2, p[2] + v[2] * u];
  if (t <= FLIGHT || s.outcome === 'swish' || s.outcome === 'air' || s.outcome === 'short') return at(s.p0, s.v, t);
  const q = at(s.p0, s.v, FLIGHT);
  // dehors : il ressort sur le côté ; trop long : il tape le fond du cercle et revient vers nous
  const w: V3 = s.outcome === 'out' ? [s.side * 1.5, 1.9, 0.6] : s.outcome === 'long' ? [s.side * 0.5, 2.4, -1.5] : [-s.side * 0.3, 1.15, 0.05];
  return at(q, w, t - FLIGHT);
}

/** moment où le résultat se voit, et fin du tir (le ballon a disparu) */
const SHOT_TIMES: Record<Outcome, { told: number; fade: number; end: number }> = {
  swish: { told: FLIGHT + 0.02, fade: FLIGHT, end: FLIGHT + 0.16 },
  in: { told: FLIGHT + 0.26, fade: FLIGHT + 0.24, end: FLIGHT + 0.4 },
  out: { told: FLIGHT + 0.1, fade: FLIGHT + 0.15, end: FLIGHT + 0.7 },
  air: { told: FLIGHT + 0.05, fade: FLIGHT, end: FLIGHT + 0.45 },
  long: { told: FLIGHT + 0.08, fade: FLIGHT + 0.2, end: FLIGHT + 0.75 },
  short: { told: FLIGHT - 0.05, fade: FLIGHT - 0.15, end: FLIGHT + 0.3 },
};

/* ---------------- texture du ballon (cuir, coutures, logo), calculée une fois ---------------- */

function makeNoise(seed = 7) {
  const p = new Uint8Array(512);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const base = Array.from({ length: 256 }, (_, i) => i).sort(() => rnd() - 0.5);
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const h = (x: number, y: number, z: number) => p[(p[(p[x & 255] + y) & 255] + z) & 255] / 255;
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, z: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf),
      zf,
    );
  };
}

async function loadLogo(): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
  try {
    const img = new Image();
    img.src = '/brand/logo-hb-transparent.png';
    await img.decode();
    const w = 420;
    const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    return { data: ctx.getImageData(0, 0, w, h).data, w, h };
  } catch {
    return null;
  }
}

function paintBall(logo: Awaited<ReturnType<typeof loadLogo>>) {
  const W = 1024, H = 512;
  const color = document.createElement('canvas');
  const bump = document.createElement('canvas');
  color.width = bump.width = W;
  color.height = bump.height = H;
  const ci = color.getContext('2d')!.createImageData(W, H);
  const bi = bump.getContext('2d')!.createImageData(W, H);
  const noise = makeNoise();
  // mêmes réglages que le ballon du film (blender/intro_cinema.py), couleurs en sRGB
  const L1 = [168, 84, 40], L2 = [186, 98, 46], SEAM = [24, 20, 20];
  const PANEL = [0.7071, 0, 0.7071], RIGHT = [0.7071, 0, -0.7071];
  const HALF = 0.56;
  const AR = logo ? logo.w / logo.h : 1.32;
  const asin = (v: number) => Math.asin(Math.max(-0.999, Math.min(0.999, v)));
  for (let j = 0; j < H; j++) {
    const th = ((j + 0.5) / H) * Math.PI;
    const st = Math.sin(th), y = Math.cos(th);
    for (let i = 0; i < W; i++) {
      const ph = ((i + 0.5) / W) * Math.PI * 2;
      const x = -Math.cos(ph) * st, z = Math.sin(ph) * st;
      const curve = (x * x - z * z) * 0.28 + 0.64;
      const seam = Math.min(Math.abs(z), Math.abs(x), Math.abs(Math.abs(y) - curve));
      const t = Math.max(0, Math.min(1, (seam - 0.012) / 0.012));
      let m = 1 - t * t * (3 - 2 * t);
      const n = noise(x * 6 + 10, y * 6 + 10, z * 6 + 10);
      let r = L1[0] + (L2[0] - L1[0]) * n, g = L1[1] + (L2[1] - L1[1]) * n, b = L1[2] + (L2[2] - L1[2]) * n;
      const lr = r, lg = g, lb = b;
      r += (SEAM[0] - r) * m;
      g += (SEAM[1] - g) * m;
      b += (SEAM[2] - b) * m;
      if (logo) {
        for (const sgn of [1, -1]) {
          const pd = sgn * (x * PANEL[0] + z * PANEL[2]);
          if (pd <= 0.2) continue;
          const u = asin(sgn * (x * RIGHT[0] + z * RIGHT[2])) / (2 * HALF) + 0.5;
          const v = asin(y) / ((2 * HALF) / AR) + 0.5;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          const k = (Math.min(logo.h - 1, Math.floor((1 - v) * logo.h)) * logo.w + Math.min(logo.w - 1, Math.floor(u * logo.w))) * 4;
          const a = (logo.data[k + 3] / 255) * 0.96;
          if (a <= 0) continue;
          // encre posée sur le cuir : on garde un peu du grain
          const ir = logo.data[k] * 0.9 + lr * 0.1, ig = logo.data[k + 1] * 0.9 + lg * 0.1, ib = logo.data[k + 2] * 0.9 + lb * 0.1;
          r += (ir - r) * a;
          g += (ig - g) * a;
          b += (ib - b) * a;
          m *= 1 - a;
        }
      }
      const o = (j * W + i) * 4;
      ci.data[o] = r;
      ci.data[o + 1] = g;
      ci.data[o + 2] = b;
      ci.data[o + 3] = 255;
      // relief : grain du cuir + creux des coutures
      const grain = noise(x * 70, y * 70, z * 70);
      const hgt = Math.max(0, Math.min(1, 0.55 + grain * 0.35 - m * 0.55));
      bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = hgt * 255;
      bi.data[o + 3] = 255;
    }
  }
  color.getContext('2d')!.putImageData(ci, 0, 0);
  bump.getContext('2d')!.putImageData(bi, 0, 0);
  return { color, bump };
}

/* ---------------- le composant ---------------- */

interface Engine {
  down: (e: RPointerEvent) => void;
  move: (e: RPointerEvent) => void;
  up: (e: RPointerEvent) => void;
  hop: () => void;
  shoot: (aim: number, k?: number) => void;
  resize: (g: Geo) => void;
  dispose: () => void;
}

// même étalonnage que le film (blender/finish_video.py), appliqué au ballon temps réel :
// sinon le ballon 3D paraît plus vif que celui de l'image au moment où il prend le relais
const GRADE = `
  {
    vec3 c = clamp((gl_FragColor.rgb - 0.03) / 0.97, 0.0, 1.0);
    c = c * c * (3.0 - 2.0 * c) * 0.5 + c * 0.5;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += vec3(0.020, 0.028, 0.060) * pow(1.0 - l, 3.0) * 0.9;
    c *= vec3(1.0, 0.93, 0.84) * l + (1.0 - l);
    c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.78); // le halo et la brume du film ternissent un peu le cuir
    gl_FragColor.rgb = c;
  }`;

const CALLS: Record<Outcome, string> = { swish: 'Ficelle !', in: 'Panier !', out: 'Sur le cercle…', air: 'Raté', short: 'Trop court', long: 'Trop long' };

export default function HeroBall({ start }: { start: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [ready, setReady] = useState(false);
  const [covered, setCovered] = useState(false); // le ballon 3D recouvre celui de l'image : on peut l'effacer
  const [hint, setHint] = useState(false);
  const [plate, setPlate] = useState<Record<Aspect, boolean>>({ land: false, port: false });
  const [call, setCall] = useState<{ text: string; good: boolean; n: number } | null>(null);
  const [focus, setFocus] = useState(false); // pendant un tir, le titre s'efface : on voit le panier
  const score = useRef({ made: 0, shots: 0, streak: 0 });
  const [zone, setZone] = useState(zoneOf(0)); // la zone de lâcher, de plus en plus étroite
  const gauge = useRef<HTMLDivElement>(null); // la jauge de dosage (mise à jour sans React, à chaque mouvement)
  const hitRef = useRef<HTMLDivElement>(null); // la zone qu'on attrape : sa place réelle à l'écran
  const [off] = useState(
    () =>
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !(() => {
        try {
          return !!document.createElement('canvas').getContext('webgl2');
        } catch {
          return false;
        }
      })(),
  );
  const geoRef = useRef<Geo | null>(null);
  geoRef.current = geo;
  const placed = geo !== null;

  // position du ballon à l'écran (suit le recadrage « cover » de l'image)
  useEffect(() => {
    if (off) return;
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const g = coverGeo(el.clientWidth, el.clientHeight);
      setGeo(g);
      engine.current?.resize(g);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [off]);

  // le résultat d'un tir (appelé depuis la boucle d'animation)
  const announce = useRef<(o: Outcome) => void>(() => {});
  announce.current = (o) => {
    const s = score.current;
    s.shots += 1;
    const good = o === 'swish' || o === 'in';
    if (good) {
      s.made += 1;
      s.streak += 1;
      vibrate([14, 50, 20]);
    } else {
      s.streak = 0;
      vibrate(8);
    }
    let best = 0;
    try {
      best = Number(localStorage.getItem('hb_ball_record')) || 0;
      if (good && s.streak > best && s.streak >= 3) localStorage.setItem('hb_ball_record', String(s.streak));
    } catch {
      /* rien */
    }
    const record = good && s.streak >= 3 && s.streak > best;
    const text = record ? `Record · ${s.streak} d'affilée` : good && s.streak >= 3 ? `En feu · ${s.streak} d'affilée` : CALLS[o];
    setCall({ text: `${text}  ${s.made}/${s.shots}`, good, n: s.shots });
    setZone(zoneOf(s.streak));
  };

  // la 3D se charge après le film, quand le téléphone a fini de lire la vidéo
  useEffect(() => {
    if (off || !start || !placed || !canvas.current) return;
    let alive = true;
    // sécurité : si la 3D échoue (vieux téléphone, mémoire), l'image du film avec son ballon reste affichée
    const t = window.setTimeout(
      () =>
        void boot().catch(() => {
          if (!alive) return;
          engine.current?.dispose();
          engine.current = null;
          setReady(false);
          setCovered(false);
        }),
      250,
    );
    async function boot() {
      const [THREE, logo] = await Promise.all([import('three'), loadLogo()]);
      if (!alive || !canvas.current || !geoRef.current) return;
      const tex = paintBall(logo);
      const renderer = new THREE.WebGLRenderer({ canvas: canvas.current, alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      // le téléphone reprend la carte graphique (onglet en fond, mémoire) : on rend la main à l'image du film
      const cnv = canvas.current;
      const onLost = (e: Event) => {
        e.preventDefault();
        if (!alive) return;
        setReady(false);
        setCovered(false);
        setFocus(false);
      };
      cnv.addEventListener('webglcontextlost', onLost);
      // AgX comme Blender (ACES rougissait le cuir) ; exposition mesurée contre l'image du film
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 0.55;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-BOX.left, BOX.right, BOX.top, -BOX.bottom, 0.1, 20);
      camera.position.z = 10;
      const map = new THREE.CanvasTexture(tex.color);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      const bumpMap = new THREE.CanvasTexture(tex.bump);
      const mat = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 1.4, roughness: 0.6, metalness: 0 });
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>${GRADE}`);
      };
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat);
      scene.add(ball);
      // éclairage calé sur le film : projecteurs derrière (liseré en haut), lumière chaude de face
      scene.add(new THREE.HemisphereLight(0xffe7cc, 0x0d0a09, 0.38));
      const key = new THREE.DirectionalLight(0xffdcb4, 1.75);
      key.position.set(-0.7, 0.9, 1.4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xfff1de, 3.6);
      rim.position.set(0.25, 1.3, -1.2);
      scene.add(rim);
      const fill = new THREE.DirectionalLight(0x8fa3c8, 0.6);
      fill.position.set(1.2, -0.4, 0.8);
      scene.add(fill);

      // état physique (unités : rayons du ballon)
      const base = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4); // logo face caméra
      const user = new THREE.Quaternion();
      const look = new THREE.Quaternion();
      const tmp = new THREE.Quaternion();
      const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
      let h = 0, vy = 0, wx = 0, wy = 0, squash = 0, squashT = 0;
      let lookX = 0, lookY = 0, lookTX = 0, lookTY = 0;
      let drag: { id: number; x: number; y: number; t0: number; moved: number; hist: { x: number; y: number; t: number }[] } | null = null;
      let shot: Shot | null = null;
      let respawn = 0; // le ballon revient : fondu d'apparition
      let aiming = false;
      /** le dosage : hauteur du doigt rapportée à celle du panier (1 = à hauteur du cercle) */
      // mesuré sur l'écran réel : l'image d'accueil avance doucement (zoom lent) et suit le défilement
      const dose = (g: Geo, clientY: number) => {
        const rr = hitRef.current?.getBoundingClientRect();
        if (!rr) return 0;
        const k = rr.height / (3.4 * g.r); // agrandissement actuel de l'image
        return (rr.top + rr.height / 2 - clientY) / Math.max(1, g.hy * g.r * k);
      };
      let gaugeT = 0;
      const showGauge = (k: number) => {
        const el = gauge.current;
        if (!el) return;
        clearTimeout(gaugeT);
        el.style.opacity = '1';
        el.style.setProperty('--k', String(Math.max(0, Math.min(1.6, k))));
        const w = zoneOf(score.current.streak);
        el.dataset.in = Math.abs(k - 1) <= w ? '1' : '';
      };
      const hideGauge = (k: number) => {
        const el = gauge.current;
        if (!el) return;
        if (k > 0.25) showGauge(k);
        gaugeT = window.setTimeout(() => (el.style.opacity = '0'), 900);
      };
      let raf = 0, last = 0;

      const size = (g: Geo) => {
        renderer.setSize(Math.round(g.r * (BOX.left + BOX.right)), Math.round(g.r * (BOX.top + BOX.bottom)), false);
      };
      size(geoRef.current);

      const draw = () => {
        const sy = 1 - squash, sx = 1 + squash * 0.55;
        const g = geoRef.current!;
        let x = 0, y = h + (sy - 1), k = 1, alpha = respawn > 0 ? 1 - respawn : 1;
        if (shot) {
          const p = toScreen(g, shotAt(shot, shot.t));
          const tm = SHOT_TIMES[shot.outcome];
          x = p.x;
          y = p.y;
          k = p.s;
          alpha = 1 - Math.max(0, Math.min(1, (shot.t - tm.fade) / (tm.end - tm.fade)));
        }
        ball.scale.set(sx * k, sy * k, sx * k);
        ball.position.set(x, y, 0);
        tmp.setFromEuler(new THREE.Euler(lookY, lookX, 0));
        look.copy(tmp);
        ball.quaternion.copy(look).multiply(user).multiply(base);
        renderer.render(scene, camera);
        const w = wrap.current;
        if (w) {
          // au loin, le ballon entre dans le flou du décor (même mise au point que le film) et dans la brume
          const far = 1 - k;
          w.style.opacity = alpha >= 1 ? '' : String(Math.max(0, alpha));
          w.style.filter = far > 0.01 ? `blur(${(far * g.r * 0.055).toFixed(2)}px) brightness(${(1 - far * 0.3).toFixed(3)})` : '';
        }
        const s = shadow.current;
        if (s) {
          const f = Math.min(1, h / 6);
          const gone = shot ? Math.min(1, shot.t / 0.25) : 0;
          s.style.transform = `translate(-50%, -50%) scale(${(1 - f * 0.45) * sx})`;
          s.style.opacity = String(0.85 * (1 - f * 0.7) * (1 - gone) * (respawn > 0 ? 1 - respawn : 1));
        }
      };
      const kick = () => {
        if (!raf) {
          last = performance.now();
          raf = requestAnimationFrame(step);
        }
      };
      const spin = (ax: Vector3, a: number) => {
        tmp.setFromAxisAngle(ax, a);
        user.premultiply(tmp);
      };
      function step(now: number) {
        raf = 0;
        const dt = Math.min(0.033, (now - last) / 1000);
        last = now;
        let moving = false;
        if (shot) {
          shot.t += dt;
          spin(AX, -9 * dt); // effet rétro, comme un vrai tir
          const tm = SHOT_TIMES[shot.outcome];
          if (!shot.told && shot.t >= tm.told) {
            shot.told = true;
            announce.current(shot.outcome);
          }
          if (shot.t >= tm.end + 0.35) {
            // le ballon revient : il retombe du haut, à sa place
            shot = null;
            h = 6.5;
            vy = 0;
            wx = -3;
            wy = 2;
            respawn = 1;
          }
          moving = true;
        }
        if (respawn > 0) {
          respawn = Math.max(0, respawn - dt / 0.18);
          moving = true;
        }
        if (!shot && (h > 0 || vy !== 0)) {
          vy -= G * dt;
          h += vy * dt;
          if (h <= 0) {
            h = 0;
            const impact = -vy;
            if (impact > 5) {
              vy = impact * 0.58;
              squash = Math.min(0.2, impact / 140);
              squashT = 0;
              wx *= 0.8;
              wy *= 0.8;
              if (impact > 14) vibrate(12);
            } else vy = 0;
          }
          moving = true;
        }
        if (squash > 0) {
          squashT += dt;
          const k = squashT / 0.11;
          squash = k < 1 ? Math.sin(k * Math.PI) * Math.max(squash, 0.0001) : 0;
          moving = true;
        }
        if (!drag && !shot && Math.abs(wx) + Math.abs(wy) > 0.02) {
          spin(AX, wx * dt);
          spin(AY, wy * dt);
          const decay = Math.exp(-dt * (h > 0 ? 0.25 : 1.6));
          wx *= decay;
          wy *= decay;
          moving = true;
        }
        const ease = 1 - Math.exp(-dt * 6);
        lookX += (lookTX - lookX) * ease;
        lookY += (lookTY - lookY) * ease;
        if (Math.abs(lookTX - lookX) + Math.abs(lookTY - lookY) > 0.0005) moving = true;
        draw();
        if (moving || drag) kick();
      }

      const toss = (power: number) => {
        if (h > 0.3 || shot) return;
        vy = power;
        wx = -(4 + Math.random() * 5);
        wy = (Math.random() - 0.5) * 8;
        vibrate(8);
        kick();
      };
      const shoot = (aim: number, k = 1) => {
        const g = geoRef.current;
        if (!g || shot) return;
        const outcome = judge(k, aim, score.current.streak);
        if (import.meta.env.DEV) (window as unknown as { __hbShot?: unknown }).__hbShot = { k: +k.toFixed(3), aim: +aim.toFixed(3), outcome, streak: score.current.streak };
        const from = h; // on peut tirer en plein rebond
        h = 0;
        vy = 0;
        squash = 0;
        lookTX = lookTY = 0;
        shot = planShot(g, aim, outcome, from);
        setHint(false);
        setCall(null);
        setFocus(true);
        vibrate(10);
        kick();
      };
      const onMouse = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' || drag || shot) return;
        const g = geoRef.current;
        if (!g) return;
        const r = box.current?.getBoundingClientRect();
        if (!r || r.bottom < 0) return;
        lookTX = Math.max(-1, Math.min(1, (e.clientX - r.left - g.cx) / (r.width * 0.5))) * 0.45;
        lookTY = Math.max(-1, Math.min(1, (e.clientY - r.top - g.cy) / (r.height * 0.6))) * 0.35;
        kick();
      };
      window.addEventListener('pointermove', onMouse, { passive: true });

      engine.current = {
        down(e) {
          if (shot) return;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0, hist: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
          wx = wy = 0;
          try {
            localStorage.setItem('hb_ball_played', '1');
          } catch {
            /* rien */
          }
          kick();
        },
        move(e) {
          if (!drag || e.pointerId !== drag.id) return;
          const g = geoRef.current!;
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          drag.x = e.clientX;
          drag.y = e.clientY;
          drag.moved += Math.abs(dx) + Math.abs(dy);
          const now = performance.now();
          drag.hist.push({ x: e.clientX, y: e.clientY, t: now });
          while (drag.hist.length > 2 && now - drag.hist[0].t > 90) drag.hist.shift();
          // le ballon roule sous le doigt
          spin(AY, dx / g.r);
          spin(AX, dy / g.r);
          // on vise : le titre s'efface (on voit le panier) et la jauge de dosage suit le doigt
          const k = dose(g, e.clientY);
          if (k > 0.25) {
            if (!aiming) {
              aiming = true;
              setFocus(true);
              setHint(false);
            }
            showGauge(k);
          }
          kick();
        },
        up(e) {
          if (!drag || e.pointerId !== drag.id) return;
          const g = geoRef.current!;
          const d = drag;
          drag = null;
          const wasAiming = aiming;
          aiming = false;
          const k = dose(g, e.clientY);
          hideGauge(k);
          const a = d.hist[0], b = d.hist[d.hist.length - 1];
          const dt = Math.max(16, b.t - a.t) / 1000;
          const vx = (b.x - a.x) / dt, vyS = (b.y - a.y) / dt; // px/s
          const upward = -vyS / g.r; // rayons/s vers le haut
          if (d.moved < 10 && performance.now() - d.t0 < 350) {
            toss(19 + Math.random() * 3); // une touche : le ballon saute
            setHint(false);
          } else if (upward > 4 && d.moved > g.r * 0.4 && k > 0.25) {
            // un geste vers le haut : on tire. Le dosage (hauteur du lâcher) et la direction décident
            const deg = ((Math.atan2(vx, -vyS) - Math.atan2(g.hx, g.hy)) * 180) / Math.PI;
            shoot(deg / 22, k);
          } else {
            wy = (vx / g.r) * 0.9;
            wx = (vyS / g.r) * 0.9;
            if (wasAiming) window.setTimeout(() => setFocus(false), 400);
          }
          kick();
        },
        hop() {
          vy = 17;
          wy = 3.5;
          kick();
        },
        shoot,
        resize(g) {
          size(g);
          kick();
        },
        dispose() {
          cancelAnimationFrame(raf);
          window.removeEventListener('pointermove', onMouse);
          cnv.removeEventListener('webglcontextlost', onLost);
          clearTimeout(gaugeT);
          renderer.dispose();
          mat.dispose();
          map.dispose();
          bumpMap.dispose();
          ball.geometry.dispose();
        },
      };
      draw();
      // le fond sans ballon doit être prêt avant de cacher celui du film : aucun saut visible
      const aspect = geoRef.current.aspect;
      const im = new Image();
      im.src = SPOT[aspect].plate;
      await im.decode().catch(() => {});
      if (!alive) return;
      setPlate((p) => ({ ...p, [aspect]: true }));
      setReady(true);
      // le ballon 3D apparaît d'abord PAR-DESSUS celui de l'image (même place, même étalonnage),
      // puis seulement on retire celui de l'image : aucun « saut » au moment où il devient vivant
      window.setTimeout(() => alive && setCovered(true), 420);
      let played = false;
      try {
        played = !!localStorage.getItem('hb_ball_played');
      } catch {
        /* rien */
      }
      window.setTimeout(() => {
        if (!alive) return;
        engine.current?.hop(); // un petit rebond : on comprend qu'il est vivant
        if (!played) setHint(true);
      }, 1100);
    }
    return () => {
      alive = false;
      clearTimeout(t);
      engine.current?.dispose();
      engine.current = null;
    };
  }, [off, start, placed]);

  useEffect(() => {
    if (!hint) return;
    const t = window.setTimeout(() => setHint(false), 10000);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(() => {
    if (!call) return;
    const t = window.setTimeout(() => {
      setCall(null);
      setFocus(false);
    }, 1900);
    return () => clearTimeout(t);
  }, [call]);

  useEffect(() => {
    const el = document.documentElement;
    if (focus) el.setAttribute('data-hb-shot', '');
    else el.removeAttribute('data-hb-shot');
    return () => el.removeAttribute('data-hb-shot');
  }, [focus]);

  // la trajectoire idéale, en pointillés, pour montrer qu'on peut tirer (avec l'indice seulement)
  const guide = useMemo(() => {
    if (!geo) return '';
    const s = planShot(geo, 0, 'swish');
    const pts: string[] = [];
    for (let i = 2; i <= 24; i++) {
      const p = toScreen(geo, shotAt(s, (FLIGHT * i) / 24));
      pts.push(`${(geo.cx + p.x * geo.r).toFixed(1)},${(geo.cy - p.y * geo.r).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [geo]);

  if (off) return null;
  const g = geo;
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  return (
    <div ref={box} className="pointer-events-none absolute inset-0">
      {/* l'image de fin du film, sans le ballon (affichée seulement quand le ballon 3D la recouvre) */}
      <picture>
        <source media="(orientation: portrait)" srcSet={SPOT.port.plate} />
        <img src={SPOT.land.plate} alt="" className={`hb-plan absolute inset-0 h-full w-full ${covered && g && plate[g.aspect] ? 'opacity-100' : 'opacity-0'}`} />
      </picture>
      {g && (
        <>
          <div
            ref={shadow}
            className={covered ? '' : '!opacity-0'}
            style={{ position: 'absolute', borderRadius: '50%', left: g.cx, top: g.gy, width: g.r * 2.5, height: g.r * 0.55, background: 'radial-gradient(closest-side, rgba(0,0,0,0.85), rgba(0,0,0,0.45) 55%, transparent)', transform: 'translate(-50%, -50%)' }}
          />
          {hint && guide && (
            <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              <polyline points={guide} fill="none" stroke="rgba(255,190,90,0.55)" strokeWidth={2} strokeLinecap="round" strokeDasharray="2 9" className="hb-guide" />
            </svg>
          )}
          <div ref={wrap} className="absolute" style={{ left: g.cx - g.r * BOX.left, top: g.cy - g.r * BOX.top, width: g.r * (BOX.left + BOX.right), height: g.r * (BOX.top + BOX.bottom) }}>
            <canvas ref={canvas} aria-hidden className={`h-full w-full transition-opacity duration-[400ms] ease-out ${ready ? 'opacity-100' : 'opacity-0'}`} />
          </div>
          {ready && (
            <div
              ref={hitRef}
              role="button"
              aria-label="Tirer au panier"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  engine.current?.shoot((Math.random() - 0.5) * 0.6, 1 + (Math.random() - 0.5) * 0.2);
                }
              }}
              onPointerDown={(e) => engine.current?.down(e)}
              onPointerMove={(e) => engine.current?.move(e)}
              onPointerUp={(e) => engine.current?.up(e)}
              onPointerCancel={(e) => engine.current?.up(e)}
              className="pointer-events-auto absolute cursor-grab touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber/70 active:cursor-grabbing"
              style={{ left: g.cx - g.r * 1.7, top: g.cy - g.r * 1.7, width: g.r * 3.4, height: g.r * 3.4 }}
            />
          )}
          {/* la jauge de dosage : du ballon jusqu'au-dessus du panier ; la zone lumineuse = lâcher ici */}
          {ready && (
            <div
              ref={gauge}
              aria-hidden
              className="hb-gauge absolute"
              style={{ left: g.cx - g.r * 1.75, top: g.cy - g.hy * g.r * 1.6, height: g.hy * g.r * 1.6, ['--zone' as string]: String(zone), ['--span' as string]: '1.6' }}
            >
              <span className="hb-gauge-zone" />
              <span className="hb-gauge-fill" />
              <span className="hb-gauge-tip" />
            </div>
          )}
          {call && (
            <div key={call.n} className="hb-call absolute whitespace-nowrap" style={{ left: g.cx + g.hx * g.r, top: g.cy - (g.hy + 1.9) * g.r }}>
              <span className={`rounded-full px-3 py-1.5 font-cond text-sm font-extrabold uppercase tracking-[0.18em] ring-1 backdrop-blur ${call.good ? 'bg-amber text-ink ring-amber' : 'bg-black/55 text-chalk/90 ring-white/15'}`}>
                {call.text}
              </span>
            </div>
          )}
          {hint && (
            <div className="absolute flex items-center gap-2 whitespace-nowrap" style={{ left: g.cx + g.r * 1.45, top: g.cy - g.r * 0.55 }}>
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber" />
              </span>
              <span className="rounded-full bg-black/55 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/90 ring-1 ring-white/15 backdrop-blur">
                {touch ? 'Glisse jusqu’au panier et lâche' : 'Tire-le jusqu’au panier et lâche'}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
