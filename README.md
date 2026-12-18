# L’Arène des Titans — gestion de tournoi eFootball PS5

Application web pour faire tourner le tournoi et le suivre en direct depuis un téléphone.

- **Spectateurs et gamers** (sans compte) : direct, poules et classements, phase finale, recherche de son gamer et de son parcours. Les scores se mettent à jour tout seuls.
- **Organisateurs** (identifiant + mot de passe) : registre des gamers, création du tournoi (mode → format → gamers → tirage), saisie des scores, matchs « en direct », tirages de la phase finale.

## Démarrer

Prérequis : Node.js 22.18 ou plus récent.

```powershell
npm install
npm run build
npm start
```

Le site est alors sur http://localhost:3000. L’espace organisateur est sur `/admin` (icône bouclier en haut à droite).

Le premier compte organisateur est créé au premier lancement à partir du fichier `.env` (`ADMIN_USER` / `ADMIN_PASSWORD`). Un `.env` avec un mot de passe aléatoire a été généré : ouvrez-le pour le lire, connectez-vous, puis changez le mot de passe dans **Organisateurs**. D’autres organisateurs peuvent y être ajoutés.

## Répéter avant le jour J

```powershell
npm run demo
```

Lance un second serveur sur http://localhost:3001 avec ses propres données (`data-demo/`) et 32 gamers **fictifs**. Les vraies données (`data/`) ne sont pas touchées. Supprimez le dossier `data-demo/` pour repartir de zéro.

En répétition, la salle de contrôle affiche un bouton **Simuler les scores (démo)** : il remplit au hasard tous les matchs jouables de la phase en cours. Les tirages (barrages, top 8, tableau final) restent à lancer à la main. Ce bouton n'existe pas sur le site en ligne.

## Déroulé d’un tournoi

1. **Gamers** : collez la liste des inscrits (un pseudo par ligne). Le téléphone d’un gamer reste privé.
2. **Tournoi → Mode** :
   - *Double élimination par poule* : une défaite envoie au tableau perdants, une deuxième élimine. 2 qualifiés par poule (vainqueur du tableau gagnants + vainqueur du tableau perdants). En poule de 4, c’est le format « match d’ouverture / vainqueurs / perdants / décisif ».
   - *Poules (championnat)* : répartition aléatoire, chacun contre tous, victoire 3 pts / nul 1 pt. Vous réglez la taille visée des poules ; les poules sont équilibrées à un joueur près (22 joueurs en poules de 5 → 2 poules de 6 + 2 poules de 5). Le nombre de qualifiés se règle pour chaque taille de poule (ex. 4 par poule de 6, 3 par poule de 5 → 14 qualifiés → 7 barrages + 1 Edo Tensei).
   - *Têtes de série* (facultatif, étape Tirage) : choisissez jusqu’à une tête de série par poule ; au tirage, chacune est placée dans une poule différente tirée au sort, les autres gamers sont répartis au hasard. Elles sont marquées d’une étoile sur la page des poules.
3. **Format** : l’écran affiche le déroulé prévu (nombre de poules, de qualifiés, barrages, ramenés par l’Edo Tensei).

Le **règlement** se remplit dans « Infos & affiche » (une règle par ligne, « Intitulé : valeur ») et s’affiche dans l’onglet public « Règlement ».
4. **Gamers** : cochez les participants.
5. **Tirage** : tirage au sort des poules. Il peut être refait tant qu’aucun match n’est joué.
6. **Scores** : « Lancer en direct » met le match en avant chez les spectateurs ; « Valider le score » enregistre le résultat. En élimination directe, une égalité demande les tirs au but.
7. **Phase finale** : quand toutes les poules sont terminées, le bouton de tirage apparaît.
   - Plus de 8 qualifiés : barrage tiré au hasard, puis top 8 = vainqueurs du barrage + perdants ramenés par l’**Edo Tensei** si besoin (12 qualifiés → 6 vainqueurs + 2 ramenés). Avec exactement 16 qualifiés, le barrage donne pile 8 vainqueurs : pas d’Edo Tensei.
   - L’Edo Tensei est tiré au sort par le serveur puis joué en grand écran chez tous les spectateurs connectés (cercueils, roulette, résurrection). Il se revoit avec « Revoir l’Edo Tensei ».
   - 8 qualifiés ou moins : tableau tiré directement (exemptions si moins de 8).
   - Le tirage est joué en animation sur les écrans des spectateurs.

Garde-fous : un score ne peut pas être modifié si le match suivant est déjà joué (il faut d’abord effacer ce dernier) ; chaque tirage de phase finale peut être annulé tant qu’aucun de ses matchs n’est joué.

## Mettre en ligne

**Render, offre gratuite** (configuré dans `render.yaml`) : un service web gratuit + une base Postgres gratuite qui garde toutes les données (tournois, scores, gamers, affiches). Sur Render : *New → Blueprint*, choisir ce dépôt. Chaque `git push` sur `main` redéploie.

- Le mot de passe du compte `admin` est généré par Render : service `arene-des-titans` → *Environment* → `ADMIN_PASSWORD`. Changez-le ensuite dans **Organisateurs**.
- Le serveur gratuit se met en veille après 15 min sans visite ; la première visite suivante prend environ une minute. Ouvrez le site un peu avant le début.
- La base Postgres gratuite expire 30 jours après sa création : passez-la en offre payante ou recréez-la après l'événement si vous voulez garder l'historique.

**Autres hébergements** : sans `DATABASE_URL`, l'app écrit dans `data/db.json` (+ `data/uploads/`). Un VPS avec disque suffit : `npm install && npm run build && npm start` derrière Nginx/Caddy en HTTPS.

Variables : `PORT`, `DATABASE_URL`, `DATA_DIR`, `ADMIN_USER`, `ADMIN_PASSWORD`.

**Sur place sans hébergement** : lancez l'app sur un ordinateur relié au Wi-Fi de la salle ; les téléphones sur le même réseau l'ouvrent via `http://<adresse-IP-de-l'ordinateur>:3000`.

## Développement

```powershell
npm run dev        # API (3000) + Vite (5173) avec rechargement
npm test           # tests du moteur de tournoi
npm run typecheck
```

- `shared/engine.ts` : toute la logique du tournoi (poules, double élimination, barrages, repêchage, tableau), fonctions pures testées dans `scripts/engine-test.ts`.
- `server/` : API Express, sessions organisateur (mots de passe hachés scrypt, cookie httpOnly), flux temps réel SSE.
- `src/` : interface React (Motion pour les animations).
