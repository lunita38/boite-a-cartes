# Changelog

## Prochaine version (numéro à choisir)

`repli-card` : l'éditeur des cartes contenues utilise l'éditeur natif de HA (choix d'une carte dans la liste, formulaire de chaque carte, YAML au besoin) au lieu d'un champ YAML. Repli sur l'ancien champ si l'éditeur natif n'est pas disponible.

## 1.6.3

`insuline-stock-card` : une seule injection seulement si l'état de la maison est « En vacances » (option `etats_une_injection`, remplace `etats_deux_injections`) ; « Absent » (garde de nuit) compte 2 injections. La tuile « Soir » indique « déduit à 22 h ».

## 1.6.2

`insuline-stock-card` : la tuile « Matin » indique « déduit à 9 h » (la dose du matin est maintenant déduite à 9 h, celle du soir à 21 h).

## 1.6.1

Nouvelle carte `repli-card` : un encart repliable (bandeau charte Paramètres, titre, sous-titre, emoji) qui contient d'autres cartes. Les cartes contenues sont créées au premier dépliage, l'état ouvert ou fermé est gardé pendant la session. Réglable dans le formulaire (`open`, `color`, `cards`).

## 1.6.0

Nouvelle carte `insuline-stock-card` : stock d'insuline d'un animal.

- Barre du flacon entamé, jours restants (selon la présence : 2 injections si tu es à la maison, 1 sinon), flacons de réserve et jours au total, âge du flacon et date limite (28 jours).
- Alerte de rachat quand le stock total passe sous 7 jours sans flacon de réserve, alerte de flacon à remplacer.
- Les injections sont déduites par une automatisation : la carte sert à corriger (« Pas fait », dose différente), noter un flacon acheté et ouvrir un nouveau flacon (confirmation en deux touches).
- Entités et scripts réglables dans le formulaire.

## 1.5.1

`cpap-synthese-card` :

- Deux nouvelles tuiles : usage moyen par nuit sur 7 jours et sur 30 jours (nouveaux capteurs de l'intégration resmed_myair_sleep).
- Nouvel encart repliable « Matériel à remplacer » : filtre, tuyau, bac d'humidificateur, coussin, armature et harnais, avec jours restants, date d'échéance et barre colorée (orange à 30 jours, rouge à 7 jours). Bouton « Remplacé » à confirmation en deux touches. Tant qu'une pièce n'a jamais été renseignée, elle affiche « à renseigner ». Les pièces sont retrouvées toutes seules ; option `plie_materiel` pour l'encart replié.

## 1.5.0

Nouvelle carte `dockhand-hub-card` (tableau de bord Dockhand) :

- Un onglet par environnement (Docker, RPI5…), les conteneurs en pastilles colorées (en marche, arrêté, créé, à voir, ↑ mise à jour) ; au toucher, le détail avec démarrer / arrêter / redémarrer / mettre à jour (confirmation en deux touches).
- Encarts repliables : Ressources (CPU, mémoire, disque, images, volumes, conteneurs les plus gourmands), Mises à jour (chercher, tout mettre à jour), Planifications (prochaine exécution, dernier statut) et Stacks (les stacks vides sont masquées).
- Notes de version (changelog) d'une mise à jour disponible : bouton dans le détail du conteneur et dans l'encart Mises à jour (notes de l'entité de mise à jour ou, à défaut, « releases » GitHub du projet de l'image lues par MAJ Watch (installé requis), lien vers la page de la version, ligne « breaking change » mise en évidence).
- Alertes de mise à jour, mêmes règles que MAJ Watch : correctif de sécurité, correctif critique ou urgent, rupture de compatibilité, prérequis (si MAJ Watch est chargé). Pastille « ! » sur le conteneur, bandeaux dans le détail et dans l'encart Mises à jour, compteur dans l'en-tête.
- Conteneurs retrouvés par la clé de traduction de leurs entités (état, santé), plus par le nom : un conteneur dont les entités s'appellent `etat_…` n'est plus noté « indisponible ».
- Notes de version : si la version installée est préliminaire (`-dev`, `-beta`, image `edge`…), les préversions GitHub sont prises en compte et seules les releases plus récentes sont listées ; sans release plus récente, un message l'explique au lieu d'afficher d'anciennes notes.
- Nginx Proxy Manager : liste déroulante « Lier à un conteneur » sur chaque hôte sans conteneur reconnu (✏️ pour modifier un lien). Les choix sont enregistrés dans les données de l'utilisateur Home Assistant (suivent sur tous ses appareils), aucun code à écrire. L'option `npm_liens` reste possible.
- Pastille-icône sur chaque conteneur selon le tag de son image : 🔄 latest, 📌 version fixée, 🧪 dev/edge/nightly, 🚧 beta/rc, 🏷️ autre. Rappelée dans le détail et la légende.
- Pastilles plus grandes et plus espacées (badges sans chevauchement) ; mémoire masquée quand la source renvoie 0 partout.
- Détail d'un conteneur : adresse IP et réseau, redémarrages et code de sortie, tags Dockhand (avec filtre par tag au-dessus des pastilles), mise à jour automatique (activable si Dockhand fournit l'interrupteur, sinon lecture seule) et compteur « auto n/total » dans l'en-tête, courbes de débit réseau et disque (repliables), réglages repliables (politique de redémarrage, limites mémoire/CPU/processus, avec confirmation). Chaque bloc n'apparaît que si Dockhand fournit la donnée.
- Habillage dans la charte Paramètres : en-tête en dégradé avec pastilles de résumé colorées (en marche, arrêtés, mises à jour, alertes, auto), sections avec bandeau de couleur et emoji en filigrane, tuiles de ressources en dégradé, pastilles de conteneurs en dégradé, détail du conteneur en pastilles d'information, barres colorées selon la charge, lignes NPM réalignées.
- Nginx Proxy Manager : tuile de certificat (jours restants, barre de validité sur 90 jours, expiration, renouvellement, domaines) en vert, orange ou rouge selon l'échéance.
- Nginx Proxy Manager en cartes par hôte (2 par ligne) : tuiles de résumé (actifs, désactivés, à lier), interrupteur à confirmation, adresse:port, et correspondance avec le conteneur (pastille cliquable qui ouvre son détail, ✏️ pour la modifier, liste « Lier à un conteneur… » pour les hôtes non reconnus).
- Détail d'un conteneur : courbes CPU et mémoire sur 24 h (historique de HA), état, version, ses adresses Nginx Proxy Manager (lien + activer/désactiver).
- Stacks détaillées (touche pour déplier) : type, état, total CPU/mémoire, conteneurs de la stack avec leur version et leurs mesures, mises à jour en attente, démarrer / arrêter / redémarrer / redéployer.
- Encart Nginx Proxy Manager (intégration npm_switches) : hôte:port de chaque adresse lus par l'API NPM en lecture seule (commandes REST `npm_token` et `npm_get`, facultatif) ; hôtes rattachés à leur conteneur par le nom du sous-domaine (correspondances manuelles avec l'option `npm_liens`), activer/désactiver, certificats.
- Les entités sont retrouvées par appareil Dockhand : rien à saisir. Réglable dans le formulaire.

