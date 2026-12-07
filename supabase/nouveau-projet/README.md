# Le nouveau projet Supabase de l'Édition II

Projet : **Hoop's game 2** (`lsphxcjnrfthklwxfdkp`), totalement séparé de l'ancien projet V1 (`kmmtqwawpfowytwskotl`), qui n'est plus touché.

Le site est **déjà branché** dessus (fichier `.env.local`). Tant que les tables n'existent pas, rien ne casse : le site public affiche l'archive de l'Édition I, et `/admin` explique quoi faire.

Durée : environ 10 minutes, sans connaissances techniques.

## Installation

Dans Supabase : **SQL Editor → New query**, coller le fichier en entier, **Run**. Chaque fichier peut être relancé sans risque : rien n'est effacé ni doublé.

| Ordre | Fichier | Ce qu'il fait |
|---|---|---|
| 1 | `01_schema.sql` | Crée toutes les tables, la sécurité (active dès le départ), le temps réel et le stockage des logos et photos |
| 2 | `02_archive_edition1.sql` | Importe l'historique de l'Édition I : 21 équipes, 163 joueurs, 20 matchs, leurs stats, 8 vidéos, les votes MVP. Les numéros d'origine sont gardés, donc les liens déjà partagés (`/match/26`, `/joueur/36`…) continuent de marcher |
| 3 | `03_premier_compte_direction.sql` | Donne le rôle **Direction** à ton compte. Avant : crée le compte dans **Authentication → Users → Add user** (coche « Auto Confirm User »), puis remplace `TON_EMAIL` dans le fichier |

Puis, dans l'ordre (déjà fait pour 04 à 07) :

| Ordre | Fichier | Ce qu'il fait |
|---|---|---|
| 4 | `04_slam_dunk.sql` | Première version du concours de dunk (tables des passages et des notes) |
| 5 | `05_publication.sql` | Brouillons : une équipe et son effectif restent invisibles jusqu'à leur annonce |
| 6 | `06_joueurs_de_retour.sql` | Relie un joueur de l'Édition II à sa fiche de l'Édition I |
| 7 | `07_console_match.sql` | Sérialise les saisies d'un match et valide la qualification en une transaction |
| 8 | `08_corrections_edition1.sql` | La finale de l'Édition I s'est jouée le **samedi 24 janvier** (et non le 25) |
| 9 | `09_dunk_cinquieme_juge.sql` | Le concours de dunk complet : **le public est le 5e juge** (à lancer après 04) |
| 10 | `10_photos_tribunes.sql` | **Les photos du public** : envoyées depuis la page du match, visibles seulement après validation (section Photos de l’espace organisation), puis sur l’écran géant (Régie → Photos du public) |
| 11 | `11_programme_officiel.sql` | Le classeur officiel : 16 équipes, 150 inscriptions, 15 matchs et leurs liens de qualification (codes E, J, M) |
| 12 | `12_regles_sportives.sql` | Règlement : fautes collectives par période (prolongation comprise), pas de match terminé à égalité |
| 13 | `13_correction_apres_cloture.sql` | Une correction après la clôture qui change le vainqueur : le qualifié suit si le match suivant est encore programmé ; sinon rien ne change en silence et le conflit s’affiche pour la Direction |
| 14 | `14_reprise_import_effectifs.sql` | Rejouer l’import (11) avec le classeur corrigé applique ses corrections sans toucher aux identifiants, aux corrections du staff ni aux liens vers l’Édition I ; les désaccords s’affichent pour la Direction |
| 15 | `15_annulation_statisticien.sql` | « Annuler » dans la console retire la dernière action de CE statisticien (jamais celle de l’autre) ; renvoyée après une coupure, l’annulation ne retire rien de plus |

### Le concours de dunk (09)

Un passage se pilote depuis **`/admin/regie`** (Direction ou Statisticien), en 4 boutons :

1. **Annoncer** le dunkeur (joueur inscrit ou nom libre, 1er tour / 2e tour / finale) : l'écran géant passe tout seul sur le concours.
2. **Ouvrir le vote** (20, 30 ou 45 s) : sur `/slam-dunk`, chaque téléphone note de 5 à 10, **une seule fois** (la base refuse le 2e vote du même appareil). Le vote se ferme tout seul à la fin du compte à rebours.
3. Entrer les **notes des 4 juges** (5 à 10, demi-points acceptés).
4. **Révéler** : l'écran retourne les 4 cartes des juges, puis celle du public (la moyenne), puis le total sur 50.

