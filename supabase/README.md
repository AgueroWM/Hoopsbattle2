# HOOPS BATTLE : le backend (base de données Supabase)

> ## ⚠️ Nouveau projet pour l'Édition II
> L'Édition II utilise un **nouveau projet Supabase, séparé** : **Hoop's game 2** (`lsphxcjnrfthklwxfdkp`).
> Tout ce qu'il faut est dans **[nouveau-projet/README.md](./nouveau-projet/README.md)** (3 fichiers SQL, 10 minutes).
>
> Le guide ci-dessous concerne l'**ancien projet V1** (`kmmtqwawpfowytwskotl`) : il reste comme référence, on n'y touche plus.

> **Tout ce qui concerne le backend est dans ce dossier `supabase/`** :
> - `migrations/` : les scripts SQL, à lancer dans l'ordre **000 → 001 → 003 → 004**, puis **002** le jour de la bascule ;
> - `test-migrations.mjs` : le test automatique (`npm run test:sql`) ;
> - ce guide.

Ce guide se suit dans l'ordre, sans connaissances techniques particulières.
Durée : environ 20 minutes. Projet Supabase : **`kmmtqwawpfowytwskotl`**.

> **Ce qui ne change pas.** Les étapes 1 à 4 (2 bis et 2 ter comprises) ne font qu'**ajouter** des choses.
> Aucune donnée n'est supprimée et la V1 continue de fonctionner.
> Seule l'étape 6 (sécurité) coupe l'ancienne admin V1. On la fait le jour où l'on bascule sur la V3.

---

## 0. Avant de commencer : faire une sauvegarde

1. Ouvrez https://supabase.com/dashboard/project/kmmtqwawpfowytwskotl.
2. Allez dans **Database → Backups**.
   - Si une sauvegarde de moins de 24 h existe, passez à l'étape 1.
   - Sinon (offre gratuite), faites un export des tables. Allez dans **Table Editor**, ouvrez chaque table (`teams`, `players`, `matches`, `player_stats`, `highlights`) et cliquez **Export → CSV**. Rangez les fichiers dans un dossier daté.

### Les données de la V1 : on les garde, elles ne ralentissent rien

- **Elles servent :** les équipes, joueurs, matchs et stats de l'Édition I sont l'historique que le site affiche (palmarès, records, cartes joueurs, page Édition I). Les supprimer effacerait l'Édition I du site.
- **Elles ne pèsent pas :** au démarrage, le site lit quelques dizaines de Ko. Le seul contenu qui grossit vraiment, le fil des actions de chaque match (`plays`), n'est lu que pour les matchs en cours ou à l'ouverture d'une page de match.
- **La sauvegarde de la V1 :** l'export CSV ci-dessus (la base), plus le dossier `hoops-game-hub (24)` à côté de ce projet (le code de la V1). Pour une copie hors de l'ordinateur, zippez ce dossier avec les CSV et rangez-le sur un Drive.
- **Pour une copie complète de la base en un seul fichier** (structure + données), Supabase donne la commande dans **Project Settings → Database → Connection string** : `pg_dump "<la chaîne de connexion>" > hoops-v1-AAAA-MM-JJ.sql`. Facultatif : les CSV suffisent pour retrouver les données.

---

## 1. Inspection (lecture seule)

1. Allez dans **SQL Editor → New query**.
2. Copiez tout le contenu de `supabase/migrations/000_inspect.sql`, collez-le et cliquez **Run**.
3. Ce script ne modifie rien. Il affiche la structure réelle de la base.
4. **Facultatif :** gardez les résultats pour une double vérification.

---

## 2. Fondations V3

1. **SQL Editor → New query**.
2. Copiez **tout** le fichier `supabase/migrations/001_v3_foundation.sql`, puis cliquez **Run**.
3. Le message attendu est `Success. No rows returned`.

Ce script ajoute :

| Élément | À quoi ça sert |
|---|---|
| Table `editions` et colonne `matches.edition_id` | Séparer l'Édition I et l'Édition II. Les matchs existants sont rangés automatiquement en Édition I. |
| Table `staff` et fonction `is_staff()` | Les comptes autorisés à saisir les stats. Remplace le code PIN « 2026 » qui était lisible par tout le monde dans le code de la V1. |
| Table `plays` | Le fil du match, action par action. Le score, les fautes et la feuille de stats se recalculent **automatiquement** à chaque action. |
| Fonctions `record_play`, `undo_last_play`, `delete_play` | Utilisées par la console de saisie `/staff`. Elles évitent les doublons, même quand le réseau coupe. |
| Table `fan_votes`, fonction `cast_vote`, vue `fan_vote_counts` | Le vote MVP du public : un vote par téléphone et par match. Le vote ouvre au coup d'envoi et ferme 24 h après la fin du match. |
| Table `predictions`, fonction `cast_prediction`, vue `prediction_counts` | Les pronostics « qui va gagner ? », fermés au coup d'envoi. |
| Temps réel sur `plays`, `matches`, `player_stats` et `players` | Le site se met à jour en direct, sans recharger la page. |