## 1.4.4

`trajet-train-card`, frise « Prévu et réel » : l'heure réelle d'une gare est maintenant celle où le téléphone quitte la gare (départ), et pour la gare d'arrivée celle où il y arrive. Avant, c'était le point le plus proche de la gare, ce qui donnait des retards faux quand le téléphone restait un moment à proximité (attente, correspondance). Les positions sont cherchées dans un rayon de 1,5 km autour de la gare ; sans position dans ce rayon, le point le plus proche (à moins de 3 km) sert de repli.

## 1.4.3

`trajet-train-card` : affichage immédiat. La carte demande d'abord le train avec des lignes droites (réponse rapide), puis remplace par le tracé des vraies voies dès que Composteur les a chargées. Plus de blocage sur « Recherche du train… » pendant le téléchargement des voies.

Nouvelle frise « Prévu et réel, gare par gare » (option `frise`, activée par défaut) : pour chaque gare du billet, l'heure prévue, l'heure réelle et l'écart en minutes. L'heure réelle est celle où ton téléphone est passé le plus près de la gare (historique GPS, repérée « GPS ») ; à défaut, l'heure réelle annoncée par la SNCF, ou estimée pour les gares à venir.

Corrections vues sur un vrai téléphone :

- La carte occupe toute la largeur (elle laissait une bande vide à droite).
- Seule la partie du billet est tracée (gare de montée → gare de descente) et le titre reprend le type de train du billet.
- Étiquettes de gares réduites au départ, à l'arrivée et à la prochaine gare (elles se chevauchaient).
- Message « Trajet terminé » après l'arrivée, et tolérance plus large au tracé quand une partie est en ligne droite (plus de faux « tu es à X km de la ligne »).

## 1.4.2

`trajet-train-card` : avec `masquer_hors_jour`, la carte reste aussi affichée le jour d'arrivée d'un voyage de nuit (départ la veille), après l'arrivée du train, comme l'événement de l'agenda.

## 1.4.1

