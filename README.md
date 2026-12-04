# SokoTN

SokoTN est un prototype e-commerce mobile-first pour découvrir les boutiques locales, gérer un catalogue vendeur et parcourir un tunnel de commande de démonstration.

## Démonstration actuelle
- Catalogue multi-catégories, recherche, panier, favoris et profils de démonstration.
- Espace vendeur avec gestion des produits, stories, commandes et statut KYC.
- Les données de démonstration sont conservées localement dans le navigateur (`localStorage`) ; elles ne sont pas synchronisées entre appareils.
- Le paiement Getapay est simulé : aucune transaction réelle n'est effectuée.
- Les documents KYC ne sont ni téléversés ni conservés ; la vérification, l'authentification et les échanges ne sont pas reliés à un service serveur.

Avant une mise en production, il faudra connecter une API et une base de données, sécuriser l'authentification et le stockage KYC, et intégrer Getapay côté serveur. Les services d'assistant IA et de chatbot restent à intégrer.

## Lancer le projet
```sh
npm install
npm run dev
```

Créer la version de production avec `npm run build`.

## Organisation de l'équipe
À préciser par le Lead tech.

## Workflow Git & GitHub
1. Toujours récupérer les nouveautés de `main` avant de coder (`git checkout main` puis `git pull origin main`).
2. Travailler sur sa propre branche dédiée (`git checkout -b nom-de-la-branche`), jamais directement sur `main`.
3. Publier sa branche (`git push origin nom-de-la-branche`) et ouvrir une **Pull Request** sur GitHub pour validation avant fusion dans `main`.