En cas d'erreur, rien n'est appliqué : tout ou rien. Copiez le message d'erreur pour l'analyser.
Relancer le script une deuxième fois est sans danger.

---

## 2 bis. Édition II : dates et équipes

1. **SQL Editor → New query**, copiez tout `supabase/migrations/003_edition2.sql` → **Run**.
2. Dès lors, tout se gère **sans toucher au code**, dans **Table Editor** :
   - table **`editions`**, ligne `id = 2` : remplissez `starts_on`, `ends_on` (dates), `kickoff` (date + heure du premier match) et `venue` (le lieu).
     → le site affiche les dates partout et lance le **compte à rebours**.
   - table **`teams`** : ajoutez chaque nouvelle équipe (`name`, `short_name` = code en 3 lettres, `color` = couleur en `#RRGGBB`, `logo_url`).
   - table **`edition_teams`** : une ligne `edition_id = 2`, `team_id = <id de l'équipe>` par équipe annoncée.
     → l'équipe apparaît **immédiatement** sur l'accueil et la page Équipes (pratique pour une annonce équipe par équipe sur Instagram).
   - table **`matches`** : le calendrier (`team_a_id`, `team_b_id`, `start_time`, `status = scheduled`, `edition_id = 2`).

> **Plus simple, après l'étape 2 ter :** tout ce qui précède se fait depuis l'**espace organisation** du site, `/admin`
> (formulaires en français, aperçu en direct, envoi des logos et photos), sans ouvrir Table Editor.
> Il faut pour cela que le site soit branché sur la base (étape 4) et que vous ayez un compte **admin** (étape 3).

---

## 2 ter. Espace organisation et régie de l'écran géant

1. **SQL Editor → New query**, copiez tout `supabase/migrations/004_admin_regie.sql` → **Run**.
2. Le message attendu est `Success. No rows returned`. Relancer le script est sans danger.

Ce script ajoute :

| Élément | À quoi ça sert |
|---|---|
| Table `screen_state` (une seule ligne) | Ce que l'écran géant affiche quand la **régie** prend la main (`/admin/regie`) : message, équipe à l'honneur, « faites du bruit », partenaires, pause, bandeau. L'écran change en moins d'une seconde, même piloté depuis un autre téléphone. |
| Droits plus fins sur `teams`, `editions`, `edition_teams` | Seuls les comptes **admin** peuvent créer, modifier ou retirer une équipe, changer les dates ou annoncer une équipe. La table de marque (`scorer`) garde le score, les joueurs et le direct. |
| Fonctions `staff_list` et `staff_upsert` | La page **Comptes du staff** de `/admin` : voir qui a accès et changer un rôle, sans SQL. Un admin ne peut pas retirer le dernier admin. |
| Envoi d'images dans `hoops-media` | Le staff connecté peut envoyer les logos (`teams/`) et les photos de joueurs (`players/`) depuis `/admin`. |

> **La V1 n'est pas touchée.** Les nouveaux droits ne s'appliquent qu'aux comptes connectés : l'ancienne admin (code PIN) fonctionne comme avant jusqu'à l'étape 6.

---

## 3. Créer les comptes staff (les personnes qui saisissent les stats)

Pour chaque personne :

1. Allez dans **Authentication → Users → Add user → Create new user**.
2. Saisissez son e-mail et un mot de passe solide, puis cochez **Auto Confirm User**.
3. Ensuite, dans **SQL Editor**, lancez la requête suivante en remplaçant l'e-mail :

```sql
insert into public.staff (user_id, role, display_name)
select id, 'admin', 'Prénom Nom'          -- rôle : 'admin', 'scorer' ou 'moderator'
from auth.users where email = 'email.de.la.personne@exemple.com';
```

- **`admin`** : peut tout faire, y compris gérer les autres comptes staff. Mettez au moins **un** admin, par exemple l'organisateur.
- **`scorer`** : saisit les stats pendant les matchs.
- **`moderator`** : réservé à la modération des vidéos (prévu).

Pour vérifier, lancez `select * from public.staff;`.

**Après le premier admin :** les comptes suivants se gèrent depuis le site, dans `/admin` → **Comptes du staff** (étape 2 ter requise).
Il faut toujours créer d'abord le compte de la personne dans **Authentication → Users** (points 1 et 2 ci-dessus), puis saisir son e-mail et son rôle dans `/admin`.

**Recommandé :** désactivez les inscriptions libres dans **Authentication → Sign In / Providers → Allow new users to sign up = OFF**.
Seuls les comptes que vous créez à la main pourront alors se connecter. Même sans ce réglage, un compte qui n'est pas dans `staff` ne peut rien modifier.

