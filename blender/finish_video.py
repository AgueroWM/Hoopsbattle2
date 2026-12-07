"""Finition des images rendues par Blender puis encodage en MP4 (H.264, lisible partout).

- halo autour des projecteurs (bloom) ;
- étalonnage : noirs bleu nuit, hautes lumières chaudes (couleurs HOOPS BATTLE) ;
- encodage avec faststart (la lecture démarre avant la fin du téléchargement).

Usage : python blender/finish_video.py <dossier_frames> <sortie.mp4> [--crf 24] [--ffmpeg chemin]
Le grain de pellicule n'est PAS ajouté ici (il alourdirait la vidéo) : le site le pose en CSS.
"""
import glob
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
args = sys.argv[3:]
crf = args[args.index('--crf') + 1] if '--crf' in args else '24'
ffmpeg = args[args.index('--ffmpeg') + 1] if '--ffmpeg' in args else 'ffmpeg'


SHADOW = np.array([0.020, 0.028, 0.060])   # bleu nuit
HIGH = np.array([1.0, 0.93, 0.84])          # ambre doux


def blur(a, radius, down=4):
    h, w = a.shape[:2]
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).resize((w // down, h // down), Image.BILINEAR)
    im = im.filter(ImageFilter.GaussianBlur(radius / down)).resize((w, h), Image.BILINEAR)
    return np.asarray(im).astype(np.float32) / 255.0


def grade(path):
    """Halo des projecteurs + étalonnage HOOPS BATTLE. Renvoie une image PIL."""
    img = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255.0
    h = img.shape[0]
    lum = img @ np.array([0.2126, 0.7152, 0.0722])
    bright = img * np.clip((lum - 0.62) / 0.38, 0, 1)[..., None]
    bloom = 0.42 * blur(bright, h * 0.008) + 0.32 * blur(bright, h * 0.025) + 0.26 * blur(bright, h * 0.07, 8)
    img = img + bloom * 0.9
    # contraste doux + teinte
    img = np.clip((img - 0.03) / 0.97, 0, 1)
    img = img * img * (3 - 2 * img) * 0.5 + img * 0.5
    lum = (img @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    img = img + SHADOW * (1 - lum) ** 3 * 0.9
    img = img * (HIGH * lum + (1 - lum))
    return Image.fromarray(np.clip(img * 255 + 0.5, 0, 255).astype(np.uint8))


# Image fixe (affiche de l'accueil) : python blender/finish_video.py image.png sortie.webp
if src.lower().endswith('.png'):
    grade(src).save(out, quality=int(crf) if '--crf' in args else 82, method=6)
    print(f'{out} : {os.path.getsize(out) / 1024:.0f} Ko')
    sys.exit(0)

frames = sorted(glob.glob(os.path.join(src, '[0-9][0-9][0-9][0-9].png')))
post = os.path.join(src, 'post')
os.makedirs(post, exist_ok=True)
for i, f in enumerate(frames):
    grade(f).save(os.path.join(post, f'{i + 1:04d}.png'))
    if i % 20 == 0:
        print(f'finition {i + 1}/{len(frames)}')

cmd = [ffmpeg, '-y', '-framerate', '30', '-i', os.path.join(post, '%04d.png'), '-c:v', 'libx264', '-preset', 'veryslow', '-crf', crf,
       '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-tune', 'film', '-an', out]
subprocess.run(cmd, check=True, capture_output=True)
print(f'{out} : {os.path.getsize(out) / 1024:.0f} Ko')
