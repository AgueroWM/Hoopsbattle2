# HOOPS BATTLE · Édition II : la vision

> On commence par la fin : à quoi ressemble une journée de l'Édition II quand tout marche ?
> Le site n'est pas une vitrine, c'est **l'outil du tournoi**. Il sert à quatre endroits en même temps.

---

## Une journée de match, quand tout marche

**14 h 00, au terrain.**
L'écran géant (une TV ou un vidéoprojecteur branché sur un ordinateur, page `/ecran`) affiche le prochain match, les deux équipes et un grand QR code : *« Scanne : pronostique et vote »*.
Dans les gradins, les gens scannent. Le pourcentage de pronostics bouge en direct sur l'écran.
À tout moment, l'organisation **prend la main sur l'écran** depuis son téléphone (`/admin/regie`) : une équipe à l'honneur qui entre sur le terrain, un « FAITES DU BRUIT » qui se remplit avec les 🔥 des téléphones, les partenaires, un bandeau qui défile.

**14 h 10, coup d'envoi.**
Au bord du terrain, une personne du staff saisit chaque action sur son téléphone (`/staff`) : un tap sur le joueur, un tap sur l'action.
- **Sur l'écran géant :** le score change à la seconde. Un **3 points** déclenche un bandeau plein écran avec le nom du tireur.
- **Sur Twitch :** la réalisation d'Omega Sport incruste le même score (page `/overlay` en source OBS). Il n'y a rien à saisir deux fois.
- **À distance :** à Paris, Pointe-Noire ou Montréal, le Live Center (`/live`) montre la vidéo Twitch et, dessous, le score, le fil du match, les meilleurs joueurs et les réactions.
- **La boucle entre les deux :** les 🔥 envoyés depuis un téléphone **apparaissent sur l'écran géant au terrain**. Les gens à distance et les gens sur place se répondent.

**15 h 00, coup de sifflet final.**
L'écran géant affiche le résultat, puis le **MVP du public** en direct (les votes montent en barres).
Chaque joueur ouvre le lien reçu sur WhatsApp et trouve **sa carte du match** : sa note, ses stats et ses distinctions (« Meilleur marqueur du match », « Record de 3 points du tournoi »).
Il la partage en **story Instagram** en un tap, et chaque story ramène de nouveaux visiteurs sur le site.
Le match a aussi **son film** (`/match/:id/film`) : une story de 8 écrans écrite toute seule avec les vraies stats (le score, le duel des meilleurs marqueurs, l'homme du match, le chiffre fou, le parcours des deux équipes).

**Le soir.**
Le site devient la mémoire du tournoi : classements, fiches joueurs, parcours des équipes, et l'arbre du tableau qui se remplit tout seul.

---

## Le fil rouge : avant · pendant · après

Le site suit le fan pendant tout le tournoi, pas seulement le jour du match. Toutes les idées sont rangées dans le **Labo** (`/labo`), avec leur état réel.

| Moment | Ce que vit le fan | Ce que le site lui donne |
|---|---|---|
| **Avant** (les semaines d'attente) | Il attend, il choisit son camp | L'intro du site, la **révélation** des équipes une par une, la **Battle des Tribunes** : choisir sa tribune et la faire gagner |
| **Pendant** (le week-end) | Il vibre, au terrain ou à distance | Le live, l'écran géant piloté par la **régie**, les 🔥 qui remplissent la jauge, le duel des tribunes à l'écran |
| **Après** (le lendemain, et pour longtemps) | Il se souvient et il partage | Le **film du match**, sa carte joueur, l'hommage de l'édition |

---

## Les cinq publics et ce que chacun doit ressentir

| Qui | Où | Page | Ce qu'il doit se dire |
|---|---|---|---|
| **Le fan à distance** | Chez lui, au travail, à l'étranger | `/live` | « Je suis dedans comme si j'y étais. » |
| **Le public au terrain** | Dans les gradins | `/ecran` (écran géant) et `/live` sur son téléphone | « C'est un vrai événement, comme à la télé. » |
| **Le joueur** | Après son match | `/joueur/:id`, carte à partager | « On me respecte. Je partage ça tout de suite. » |
| **Le staff** | Bord du terrain | `/staff` | « C'est rapide, impossible de se tromper, et ça marche même quand le réseau coupe. » |
| **Organisateurs et partenaires** | Partout | `/admin`, `/ecran`, `/overlay` | « Je sais ce qui est prêt pour le jour J, et je pilote l'écran depuis mon téléphone. » |

---

## L'Édition I : un hommage, pas le sujet principal

Les équipes de l'Édition II ne seront pas les mêmes.
L'Édition I devient donc un **chapitre d'hommage** (« standing ovation ») sur sa propre page `/edition-1` : le champion, le cinq majeur, les records, la finale et ceux qui ont marqué l'histoire.
L'accueil parle de **l'Édition II** et garde un rappel court et fort de l'année dernière.

---

## Règle d'or : rien de faux

- Les chiffres affichés sont **réels** : la vraie présence en ligne et les vrais votes.
- Le compte à rebours n'apparaît **que** quand la date officielle est saisie.
- Une démo est **toujours annoncée comme telle**.
- Tant que les équipes de l'Édition II ne sont pas annoncées, le site le dit clairement, sans remplir le vide avec de fausses équipes.

---

## Ce qui existe dans le site

| Brique | État |
|---|---|
| Accueil Édition II et hommage Édition I | ✅ |
| Fiches joueurs, cartes holographiques, cartes Story / Post à partager | ✅ |
| Live Center : vidéo Twitch, score, fil du match, réactions, vote MVP, pronostics | ✅ (réel dès que la base est branchée) |
| Écran géant `/ecran` avec QR code et réactions des téléphones | ✅ |
| Incrustation Twitch `/overlay` (source navigateur OBS, fond transparent) | ✅ |
| Console staff `/staff` (hors ligne, annulation, comptes sécurisés) | ✅ |
| Base de données : migrations testées et guide pas à pas | ✅ (dossier `supabase/`) |
| Démo de tout le live avec la vraie finale de l'Édition I (`?demo=1`) | ✅ |
| Espace organisation `/admin` : « prêt pour le jour J », dates, équipes, joueurs, calendrier, comptes du staff | ✅ en démo (réel après la migration 004) |
| Régie de l'écran géant `/admin/regie` | ✅ en démo, dans le même navigateur (depuis n'importe quel téléphone après la migration 004) |
| Révélation des équipes sur l'écran géant | ✅ (bouton « Révéler sur l'écran » dans `/admin`) |
| Le film du match `/match/:id/film` | ✅ pour tout match terminé |
| Deux intros à comparer `/labo/intro` (Cinéma, Tire pour entrer), aux couleurs du tournoi : logo sur le ballon, le panneau et le bandeau LED | ✅ à choisir |
| La Battle des Tribunes `/tribunes` | 🧪 prototype : le choix de tribune est réel, le duel et le classement sont simulés (et marqués comme tels) |
| Le Labo `/labo` et le design system `/design` | ✅ |

