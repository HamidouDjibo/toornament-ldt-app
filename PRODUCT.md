# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Node.js (serveur Express, stockage fichier JSON, flux temps réel SSE) + React/Vite côté client. Choisi pour tenir dans une seule commande de lancement, sans base de données externe, et pousser les résultats en direct sur les téléphones des spectateurs.

## Users

- **Spectateurs et gamers** (majoritairement sur téléphone, dans la salle ou à distance) : suivent les poules, les classements, le tableau final et leur propre parcours. Lecture seule.
- **Organisateurs** (connectés par identifiant + mot de passe) : enregistrent les gamers, créent le tournoi (mode d'abord, puis joueurs), lancent les tirages et saisissent les scores pendant l'événement.

## Product Purpose

Faire tourner un tournoi eFootball PS5 en présentiel de bout en bout — poules, qualifications, barrages, top 8, finale — et le rendre suivable en direct par tout le monde.

## Positioning

Pensé pour le format réel de l'événement : deux modes de poules (double élimination par poule, ou poules en championnat avec N qualifiés), puis un croisement aléatoire avec barrage et repêchage au hasard pour constituer un top 8.

## Operating Context

Salle d'hôtel (Robert's Hotel, Abidjan 2 Plateaux), consoles PS5, 32 joueurs annoncés, journée unique. Les spectateurs suivent depuis leur téléphone (réseau mobile variable). Les organisateurs saisissent les scores depuis un téléphone ou un ordinateur.

## Capabilities and Constraints

- Mode 1 « Double élimination » : dans chaque poule, une défaite envoie en tableau perdants, une deuxième élimine ; 2 qualifiés par poule (vainqueur du tableau gagnants + vainqueur du tableau perdants).
- Mode 2 « Poules » : répartition aléatoire, taille de poule visée, poules équilibrées à un joueur près (22 joueurs / poules de 5 → 6, 6, 5, 5) ; nombre de qualifiés réglable par taille de poule (4 par poule de 6, 3 par poule de 5).
- Phase finale : qualifiés croisés au hasard ; au-delà de 8, barrage puis « Edo Tensei » (perdants ramenés à la vie au hasard, mis en scène) pour compléter le top 8 ; tirage aléatoire du top 8 jusqu'à la finale.
- Matchs à élimination : pas de nul, tirs au but saisis si égalité.
- Les numéros de téléphone des gamers ne sont jamais exposés publiquement.

## Brand Commitments

Affiche officielle « L'Arène des Titans » (public/affiche-arene-des-titans.jpg) : bleu nuit, or/jaune, orange-rouge, motifs géométriques africains, lumières de stade, typographie condensée italique très grasse. Partenaires : Arena Gaming × Addict'ive, La Légion des Titans, Robert's Hôtel, Afrikan Skill. Slogan : « Ils entrent tous. Un seul repart couronné. »

## Evidence on Hand

Affiche fournie par l'organisateur (date, lieu, cash prize +200 000 FCFA, inscription 5 000 FCFA, contacts). Aucune liste de joueurs fournie : ne pas en inventer en production (le jeu de démo est étiqueté comme tel).

## Product Principles

1. Le spectateur sur téléphone voit l'essentiel en une seconde : ce qui se joue maintenant, qui est qualifié.
2. L'organisateur ne doit jamais pouvoir casser le tableau par une saisie : chaque action est réversible ou bloquée avec une explication.
3. Le tirage au sort est un moment de spectacle.

## Accessibility & Inclusion

Contraste lisible en plein soleil comme en salle sombre, cibles tactiles larges, respect de « réduire les animations ».
