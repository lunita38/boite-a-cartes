# Changelog

## À venir

`cpap-synthese-card` : indices d'apnées et d'hypopnées affichés sous l'IAH (options `apnee` et `hypopnee`, capteurs de l'ancienne intégration resmed_myair, facultatifs).

## 1.0.2

`cpap-synthese-card` :

- Historique des nuits lu avec la commande de l'intégration (`resmed_myair_sleep/nights`) : toutes les nuits gardées par l'intégration, 30 par défaut, réglable jusqu'à 365.
- Graphique des nuits et tableau repliable : durée, score, IAH, fuites (L/min), poses du masque ; au toucher d'une nuit : heures, sous-scores, température et humidité.

## 1.0.1

Nouvelle carte `cpap-synthese-card` (synthèse CPAP ResMed myAir) :

- Frise de la nuit avec les pauses repérées grâce à l'écran allumé du téléphone, tuiles utilisation / IAH / fuites / observance, durée des 7 dernières nuits.
- Détail du score, chambre et fraîcheur du capteur dans des encarts repliables.
- Réglable par l'interface (ha-form) : capteur AHI, écran du téléphone, titre, seuil de pause, cible, encarts repliés.

## 1.0.0

Première version : les cartes sont regroupées dans un seul fichier `boite-a-cartes.js`.

- `selecteur-etat-card`
- `menu-tuiles-card`
- `journal-changes-card`
- `trace-automation-card`
- `pastilles-alerte-card`