---

## 4. Brancher le site sur la base

### En local (sur l'ordinateur)

1. Dans le dossier `hoops-edition-3`, copiez `.env.example` et renommez la copie `.env.local`.
2. Dans Supabase, allez dans **Project Settings → API** et copiez la clé **anon public**. N'utilisez **jamais** la clé `service_role`.
3. Remplissez le fichier `.env.local` :

```
VITE_SUPABASE_URL=https://kmmtqwawpfowytwskotl.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...   (la clé anon)
```

4. Lancez `npm install`, puis `npm run dev`, et ouvrez http://localhost:3000.

> Sans ces deux variables, le site tourne en **mode démo** avec les vraies données de l'Édition I intégrées au site.
> C'est utile pour les présentations, mais rien n'est enregistré.

### En ligne (Vercel)

1. Sur https://vercel.com, cliquez **Add New → Project** et importez le dossier `hoops-edition-3`, depuis GitHub ou avec la commande `npx vercel`.
2. Framework : **Vite**. Build : `npm run build`. Dossier de sortie : `dist`. C'est détecté automatiquement.
3. Dans **Settings → Environment Variables**, ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour Production et Preview.
4. Dans **Settings → Domains**, ajoutez `hoopscg.com` et `www.hoopscg.com`, puis suivez les instructions DNS.
5. Les anciens liens de la V1 (`hoopscg.com/#/match/24`) sont redirigés automatiquement vers les nouvelles pages.

---

## 5. Tester avant le jour J

1. Ouvrez `/staff` et connectez-vous avec un compte staff.
2. Créez un **match de test** dans **Table Editor → matches → Insert row** :
   - `team_a_id` et `team_b_id` : deux équipes existantes ;
   - `status` = `scheduled` ;
   - `start_time` = demain ;
   - `edition_id` = 2.
3. Sur le site public, la page du match permet de faire un **pronostic**.
4. Dans `/staff`, passez le match **En direct**, puis saisissez quelques paniers. Dans un autre onglet, `/live` doit bouger en temps réel.
5. Testez **Annuler**, puis la coupure réseau : mettez le téléphone en mode avion, saisissez deux actions et réactivez le réseau. Les actions doivent partir toutes seules, sans doublon.
6. Terminez le match. Le vote MVP reste ouvert 24 h et la carte de fin de match se partage.
   Le **film du match** (`/match/<numéro>/film`) se construit tout seul avec les stats saisies.
7. **Régie :** ouvrez `/ecran` sur un ordinateur et `/admin/regie` sur un téléphone connecté avec un compte admin.
   Envoyez « MI-TEMPS » : l'écran doit changer en moins d'une seconde. Cliquez **Rendre la main** pour revenir à l'affichage automatique.
8. Supprimez le match de test dans **SQL Editor**, en remplaçant `123` par son numéro :
   ```sql
   delete from public.player_stats where match_id = 123;
   delete from public.matches where id = 123;   -- supprime aussi son journal, ses votes et ses pronostics
   ```

> **Garde-fou.** La console refuse de saisir des actions sur un match qui a **déjà** une feuille de stats remplie à la main sous la V1.
> Les matchs de l'Édition I ne peuvent donc pas être écrasés par erreur.

---

## 6. Bascule sécurité (le jour où la V3 remplace la V1)

> ⚠️ **Après ce script, l'admin V1 (le code PIN) ne peut plus rien modifier.**
> Toutes les écritures passent par les comptes staff. C'est le but : aujourd'hui, n'importe qui
> qui connaît la clé publique peut modifier les scores.

1. Vérifiez qu'au moins un compte **admin** existe avec `select * from public.staff;`.
2. Dans **SQL Editor**, copiez tout `supabase/migrations/002_security.sql` et cliquez **Run**.
3. Vérifiez le résultat :
   - le site public s'affiche toujours ;
   - `/staff` fonctionne toujours ;
   - l'ancienne admin V1 n'arrive plus à enregistrer.
4. Allez dans **Storage → hoops-media → Policies** et réglez :
   - lecture publique : oui ;
   - suppression : staff uniquement.

---

## Pour les développeurs

- `npm run test:sql` rejoue toutes les migrations sur un Postgres embarqué (PGlite) avec un schéma V1 simulé, puis vérifie :
  - les droits (fan, anonyme, admin) ;
  - l'idempotence ;
  - le recalcul des scores ;
  - les votes et les pronostics ;
  - la RLS.
- Les migrations sont ré-exécutables (`if not exists`, `create or replace`, `drop policy if exists`).
- Ce que le site lit :
  - les tables `teams`, `players`, `matches`, `player_stats`, `plays` et `highlights` (statut `approved`) ;
  - les vues `vote_counts` (V1) et `fan_vote_counts` (V3), qui s'additionnent, et la vue `prediction_counts`.