`trajet-train-card` : nouvelle option `masquer_hors_jour` (réglable dans le formulaire). La carte n'apparaît que les jours où l'agenda « Billets » contient un voyage (départ aujourd'hui, ou voyage en cours à cheval sur minuit) ; elle montre alors le premier train du jour pas encore terminé.

## 1.4

Nouvelle carte `trajet-train-card` (« Mon trajet ») : ta position GPS sur une carte pendant un trajet en train.

- Carte OpenStreetMap (foncée en thème sombre) avec le tracé du train, les gares, ta position et un rond pointillé « où tu devrais être à cette heure ».
- Badge « en avance / à l'heure / en retard de X min » par rapport à l'horaire prévu, prochaine gare (heure, dans combien de temps), vitesse, distance et durée restantes.
- Le train vient de l'agenda « Billets » (comme « Mes billets »), ou d'un numéro de train fixé à la main. Bouton « Suivre le train » pour zoomer sur ta position.
- Demande Composteur 1.7.2 ou plus (coordonnées des gares dans `composteur.suivi_train`) et un traqueur GPS (appli HA). Réglable dans le formulaire.
- Le tracé suit les voies ferrées quand Composteur 1.7.2 les fournit (OpenStreetMap par défaut, ou données SNCF, au choix dans les options de Composteur) ; sinon il relie les gares en ligne droite.

## 1.3

Trois nouvelles cartes de gestion :

- `transmission-gestion-card` : une ou plusieurs instances Transmission avec sélecteur ; une instance indisponible apparaît en zone hachurée et redevient utilisable seule une fois réparée. Statistiques, mode tortue, tout suspendre/reprendre, liste des torrents (pause, reprise, retrait avec confirmation) et ajout par lien magnet ou URL. Elle montre aussi les données de la session (téléchargé et envoyé), les torrents démarrés, le dernier événement (démarré, terminé, retiré) et, pour chaque torrent, un encart repliable de détails (dossier, étiquettes, dates).
- `audiobookshelf-card` : reprise de l'écoute sur une enceinte (choix par pastilles), effacer la progression (avec confirmation), temps d'écoute, bibliothèques avec scan, année en revue et serveur. Les bibliothèques affichent le dernier ajout et un scan en cours (avec le bouton occupé) ; le serveur affiche utilisateurs, sessions ouvertes, état du temps réel et mise à jour de l'intégration. Chaque bibliothèque a un encart repliable « Derniers ajouts » (les 10 derniers éléments : couverture, titre, auteur, narrateur, série, genres, date, lien vers Audiobookshelf).
- `seerr-card` : demandes avec leur vrai statut (en attente, en cours, partiel, disponible, supprimé, refusée), filtres, recherche et demande de film ou série. Elle passe par l'API de Seerr via les commandes REST `seerr_get` et `seerr_demande` (à déclarer dans configuration.yaml, clé API dans secrets.yaml), car le service `get_requests` de l'intégration plante sur certaines séries. Elle gère aussi les demandes en HD et 4K (une ligne par film, un bandeau HD, 4K ou HD + 4K), les séries à plusieurs demandes (saisons), le profil choisi dans Radarr/Sonarr, relancer / approuver / refuser une demande, les problèmes signalés (liste, résoudre, rouvrir, signaler), les demandes par personne, un carrousel des prochaines sorties et la liste de souhaits. Les actions passent par une troisième commande REST, `seerr_post`. Avancement des téléchargements (pourcentage et temps restant) et lien vers Jellyfin pour les médias disponibles.

## 1.2.4

`cpap-synthese-card` : correction de la frise. Quand le téléphone reste « écran allumé » toute la nuit, la nuit entière apparaissait hachurée alors que la CPAP indiquait 7 h 51 d'utilisation. La durée des interruptions mesurée par la CPAP (plage de la nuit moins utilisation) fait maintenant référence : sans interruption, aucune zone hachurée ; si l'écran allumé dépasse nettement cet écart, il est ignoré pour placer la pause.

## 1.2.3

`tuile-card` et tuiles du menu : le toucher peut ouvrir la fiche de l'entité (`tap_more_info`), une action peut se lancer au maintien (`hold_action`) et le bandeau a un fond neutre gris au texte centré (`neutral`).

## 1.2.2

- Nouvelle carte `tuile-card` : une seule tuile (styles bandeau, paramètres, accueil, mesure) avec lien, fenêtre (`#popup`) ou action au toucher (service, entité, données), réglable dans le formulaire.
- `menu-tuiles-card` : chaque tuile peut aussi avoir une `action`.

## 1.2.1

`menu-tuiles-card` : nouveau style `bandeau` (boutons larges de 56 px : icône, nom ›, sous-titre calculé, dégradé, page ou `#fenêtre`), réglable dans le formulaire.

## 1.2.0

- `menu-tuiles-card` : nouveau style `accueil` (tuiles de l'accueil : icône, couleur d'accent, tuile allumée selon une condition `active_if`, 4 colonnes sur mobile et `columns_desktop` sur grand écran).
- Nouvelle carte `tuiles-mesure-card` : tuiles de mesure ou d'entité (valeur, barre, pastille, lignes, dégradé, grisé si indisponible), réglables dans le formulaire.

## 1.1.0

`menu-tuiles-card` : chaque tuile peut afficher une pastille et des lignes de texte calculées, réglables dans le formulaire (ha-form).

- Jetons `{entité}`, `{entité.attribut}`, formats `|0` (décimales), `|fr`, `|heure`, `|date`, `|il_y_a` et tables `a=x,b=y,*=z`.
- Compteurs `{count:…}`, `{maj:…}`, `{last:automation|…}`, `{lowest:…}`.
- Conditions `[A = B]` en début de ligne, couleur de pastille par règles, dégradé par tuile, condition d'affichage `show_if`, catégorie sans titre.
- Rien ne change pour les menus existants.

Nouvelle option `verrou` (capteur « device_locked » du téléphone) : seul un écran allumé ET déverrouillé compte comme une pause. L'écran externe d'un téléphone pliant qui s'allume la nuit en charge est ainsi ignoré.

## 1.0.3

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
