# Jour de match : la check-list

Trois écrans, une seule source : la personne qui saisit les stats.
Tout le reste se met à jour tout seul.

```
 Staff (téléphone)  ──►  Base de données  ──►  Téléphones du public   (/live)
   /staff                                 ──►  Écran géant au terrain (/ecran)
                                          ──►  Direct Twitch          (/overlay)
```

---

## La veille

- [ ] Les matchs du lendemain sont dans la base (table `matches`, `status = scheduled`, `start_time` à la bonne heure).
- [ ] Les joueurs de chaque équipe sont saisis, avec leur numéro. On peut en ajouter pendant le match depuis `/staff`, mais c'est plus lent.
- [ ] Chaque personne du staff a testé sa connexion sur `/staff` **depuis son propre téléphone**.

## 1 h avant

### L'écran géant (TV ou vidéoprojecteur)

1. Branchez un ordinateur portable sur l'écran (HDMI).
2. Ouvrez Chrome sur **`hoopscg.com/ecran`**, puis cliquez **Plein écran**. Le curseur disparaît tout seul.
3. L'écran choisit seul ce qu'il affiche, sans qu'on y touche de la journée :

| Moment | Ce qui s'affiche |
|---|---|
| Avant le match | Les deux équipes, l'heure, les **pronostics du public** en direct et un QR code. |
| Pendant le match | Le score géant, les fautes, le meilleur joueur de chaque équipe, la dernière action, les bandeaux « 3 POINTS ! », les 🔥 envoyés par les téléphones et le QR code. |
| Après le match | Le résultat et le **MVP du public** qui se remplit en direct. |
| Entre deux journées | L'écran d'accueil HOOPS BATTLE avec le QR code du site. |

> **Astuce.** Pour forcer un match précis : `hoopscg.com/ecran?match=42`.
> Pour montrer l'écran sans match : `hoopscg.com/ecran?demo=1`.

### Le direct Twitch (régie Omega Sport, OBS)

1. Dans OBS, ajoutez une source **Navigateur** (« Browser ») :
   - adresse : `https://www.hoopscg.com/overlay`
   - taille : **1920 × 1080**
2. Le fond est transparent : seuls apparaissent le bandeau de score en bas à gauche, le logo en haut à droite et les grosses actions.
3. Pour faire le réglage avant le match : `https://www.hoopscg.com/overlay?demo=1`.
4. Options :
   - `?logo=0` masque le logo ;
   - `?pos=top` place le score en haut.
5. Dans `/staff`, collez l'adresse du direct Twitch dans le champ **« Lien du direct (Twitch / YouTube) »** du match. Le lecteur apparaît alors sur `/live` pour tout le monde.

### Le staff

- **Une personne par match** saisit les actions sur `/staff`. Elle a le téléphone chargé, la luminosité au maximum et le mode « ne pas déranger ».
- **Une deuxième personne** surveille l'écran géant et peut corriger une erreur. Chaque action se supprime dans le journal.
- **Si le réseau coupe**, rien n'est perdu. Les actions s'accumulent sur le téléphone (compteur orange) et partent toutes seules au retour du réseau.

## Pendant le match

- Appuyez sur **Coup d’envoi** dans `/staff`. Le site, l'écran et Twitch s'allument.
- Saisissez **chaque panier**, idéalement aussi les rebonds, les passes, les interceptions et les contres. Ce sont eux qui créent les distinctions sur les cartes des joueurs.
- À la mi-temps, utilisez le bouton **+** à côté de « 1re MT ».
- **Au micro, l'animateur peut relancer** :
  - « Scannez le QR code et envoyez le feu sur l'écran ! » ;
  - « Votez pour votre MVP ! »

## Coup de sifflet final

1. Dans `/staff`, appuyez sur **Fin du match**. Le vainqueur passe automatiquement au tour suivant du tableau.
2. Sur l'écran géant, le résultat s'affiche, puis le MVP du public. Les votes restent ouverts 24 h.
3. **Le geste qui fait tout :** envoyez dans le groupe WhatsApp des équipes le lien `hoopscg.com/match/<numéro>`. Chaque joueur y trouve sa carte du match, prête à partager en story.
