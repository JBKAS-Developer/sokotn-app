# SokoTN

Plateforme e-commerce conçue pour le marché local avec une interface orientée mobile-first, des boutiques certifiées (badge bleu), la livraison à domicile avec localisation, le paiement Mobile Money via **Getapay**, un assistant IA d'aide à l'achat et un chatbot automatique pour les boutiques.

## Fonctionnalités prévues
- **Catalogue multi-catégories :** alimentation du jour (haricots, tomates, gâteaux, sucre, etc.), vêtements, téléphones, ordinateurs, accessoires téléphones/ordinateurs et outils de quincaillerie.
- **Délais de livraison clairs :** distinction entre produits livrés le jour même et articles nécessitant un délai estimé.
- **Boutiques certifiées (badge bleu) :** mise en avant des vendeurs vérifiés et suivi de certification dans l'espace vendeur.
- **Livraison à domicile et localisation :** saisie d'adresse/repère et option de localisation pour la livraison.
- **Paiement Mobile Money (Getapay) :** parcours de règlement mobile money intégré au tunnel d'achat.
- **Assistant IA acheteur :** aide à la recherche, au choix ou à la comparaison de produits.
- **Chatbot vendeur :** réponses automatiques aux questions fréquentes des acheteurs à la place de la boutique.
- **Espace vendeur :** création de compte boutique, publication/gestion des produits (avec délai de livraison) et demande de badge bleu.

## Organisation de l'équipe (4 membres)
- **Membre 1 (Lead Front-end & UI/UX) :** structure de l'interface, identité visuelle verte, catalogue, fiche produit, badge bleu et relecture front-end (`feat/frontend-core`).
- **Membre 2 (Panier, Localisation & Paiement) :** panier, localisation de livraison à domicile et intégration Getapay (`feat/checkout-getapay`).
- **Membre 3 (Espace Vendeur & Certification) :** comptes vendeurs, publication des produits/délais et certification (`feat/vendor-dashboard`).
- **Membre 4 (Back-end, IA & Chatbot) :** services/API, assistant IA acheteur et chatbot automatique des boutiques (`feat/backend-ai-chat`).

## Workflow Git & GitHub
1. Toujours récupérer les nouveautés de `main` avant de coder (`git checkout main` puis `git pull origin main`).
2. Travailler sur sa propre branche dédiée (`git checkout -b nom-de-la-branche`), jamais directement sur `main`.
3. Publier sa branche (`git push origin nom-de-la-branche`) et ouvrir une **Pull Request** sur GitHub pour validation avant fusion dans `main`.
