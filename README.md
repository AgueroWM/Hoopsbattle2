# HOOPS BATTLE · V3

« Le week-end des champions ». Le site officiel du tournoi de basket de Pointe-Noire.

## Lancer

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # vérification des types et build de production dans dist/
npm run test:sql:nouveau  # teste le schéma du nouveau projet Supabase (Édition II) sur un Postgres embarqué
npm run test:sql          # teste les anciennes migrations (projet V1, référence)
```

Le site est branché sur le projet Supabase de l'Édition II (`.env.local`, modèle dans `.env.example`). Sans ce fichier, il tourne en **mode démo** avec les vraies données de l'Édition I. Tant que la base est vide, il affiche aussi l'archive de l'Édition I, sans erreur.
- **[VISION.md](./VISION.md)** : à quoi ressemble l'Édition II quand tout marche, et qui fait quoi.
- **[JOUR-J.md](./JOUR-J.md)** : le jour du match (écran géant, Twitch, staff).
- **[supabase/nouveau-projet/README.md](./supabase/nouveau-projet/README.md)** : la base de l'Édition II, pas à pas (rôles, tolérance aux erreurs, mise en ligne).

## Pages et liens utiles

| URL | Contenu |
|---|---|
| `/` | L'intro au premier passage de la session, puis l'accueil qui prolonge le film : 4 portes (Live, Matchs et stats, Joueurs, Équipes), la Battle des tribunes, la saison, l'expérience live, l'hommage |
| `/edition-1` | Standing ovation : champion, finale, cinq majeur, records de l'Édition I |
| `/ecran` | **Écran géant** au terrain (plein écran, QR code, réactions des téléphones). `?demo=1` pour la démo |
| `/overlay` | **Incrustation Twitch** (source navigateur OBS, fond transparent). `?demo=1` pour régler |
| `/?intro` | Rejoue l'intro (elle ne passe qu'une fois par session d'onglet). `?intro=cinema` ou `?intro=shoot` force une version. Sur ordinateur, le lien « Revoir le film » de l'accueil fait la même chose |
| `/live` | Live center : direct Twitch, score, fil du match, réactions, vote MVP |
| `/live?demo=1` | Rejoue la finale de l'Édition I comme si elle était en direct |
| `/match/26` | La finale : feuille de match, duel d'équipes, partage du résultat |
| `/joueur/36` | Carte holographique d'un joueur, et carte Story / Post à partager |
| `/joueur/36?match=26` | Ouvre directement la carte « mon match » à partager |
| `/joueurs`, `/equipes`, `/matchs` | Classements, équipes, calendrier et tableau final |
| `/match/26/film` | **Le film du match** : une story de 8 écrans écrite avec les vraies stats (tout match terminé) |
| `/tribunes` | **La Battle des Tribunes** (prototype) : choisir sa tribune, carte de supporter, duel à l'écran. Duel et classement simulés, et marqués comme tels |
| `/staff` | Console de saisie des stats (comptes staff uniquement) |

### Organisation et Labo

| URL | Contenu |
|---|---|
| `/admin` | **Espace organisation** : tableau de bord « prêt pour le jour J », dates et lieu, équipes, joueurs, calendrier, régie, comptes staff. Sans Supabase, il tourne en démo (les changements restent sur l'appareil) |
| `/admin/regie` | **Régie** de l'écran géant : message, équipe à l'honneur, faites du bruit, partenaires, pause, bandeau |
| `/ecran?apercu=1` | L'écran géant sans bouton plein écran (utilisé par l'aperçu de la régie) |
| `/labo` | **Le Labo** : toutes les nouvelles idées (avant, pendant, après le tournoi), leur état et ce qu'il reste à brancher |
| `/labo/intro` | Les 2 intros côte à côte (Cinéma, Tire pour entrer), mesurées sur l'appareil, avec choix de la version par défaut |
| `/design` | **Le design system** : principes, couleurs, polices, composants réels, mouvement, formats, voix |

## Où changer quoi

- **Dates, édition en cours, chaîne Twitch, partenaires :** `src/config/event.ts`.
- **Couleurs, polices, effets :** `src/index.css`, dans le bloc `@theme`.
- **Calcul des notes OVR, badges et records :** `src/lib/stats.ts`.
- **Cartes à partager (rendu canvas 1080×1920 / 1080×1350) :** `src/lib/share.ts`.
- **Scène 3D de l'intro « Tire pour entrer » :** `src/three/`. Même ballon (logo HOOPS BATTLE), même terrain et même panneau LED que le film Cinéma. Le moteur 3D ne se télécharge que si cette intro est jouée.
- **Les intros :** `src/intros/` (liste et textes dans `registry.ts`). La vidéo de l'intro Cinéma et les images de l'accueil (`hero-16x9.webp`, `hero-9x16.webp`, `door-*.webp`) sont dans `public/intro/` ; pour les refaire : [blender/README.md](./blender/README.md).
- **Le film du match (choix des écrans et des phrases) :** `src/lib/film.ts` ; l'affichage : `src/pages/Film.tsx`.
- **L'espace organisation :** `src/pages/Admin.tsx` et `src/admin/` (la liste « prêt pour le jour J » est dans `src/admin/readiness.ts`).
- **Base de données :** `supabase/nouveau-projet/` (Édition II). `supabase/migrations/` = ancien projet V1, pour référence.

## Stack

Vite, React 19, TypeScript, Tailwind v4, React Three Fiber, Motion et Supabase (temps réel, Auth, RPC).

## Poids et vitesse

- **Accueil : environ 520 Ko** au total (code, polices, images), contre environ 890 Ko avant. Le moteur 3D (240 Ko compressés) n'est plus chargé sur l'accueil : seulement si l'intro « Tire pour entrer » est jouée.
- **L'image du haut de l'accueil** est la dernière image du film Cinéma (54 Ko en paysage, 41 Ko en portrait) : pas de 3D en direct, donc fluide même sur un petit téléphone.
- **Les données de la base ne ralentissent pas l'accueil :** au démarrage, le site lit les équipes, joueurs, matchs et feuilles de stats (quelques dizaines de Ko, même avec l'Édition I). Le fil des actions (`plays`), qui grossit à chaque match, ne se charge que pour les matchs en cours, puis à l'ouverture d'une page de match. Les lectures vont page par page (Supabase plafonne à 1 000 lignes par requête), donc rien n'est tronqué quand l'historique grandit.
- **Pendant un match,** un panier ne recharge que les données de ce match, pas toute la table.