---

## Ce qu'il reste à faire : qui fait quoi

### Côté organisation (j'ai besoin de vous)

1. **Dates et lieu officiels de l'Édition II.** Dans `/admin` → Édition, une fois la base branchée. Le compte à rebours apparaît automatiquement.
2. **La liste des équipes de l'Édition II**, avec un logo carré et une couleur par équipe. Chaque équipe se saisit dans `/admin` → Équipes ; le bouton « Révéler sur l'écran » en fait une annonce plein écran, à filmer pour Instagram.
3. **Une photo de chaque joueur** (portrait sur fond uni de préférence). C'est ce qui fait la qualité des cartes. Idéalement, une séance photo le jour de l'inscription.
4. **Le compte Instagram officiel.**
5. **Au terrain :**
   - un écran (TV ou vidéoprojecteur) et un ordinateur ;
   - une connexion 4G ou Wi-Fi stable ;
   - **une personne dédiée à la saisie** par terrain, et une deuxième en renfort.
6. **Omega Sport (Twitch) :** ajouter `hoopscg.com/overlay` comme source navigateur dans OBS. C'est une ligne, en 1920×1080.
7. **Supabase :** suivre `supabase/README.md`, environ 20 minutes (migrations 000, 001, 003, 004 ; la 002 le jour de la bascule).
8. **Choisir l'intro** du site dans `/labo/intro` (aujourd'hui : Cinéma ; si la vidéo tarde, l'affiche du film s'affiche à la place). Envoyer des photos du vrai terrain pour l'adapter dans le film.

### Côté site (prochaines améliorations)

1. **Aperçus de liens.** Partager `/joueur/36` sur WhatsApp afficherait directement la carte du joueur (fonction Vercel).
2. **La Battle des Tribunes pour de vrai :** points comptés par la base, QR de présence sur l'écran géant, duel branché sur les vrais 🔥.
3. **Le film du match en vidéo**, pour le poster directement en story.
4. **Envoi de vidéos par les fans**, avec validation par le staff avant publication. La base est prête, l'écran de validation reste à faire.
5. **Notifications** : « Ton équipe joue dans 15 min ».
6. **Répétition générale** : un match de test complet avec le staff, l'écran, la régie et Twitch, une semaine avant.