Une erreur ? « Annuler ce passage » le retire du classement ; « Corriger une note des juges » met le total à jour partout. « Effacer les essais » remet le concours à zéro (Direction uniquement), à faire après les répétitions.

Pour voir sans rien installer : **`/slam-dunk?demo`** (concours fictif qui se joue tout seul) et le **mode essai** (`/admin?essai`, ou le bouton « Essayer sans compte » de la page de connexion) : tout l'espace organisation s'ouvre sur cet appareil seulement, rien n'est envoyé à la base.

## Qui peut faire quoi

| Rôle | Pour qui | Ce qu'il peut faire |
|---|---|---|
| **Direction** (`admin`) | toi (et qui tu décides) | Tout, y compris « Accès & staff » : donner et retirer les accès |
| **Statisticien** (`stats`) | les statisticiens | Tout l'espace organisation **sauf** « Accès & staff » : dates, équipes, joueurs, calendrier, régie de l'écran géant, console de match |
| **Table de marque** (`scorer`) | la personne au bord du terrain | La console de match (`/staff`) : score, fautes, stats en direct |
| **Modération** (`moderator`) | qui valide les envois du public | La console de match + la validation des vidéos et photos envoyées |

Garde-fous inclus :

- on ne peut jamais retirer ou rétrograder le dernier compte Direction ;
- personne ne peut se donner plus de droits qu'il n'en a ;
- le public ne peut que lire, voter (1 vote par appareil et par match) et proposer une vidéo (invisible tant qu'elle n'est pas validée).

## Tolérance aux erreurs

- **Erreur de saisie pendant un match.** Chaque action est une ligne du journal du match. Le score, les fautes et les stats des joueurs sont **recalculés à partir du journal**. Annuler la dernière action, supprimer une action ou la corriger (mauvais joueur, 2 points au lieu de 3) remet tout d'aplomb automatiquement.
- **Coupure réseau au bord du terrain.** La console garde les actions en attente et les renvoie au retour du réseau, sans doublon.
- **Mauvaise manipulation sur un match** (remis « en direct » par erreur, mauvais horaire) : tout se modifie depuis `/admin`, rien n'est définitif.
- **Ce que la base refuse d'elle-même :** un numéro de maillot impossible, une équipe contre elle-même, un joueur crédité pour l'autre équipe, un type d'action inconnu, une action ajoutée sur un match de l'Édition I.
- **Base injoignable** (réseau du terrain, panne Supabase) : le site garde la dernière version reçue sur chaque appareil, l'indique en bas de page (« Hors ligne »), et réessaie toutes les 20 secondes.

## Mettre le site en ligne (Vercel)

Dans **Vercel → le projet → Settings → Environment Variables**, mettre exactement :

```
VITE_SUPABASE_URL=https://lsphxcjnrfthklwxfdkp.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…   (la clé « publishable » du projet)
```

Puis **Redeploy**. Ces deux valeurs sont publiques par nature. Ne mets **jamais** dans le site le mot de passe de la base ni la clé `service_role` / `secret`.

## Les vidéos de l'Édition I

Les 8 vidéos importées pointent encore vers le stockage de l'**ancien** projet. Elles marchent tant que l'ancien projet existe. Pour rendre le nouveau projet indépendant : les télécharger depuis l'ancien Storage, les déposer dans le bucket `hoops-media` du nouveau, puis mettre à jour `media_url` dans la table `highlights`.

## Vérifier

1. `npm run test:sql:nouveau` : teste les fichiers 01 à 10 sur une base Postgres locale (droits, saisie, corrections, votes, concours de dunk, photos du public, garde-fous). Tout doit être OK.
   `npm run test:programme` et `npm run test:scenarios` : le programme officiel, puis les corrections après clôture et la reprise de l’import (fichiers 11 à 15). `SANS_CORRECTIF=1 npm run test:scenarios` montre les échecs sans 13 à 15.
   `npm run test:sql:connexions` : deux statisticiens en même temps sur un vrai PostgreSQL 17 local (prérequis : `npm i --no-save embedded-postgres@17.12.0-beta.19 pg`).
2. Après les étapes 1 à 3, ouvre `/admin` : tu dois arriver sur la connexion, puis sur le tableau de bord avec l'étiquette « Direction ».
3. En bas de n'importe quelle page du site : « Données en direct ».

## Régénérer l'archive (développeurs)

`02_archive_edition1.sql` est fabriqué à partir de `src/data/edition1.json` :

```bash
node supabase/nouveau-projet/generer-archive.mjs
```
