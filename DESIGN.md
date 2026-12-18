# Design — L’Arène des Titans

Univers repris de l’affiche officielle (`public/affiche-arene-des-titans.jpg`).

## Couleurs (`src/styles.css`, `:root`)
- Fonds bleu nuit : `--night-0` #040919 → `--night-4` #1c3272 (panneaux, survols).
- Or `--gold` #ffc31f : action principale, vainqueur, qualifié, onglet actif. Texte sur or : `--gold-ink`.
- Orange `--orange` #ff6a13 / `--ember` #c2410c : relief des titres, tableau perdants.
- Rouge `--red` #e5202e : slogan, « Direct ».
- Bleu `--blue` #2f6bff : « mon gamer » suivi, gamers en lice.

## Typographie
- Affichage : Barlow Condensed 700–900 italique, capitales (titres, scores, boutons).
- Interface : Barlow 400–700. Chiffres tabulaires pour scores et classements.

## Motifs
- Bande géométrique (chevrons + losanges or/orange) `--kente` : séparateurs et pied de page.
- Motif « bogolan » très discret en fond, halos de projecteurs dans le héros.
- Rubans en parallélogramme (blanc pour le type de tournoi, rouge pour le slogan, or pour le cash prize).

## Mouvement
- Moment signature : le tirage au sort (noms qui défilent puis se verrouillent, cartes qui basculent).
- Classements qui se réordonnent en direct, scores qui « claquent », champion avec couronne et confettis.
- Transitions d’interface 150–250 ms ; `prefers-reduced-motion` respecté.

## Mobile
- Barre d’onglets en bas sous 760 px, cibles tactiles ≥ 44 px, tableaux en défilement horizontal propre à leur zone.
