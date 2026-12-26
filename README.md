# Boîte à cartes

Mes cartes Lovelace personnelles, regroupées dans un seul fichier pour HACS.

## Installation
1. HACS → menu ⋮ → **Dépôts personnalisés** → ce dépôt, type **Tableau de bord**.
2. Télécharger « Boîte à cartes », puis « Réinitialiser le cache du frontend ».
3. La ressource à déclarer est `/local/community/boite-a-cartes/boite-a-cartes.js` (type module).

## Cartes
`selecteur-etat-card`, `menu-tuiles-card`, `journal-changes-card`, `trace-automation-card`, `pastilles-alerte-card`, `cpap-synthese-card`, `transmission-gestion-card`, `audiobookshelf-card`, `seerr-card`.

## Dernière version : 1.3.0
Trois nouvelles cartes de gestion : `transmission-gestion-card` (Transmission, plusieurs instances), `audiobookshelf-card` (écoute, bibliothèques, serveur) et `seerr-card` (demandes HD/4K, problèmes, sorties, souhaits). Voir le [CHANGELOG](CHANGELOG.md).

## Modifier une carte
Éditer le fichier dans `src/`, lancer `scripts/build.sh`, changer la version dans `package.json` et ajouter la section au CHANGELOG. À la fusion sur `main`, le tag et la release sont créés automatiquement.
