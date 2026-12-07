"""Textures de la scène d'intro (à lancer avec le Python système : PIL + numpy).
   - court.png    : marquages du terrain (FIBA), vus du dessus, 1 px = 1 cm
   - treeline.png : silhouette d'arbres / palmiers derrière le terrain
Usage : python blender/make_textures.py <dossier_sortie>
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), 'tex')
os.makedirs(out, exist_ok=True)

# ---------- terrain : plan 24 m (x) × 36 m (y), terrain 15 × 28 centré ----------
W, H = 2400, 3600
S = 100  # px par mètre
def P(x, y):
    return ((x + 12) * S, (18 - y) * S)

img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
WHITE = (236, 233, 224, 255)
RED = (150, 38, 40, 255)
LW = 6  # 6 cm

def line(a, b):
    d.line([P(*a), P(*b)], fill=WHITE, width=LW)

def arc(cx, cy, r, a0, a1, steps=180):
    pts = [P(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / steps)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / steps))) for i in range(steps + 1)]
    d.line(pts, fill=WHITE, width=LW, joint='curve')

# raquettes peintes (rouge, comme le terrain de l'Édition I)
for sgn in (1, -1):
    y0, y1 = 14 * sgn, (14 - 5.8) * sgn
    d.rectangle([P(-2.45, max(y0, y1)), P(2.45, min(y0, y1))], fill=RED)
# rond central peint
cx, cy = P(0, 0)
d.ellipse([cx - 180, cy - 180, cx + 180, cy + 180], fill=RED)

# lignes
for a, b in [((-7.5, -14), (7.5, -14)), ((-7.5, 14), (7.5, 14)), ((-7.5, -14), (-7.5, 14)), ((7.5, -14), (7.5, 14)), ((-7.5, 0), (7.5, 0))]:
    line(a, b)
arc(0, 0, 1.8, 0, 360)
for sgn in (1, -1):
    base = 14 * sgn
    ft = (14 - 5.8) * sgn
    basket = (14 - 1.575) * sgn
    for x in (-2.45, 2.45):
        line((x, base), (x, ft))
    line((-2.45, ft), (2.45, ft))
    # cercle des lancers francs (moitié extérieure)
    arc(0, ft, 1.8, 180, 360) if sgn > 0 else arc(0, ft, 1.8, 0, 180)
    # ligne à 3 points
    yj = basket - sgn * math.sqrt(6.75 ** 2 - 6.6 ** 2)
    for x in (-6.6, 6.6):
        line((x, base), (x, yj))
    ang = math.degrees(math.asin(6.6 / 6.75))
    if sgn > 0:
        arc(0, basket, 6.75, 270 - ang, 270 + ang, 400)
    else:
        arc(0, basket, 6.75, 90 - ang, 90 + ang, 400)
    # zone de non-charge
    arc(0, basket, 1.25, 180, 360) if sgn > 0 else arc(0, basket, 1.25, 0, 180)

# usure : la peinture s'écaille un peu (béton extérieur)
a = np.array(img).astype(np.float32)
rng = np.random.default_rng(7)
noise = rng.random((H // 4, W // 4)).astype(np.float32)
noise = np.array(Image.fromarray((noise * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3))) / 255.0
speck = rng.random((H, W)).astype(np.float32)
wear = np.clip(0.55 + noise * 0.6, 0, 1) * np.where(speck < 0.06, 0.35, 1.0)
a[..., 3] *= wear
Image.fromarray(a.astype(np.uint8)).save(os.path.join(out, 'court.png'))

# ---------- silhouette d'arbres (4096 × 1024, alpha) ----------
TW, TH = 4096, 1024
t = Image.new('L', (TW, TH), 0)
td = ImageDraw.Draw(t)
rng = np.random.default_rng(3)
base = TH * 0.78
x = 0
while x < TW:
    r = rng.uniform(40, 130)
    h = base - rng.uniform(80, 420)
    td.ellipse([x - r, h - r, x + r, h + r], fill=255)
    td.rectangle([x - r, h, x + r, TH], fill=255)
    x += rng.uniform(25, 90)
# palmiers
for px in rng.uniform(200, TW - 200, 9):
    top = base - rng.uniform(520, 760)
    lean = rng.uniform(-60, 60)
    td.line([(px, TH), (px + lean, top)], fill=255, width=int(rng.uniform(10, 16)))
    for k in range(9):
        ang = math.radians(rng.uniform(-170, -10))
        L = rng.uniform(140, 230)
        pts = []
        for i in range(12):
            s = i / 11
            pts.append((px + lean + math.cos(ang) * L * s, top + math.sin(ang) * L * s + 90 * s * s))
        td.line(pts, fill=255, width=int(rng.uniform(8, 14)), joint='curve')
t = t.filter(ImageFilter.GaussianBlur(1.2))
rgba = Image.merge('RGBA', (Image.new('L', (TW, TH), 0),) * 3 + (t,))
rgba.save(os.path.join(out, 'treeline.png'))
# ---------- logo HOOPS BATTLE détouré ----------
# Tout le blanc du logo devient transparent, y compris À L'INTÉRIEUR (creux des O, P, A, B,
# coutures du ballon) : le logo n'a aucun élément blanc voulu.
# Méthode « couleur vers alpha » (comme dans GIMP) : un pixel est d'autant plus transparent
# qu'il est proche du blanc, et sa couleur est « dé-mélangée » du blanc pour éviter un liseré clair.
from PIL import ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src_logo = Image.open(os.path.join(ROOT, 'public', 'brand', 'logo_hoops_game.jpg')).convert('RGB')
c = np.asarray(src_logo).astype(np.float32) / 255.0
a0 = (1.0 - c).max(-1)                         # 0 = blanc pur, 1 = couleur franche
a0 = np.maximum(a0, 1e-4)
pure = 1.0 - (1.0 - c) / a0[..., None]          # couleur sans le blanc mélangé
pure = np.clip(pure, 0, 1)
LO, HI = 0.07, 0.5                              # bruit JPEG en dessous de LO ; opaque au-dessus de HI
alpha = np.clip((a0 - LO) / (HI - LO), 0, 1)
col = np.where((alpha >= 1)[..., None], c, pure)  # les aplats gardent leur couleur d'origine
rgba = np.dstack([col, alpha])
logo = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA')
# Le logo officiel déjà détouré (fond transparent propre) est prioritaire : le détourage
# automatique du JPEG laissait un aplat rouge sombre derrière « HOOPS BATTLE » sur le ballon.
clean = os.path.join(ROOT, 'public', 'brand', 'logo-hb-transparent.png')
if os.path.exists(clean):
    logo = Image.open(clean).convert('RGBA')
    # bords nets : on supprime les franges presque transparentes (halo gris des anciens détourages)
    la = np.asarray(logo).astype(np.float32)
    la[..., 3] = np.where(la[..., 3] < 24, 0, la[..., 3])
    logo = Image.fromarray(la.astype(np.uint8), 'RGBA')
logo = logo.crop(logo.getbbox())
logo.save(os.path.join(out, 'logo.png'))

# ---------- panneau LED derrière le panier (comme au bord des terrains) ----------
BW, BH = 4096, 196
banner = Image.new('RGB', (BW, BH), (6, 12, 32))
bd = ImageDraw.Draw(banner)
for yy in range(BH):  # léger dégradé vertical
    k = 1 - abs(yy - BH / 2) / (BH / 2)
    bd.line([(0, yy), (BW, yy)], fill=(int(8 + 14 * k), int(14 + 20 * k), int(40 + 46 * k)))
fnt_big = ImageFont.truetype('C:/Windows/Fonts/impact.ttf', 118)
fnt_small = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 40)
emb = logo.resize((int(logo.width * (BH - 22) / logo.height), BH - 22), Image.LANCZOS)
x = 30
while x < BW:
    banner.paste(emb, (x, 11), emb)
    x += emb.width + 34
    bd.text((x, 18), 'HOOPS', font=fnt_big, fill=(244, 241, 234))
    x += int(bd.textlength('HOOPS ', font=fnt_big))
    bd.text((x, 18), 'BATTLE', font=fnt_big, fill=(224, 24, 90))
    x += int(bd.textlength('BATTLE', font=fnt_big)) + 40
    bd.text((x, 70), 'LE WEEK-END DES CHAMPIONS', font=fnt_small, fill=(247, 168, 35))
    x += int(bd.textlength('LE WEEK-END DES CHAMPIONS', font=fnt_small)) + 60
banner.save(os.path.join(out, 'banner.png'))

print('textures OK ->', out)
