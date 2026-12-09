# HOOPS BATTLE · Édition III

Le site officiel du HOOPS BATTLE, le tournoi de basket de Pointe-Noire : **[www.hoopscg.com](https://www.hoopscg.com)**.

Édition III : les 12, 13 et 19 décembre 2026, au Terrain Omega Sport (centre-ville, en face du Zanzi).

## Ce que fait le site

- **Accueil** : l'affiche du tournoi en version numérique, le compte à rebours, puis le match en cours dès le coup d'envoi.
- **Matchs** : le programme, les scores en direct et les résultats ; chaque match a sa feuille de stats et son « film » à partager.
- **Live** : le direct YouTube du match avec le score, le fil des actions et les fautes, mis à jour en temps réel.
- **Joueurs, équipes et classements** : cartes des joueurs, notes OVR, et les « trônes » par catégorie. Le classement « par match » ramène chaque match à la même durée, tient compte de la difficulté du tour et de la régularité.
- **Slam dunk** : le concours en direct ; le public vote depuis son téléphone. Le format (nombre de juges, tours, vote du public) se règle le jour même.
- **Archives** : les éditions précédentes (`/edition-1`, `/edition-2`).

L'espace organisation (pilotage, saisie des stats, équipes, joueurs, calendrier, slam dunk) est réservé au staff : son adresse n'est pas publiée ici.

## Lancer

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # vérification des types, build de production dans dist/, sitemap
```

Les deux valeurs de connexion à la base sont publiques (URL du projet et clé « publishable ») : elles sont dans `src/lib/supabase.ts` et peuvent être remplacées par `.env.local` (modèle : `.env.example`). Aucune clé secrète ne doit se trouver dans le code. Les actions du staff demandent une connexion.

## Tests

| Commande | Ce qui est vérifié |
|---|---|
| `npm run test:data` | Les données publiques (équipes, joueurs, matchs) |
| `npm run test:sql:nouveau` | Le schéma complet de la base sur un PostgreSQL embarqué |
| `npm run test:programme` | Le programme officiel, la qualification des vainqueurs, fautes et clôture |
| `npm run test:scenarios` | Une correction après la fin d'un match qui change le vainqueur, et la reprise de l'import des effectifs |
| `npm run test:remise` | La remise à zéro après les essais |
| `npm run test:codes` | La création des accès par code |
| `npm run test:sql:connexions` | Deux statisticiens sur le même match (PostgreSQL réel, voir l'en-tête du fichier) |
| `npm run test:sql` | Les anciennes migrations, pour référence |

## Où changer quoi

- **Dates, horaires de l'affiche, lieu, liens :** `src/config/event.ts`.
- **Options activées ou non (pronostics, MVP du public, feed…) :** `src/config/features.ts`.
- **Couleurs, polices, effets :** `src/index.css`, dans le bloc `@theme`.
- **Notes OVR, classements et records :** `src/lib/stats.ts`.
- **Slam dunk (format, étapes, votes) :** `src/lib/dunk.ts`, la régie dans `src/admin/DunkRegie.tsx`.
- **Console de saisie des stats :** `src/pages/Staff.tsx`.
- **Espace organisation :** `src/pages/Admin.tsx` et `src/admin/`.

## Base de données (Supabase)

- **Migrations appliquées :** `supabase/edition-2-cli/supabase/migrations/`, dans l'ordre des dates.
- **Fichiers pour l'organisation**, à lancer dans Supabase → SQL Editor :
  - `supabase/compte-statisticien.sql` : créer ou changer le code d'accès du staff ;
  - `supabase/horaires-affiche.sql` : caler les premiers matchs sur les horaires de l'affiche ;
  - `supabase/remise-a-zero-apres-tests.sql` : effacer les essais avant le premier match.

## Stack

Vite, React 19, TypeScript, Tailwind v4, Motion et Supabase (temps réel, Auth, RPC). Hébergement : Vercel.
