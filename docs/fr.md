# Heidelberg Wallbox Energy

Suivez et pilotez une borne **Heidelberg Energy Control** en Modbus, entièrement sur votre réseau local.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Heidelberg Wallbox Energy** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

La borne est câblée en RS-485 (Modbus RTU). Reliez-la au réseau avec une passerelle Modbus TCP (ou un pont TCP-série), puis remplissez l'onglet **Configuration** :

- **Adresse de la passerelle** : adresse IP ou nom d'hôte de la passerelle.
- **Port Modbus TCP** : 502 par défaut.
- **Adresse Modbus de la borne** : adresse esclave de la borne (1 par défaut).
- **Intervalle de rafraîchissement** : de 60 à 3600 secondes.

Le bouton **Tester la connexion** lit la borne une fois et affiche son état. Tout reste local : aucun compte cloud n'est utilisé.

## Utilisation

Dans les appareils découverts, ajoutez l'appareil **Heidelberg Energy Control**. Il expose :

- charge autorisée (interrupteur, verrou distant), courant maximal (6 à 16 A) ;
- véhicule branché, en charge, puissance, énergie totale ;
- courant et tension de chaque phase, température de la borne.

## Scènes et tableaux de bord

- **Déclencheurs** : véhicule branché, véhicule débranché, charge démarrée, charge terminée, erreur de la borne. Chacun se filtre par appareil et expose les variables `state` et `power`.
- **Actions** : autoriser ou suspendre la charge, régler le courant maximal (6 à 16 A), rafraîchir la borne (renvoie puissance, en charge et branché).
- **Widget** : _Borne de recharge_ affiche puissance, énergie totale, état, autorisation de charge et courant maximal, avec les boutons _Autoriser la charge_ et _Mettre en pause_.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-heidelberg-wallbox-energy-control/issues).
