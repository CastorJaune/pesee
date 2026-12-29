# Pesée

V1 sous forme de web-app installable : saisie quotidienne du poids, objectif et historique avec courbe. Chaque iPhone conserve son propre journal dans le stockage local du navigateur; aucun compte ni serveur de données n’est utilisé. Les calories et les intégrations Apple Santé / Strava / COROS ne sont pas incluses.

## Aperçu local

Le projet n’a aucune dépendance à installer. Depuis ce dossier, lancer un serveur statique, par exemple `python -m http.server 8000`, puis ouvrir `http://localhost:8000` dans un navigateur sur le PC.

Pour l’installer sur un iPhone depuis Safari, il faudra publier ces fichiers sur un hébergement HTTPS. On pourra choisir ensemble un hébergeur gratuit; TestFlight n’est pas utilisé pour cette V1.

## Données

Le prénom, l’objectif et les mesures sont enregistrés dans `localStorage` sous la clé `pesee-v1-private-data`. Les appareils ne se synchronisent pas entre eux. Effacer les données du site dans Safari efface aussi ce journal.
