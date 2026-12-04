# SokoTN

SokoTN est une marketplace mobile-first pour les boutiques locales de Goma. Les comptes, boutiques et produits affichés proviennent de Supabase. Aucun compte ni produit de démonstration n’est chargé dans le catalogue.

## Fonctionnalités disponibles
- Catalogue Supabase avec recherche par nom, description, boutique ou catégorie, filtres de prix, disponibilité, boutique et délai de livraison.
- Fiches produit avec prix, stock, délai affiché, contact de la boutique et avis réservés aux achats livrés.
- Panier et commandes enregistrés dans Supabase; suivi du statut dans l'espace de compte.
- Comptes client/vendeur, authentification Google (après configuration OAuth Supabase), favoris, stories et messagerie.
- Espace vendeur pour publier des offres, modifier le prix et le stock, archiver des produits, traiter les commandes de sa boutique et demander la certification.
- Suivi de commande par étapes et avis uniquement après livraison vérifiée.
- Saisie libre de l'adresse de livraison et estimation des frais par boutique.

## Intégrations non disponibles
- Le paiement Mobile Money/Getapay n'est pas connecté. Le parcours de commande propose uniquement le paiement cash à la livraison; aucune transaction Mobile Money n'est déclenchée.
- Les réponses automatiques/IA pour les boutiques ne sont pas connectées au serveur. Les boutiques doivent répondre depuis la messagerie.
- Sans configuration Supabase, le catalogue reste vide et indique que la connexion doit être configurée.

## Configuration Supabase
1. Copiez `.env.example` vers `.env.local` et renseignez la clé publique `anon`/`publishable` du projet (`VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, ou `VITE_SUPABASE_PUBLISHABLE_KEY`). Le fichier `.env.local` ne doit pas être commité. N’utilisez jamais la clé `service_role` dans le navigateur.
2. Dans Supabase → SQL Editor, exécutez `supabase/migrations/20261203123000_initial_schema.sql`.
3. Exécutez ensuite `supabase/migrations/20261203123001_verified_product_reviews.sql` pour activer les avis vérifiés.
4. Exécutez enfin `supabase/migrations/20261203123002_safe_seller_order_updates.sql` pour permettre aux vendeurs de faire avancer une commande qui contient uniquement des produits de leur boutique.
5. Exécutez `supabase/migrations/20261204100000_require_seller_details.sql` pour empêcher la création de boutiques vendeuses sans coordonnées réelles.
6. Lancez `npm install`, puis `npm run dev` (redémarrez Vite après toute modification des variables `.env`).

La migration initiale crée les tables du catalogue, des profils et boutiques, des favoris, adresses, commandes, stories, conversations/messages, certifications et notifications. Elle active aussi les politiques RLS et les buckets d’images avec upload limité au dossier de chaque utilisateur. Les catégories de cette migration servent uniquement à classer les offres; aucun compte ou produit n’est prérempli. La migration suivante ajoute les avis et n'autorise leur publication qu'après la livraison d'un produit acheté par le client connecté. La troisième migration limite les changements de statut aux vendeurs responsables de tous les articles d'une commande et aux transitions permises.

## Organisation de l'équipe
À préciser par le Lead tech.

## Workflow Git & GitHub
1. Toujours récupérer les nouveautés de `main` avant de coder (`git checkout main` puis `git pull origin main`).
2. Travailler sur sa propre branche dédiée (`git checkout -b nom-de-la-branche`), jamais directement sur `main`.
3. Publier sa branche (`git push origin nom-de-la-branche`) et ouvrir une **Pull Request** sur GitHub pour validation avant fusion dans `main`.
