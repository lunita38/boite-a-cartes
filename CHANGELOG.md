# Changelog

## À venir

`cpap-synthese-card` :

- Historique des nuits : graphique des dernières nuits (14 par défaut, réglable) et tableau repliable (durée, score, IAH, fuites, nombre de poses du masque).
- Correction : chaque mesure est rattachée à la bonne nuit grâce au capteur « Night » (avant, plusieurs mesures d'une même nuit pouvaient se mélanger).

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
