# L'intro « Cinéma » : refaire la vidéo avec Blender

L'intro Cinéma du site est une **vidéo pré-calculée** : un terrain extérieur de nuit à Pointe-Noire, trois projecteurs qui s'allument, un ballon qui rebondit vers la caméra. Tout est aux couleurs du tournoi : **le logo HOOPS BATTLE est imprimé sur le ballon** (il s'arrête face à la caméra à la dernière image), **sur la planche du panier** et sur **le bandeau LED** derrière le panier. Le titre « HOOPS BATTLE » n'est **pas** dans la vidéo : le site le pose par-dessus en HTML (il reste net et se modifie sans refaire le rendu).

La dernière image du film sert aussi d'**image d'accueil** : quand le film se termine, l'accueil affiche exactement la même image, donc on ne voit pas de coupure.

Le site utilise deux fichiers :

| Fichier | Format | Utilisé sur |
|---|---|---|
| `public/intro/cinema-16x9.mp4` | 1920 × 1080, paysage | ordinateurs, tablettes à l'horizontale |
| `public/intro/cinema-9x16.mp4` | 1080 × 1920, portrait | téléphones |

Si la vidéo met plus de 2,2 secondes à démarrer (connexion lente), le site affiche à la place l'affiche du film (`hero-*.webp`, quelques dizaines de Ko) avec le titre, puis ouvre l'accueil.

## Ce qu'il faut installer

- **Blender 5** (gratuit : blender.org). Le script a été écrit pour Blender 5.x avec le moteur EEVEE.
- **Python 3** avec `numpy` et `Pillow` : `pip install numpy pillow`.
- **ffmpeg** (pour encoder la vidéo). S'il n'est pas dans le PATH, donne son chemin avec `--ffmpeg`.

## Les 3 étapes

Toutes les commandes se lancent depuis le dossier `hoops-edition-3`.

### 1. Fabriquer les textures (une seule fois)

```bash
python blender/make_textures.py blender/tex
```

Crée :

- les marquages du terrain (`court.png`) et la silhouette d'arbres derrière (`treeline.png`) ;
- `logo.png` : le logo HOOPS BATTLE détouré (fond blanc retiré), pris dans `public/brand/logo_hoops_game.jpg`. Il est imprimé sur le ballon et sur la planche ;
- `banner.png` : le bandeau LED (logo, « HOOPS BATTLE », « LE WEEK-END DES CHAMPIONS »).

Pour changer de logo, remplacez `public/brand/logo_hoops_game.jpg` (logo sur fond blanc) et relancez cette commande.

### 2. Rendre les images avec Blender

Paysage (ordinateur) :

```bash
blender -b -P blender/intro_cinema.py -- --tex blender/tex --out blender/frames-land --aspect land
```

Portrait (téléphone) :

```bash
blender -b -P blender/intro_cinema.py -- --tex blender/tex --out blender/frames-port --aspect port
```

- L'animation fait 120 images (4 secondes à 30 images par seconde).
- `--samples 64` règle la qualité (plus haut = plus beau mais plus lent).
- Pour tester vite, `--frames 10,34,92` ne rend que ces images.
- `--save scene.blend` enregistre la scène pour l'ouvrir dans Blender et la retoucher à la main.
- `--led 2.2` règle la luminosité du bandeau LED (plus haut = plus lumineux).
- Le logo du ballon est orienté automatiquement : le script calcule la rotation pour qu'il soit droit et face à la caméra quand le ballon s'arrête. Si vous changez la trajectoire ou la caméra, rien à régler.
- `--dump mesures.json --dump-only` ne rend rien : il écrit où se trouvent le ballon et le cercle du panier à la dernière image (avec `--tex` en chemin absolu). Si vous changez la caméra ou le panier, recopiez ces valeurs dans `SPOT` en haut de `src/components/HeroBall.tsx` : c'est ce qui place le ballon 3D de l'accueil et vise le panier quand on tire.

### 3. Étalonner et encoder en MP4

```bash
python blender/finish_video.py blender/frames-land public/intro/cinema-16x9.mp4 --crf 24
python blender/finish_video.py blender/frames-port public/intro/cinema-9x16.mp4 --crf 23
```

Ce script ajoute le halo des projecteurs, l'étalonnage aux couleurs HOOPS BATTLE (noirs bleu nuit, lumières chaudes) et encode une vidéo qui démarre avant la fin du téléchargement. `--crf` règle le poids : plus le chiffre est haut, plus le fichier est léger (et un peu moins net). Entre 22 et 26, c'est bien.

### 4. Les images de l'accueil

Le même script étalonne aussi une image seule (même rendu que la vidéo) quand on lui donne un `.png` :

```bash
python blender/finish_video.py blender/frames-land/0120.png public/intro/hero-16x9.webp --crf 90
python blender/finish_video.py blender/frames-port/0120.png public/intro/hero-9x16.webp --crf 90
```

Ici `--crf` est la qualité WebP (0 à 100). **Refaites ces deux images à chaque nouveau rendu** : c'est ce qui garantit que la fin du film et l'accueil sont identiques. Les vignettes des portes « Le live » et « Matchs et stats » (`public/intro/door-live.webp`, `door-matchs.webp`, 600 × 800) sont des recadrages des images 95 et 40 du film paysage.

## Vérifier

1. `npm run build` puis `npx vite preview`.
2. Ouvre `/labo/intro` : joue « Cinéma » et regarde le temps avant la première image, la fluidité et le poids mesurés sur ton appareil.
3. Ouvre `/?intro=cinema` sur un téléphone pour la voir en vrai.

## Changer l'histoire

La scène entière (projecteurs, trajectoire du ballon, couleurs, caméra) est décrite dans `blender/intro_cinema.py`, commentée en français. Le moment où le titre apparaît est réglé côté site, dans `src/intros/IntroCinema.tsx` (`TITLE_AT`, en secondes).
