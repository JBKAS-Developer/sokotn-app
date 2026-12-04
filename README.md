# SokoTN

SokoTN est une marketplace mobile-first pour les boutiques locales de Goma. Les comptes, boutiques et produits affichés proviennent de Supabase. Aucun compte ni produit de démonstration n’est chargé dans le catalogue.

## Fonctionnalités disponibles
- Catalogue Supabase avec recherche par nom, description, boutique ou catégorie, filtres de prix, disponibilité, boutique et délai de livraison.
- Fiches produit avec prix, stock, délai affiché, contact de la boutique et avis réservés aux achats livrés.
- Panier et commandes enregistrés dans Supabase; suivi du statut dans l'espace de compte.
- Comptes client/vendeur, authentification Google (après configuration OAuth Supabase), favoris, stories et messagerie en direct.
- Étiquettes personnalisées de discussions, fils de messages associés aux stories et vitrines avec politiques, modes de paiement et position OpenStreetMap.
- Assistant SokoTN pour guider les acheteurs, et réponses automatiques de boutique activables depuis les réglages vendeur.
- Espace vendeur pour publier des offres, modifier le prix et le stock, archiver des produits, traiter les commandes de sa boutique et demander la certification.
- Suivi de commande par étapes et avis uniquement après livraison vérifiée.
- Saisie libre de l'adresse de livraison et estimation des frais par boutique.

## Intégrations non disponibles
- Le paiement Mobile Money/Getapay n'est pas connecté. Le parcours de commande propose uniquement le paiement cash à la livraison; aucune transaction Mobile Money n'est déclenchée.
- Les assistants IA nécessitent le déploiement de la fonction Supabase et la configuration de la clé OpenAI.
- Sans configuration Supabase, le catalogue reste vide et indique que la connexion doit être configurée.

## Configuration Supabase
1. Copiez `.env.example` vers `.env.local` et renseignez la clé publique `anon`/`publishable` du projet (`VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, ou `VITE_SUPABASE_PUBLISHABLE_KEY`). Le fichier `.env.local` ne doit pas être commité. N’utilisez jamais la clé `service_role` dans le navigateur.
2. Dans Supabase → SQL Editor, exécutez `supabase/migrations/20261203123000_initial_schema.sql`.
3. Exécutez ensuite `supabase/migrations/20261203123001_verified_product_reviews.sql` pour activer les avis vérifiés.
4. Exécutez enfin `supabase/migrations/20261203123002_safe_seller_order_updates.sql` pour permettre aux vendeurs de faire avancer une commande qui contient uniquement des produits de leur boutique.
5. Exécutez `supabase/migrations/20261204100000_require_seller_details.sql` pour empêcher la création de boutiques vendeuses sans coordonnées réelles.
6. Exécutez `supabase/migrations/20261204120000_messaging_shop_preferences.sql` pour les étiquettes de conversations, les stories liées aux messages et les réglages de boutique.
7. Exécutez `supabase/migrations/20261204122500_message_realtime.sql` pour activer la réception en direct des messages.
8. Dans Supabase → Authentication → Providers, activez Google et renseignez l’identifiant/secret OAuth Google. Ajoutez l’URL du site local et l’URL de production dans la liste des redirections autorisées.
9. Pour les assistants IA, définissez le secret `OPENAI_API_KEY` avec `supabase secrets set OPENAI_API_KEY=...`, puis déployez `supabase functions deploy soko-assistant`. Le modèle est `gpt-4o-mini` par défaut; `OPENAI_MODEL` peut le remplacer.
10. Lancez `npm install`, puis `npm run dev` (redémarrez Vite après toute modification des variables `.env`).

La migration initiale crée les tables du catalogue, des profils et boutiques, des favoris, adresses, commandes, stories, conversations/messages, certifications et notifications. Elle active aussi les politiques RLS et les buckets d’images avec upload limité au dossier de chaque utilisateur. Les catégories de cette migration servent uniquement à classer les offres; aucun compte ou produit n’est prérempli. La migration suivante ajoute les avis et n'autorise leur publication qu'après la livraison d'un produit acheté par le client connecté. La troisième migration limite les changements de statut aux vendeurs responsables de tous les articles d'une commande et aux transitions permises.

L’assistant SokoTN s’appuie sur le catalogue public et les informations de boutique fournies par les vendeurs. La clé OpenAI reste un secret de fonction Supabase et n’est jamais intégrée au navigateur. Les réponses automatiques de boutique ne sont envoyées que si le vendeur active l’assistant.

## Organisation de l'équipe
À préciser par le Lead tech.

## Workflow Git & GitHub
1. Toujours récupérer les nouveautés de `main` avant de coder (`git checkout main` puis `git pull origin main`).
2. Travailler sur sa propre branche dédiée (`git checkout -b nom-de-la-branche`), jamais directement sur `main`.
3. Publier sa branche (`git push origin nom-de-la-branche`) et ouvrir une **Pull Request** sur GitHub pour validation avant fusion dans `main`.
