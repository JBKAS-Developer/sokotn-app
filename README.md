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
- Carnet d'adresses client, boutiques suivies, codes promotionnels et demandes de retour après livraison.
- Outils vendeur pour les coupons, les zones/frais de livraison, les statistiques de vues et les demandes de retrait à traiter.
- Justificatifs KYC téléversés dans un stockage privé; les paiements Mobile Money et les transferts restent désactivés en attendant le prestataire.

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
9. Exécutez `supabase/migrations/20261204130000_marketplace_features.sql` pour activer le carnet d'adresses, les boutiques suivies, les coupons, les retours, les demandes de retrait, les statistiques de vues, les promotions, les zones de livraison et le dépôt privé des justificatifs KYC.
10. Exécutez `supabase/migrations/20261209120000_seller_signup_rate_limit.sql` pour activer la limite anti-abus de l’inscription vendeur sans OTP.
11. Connectez le CLI au bon projet (`supabase login`, puis `supabase link --project-ref <référence-du-projet>`) et déployez `supabase functions deploy seller-signup`. Cette fonction crée les comptes vendeurs confirmés côté serveur, puis l’application ouvre une session avec le mot de passe choisi. La fonction utilise `SUPABASE_SERVICE_ROLE_KEY` uniquement dans l’environnement Edge; ne copiez jamais cette clé dans `.env.local`, le navigateur ou GitHub.
12. Pour les assistants IA, définissez le secret `OPENAI_API_KEY` avec `supabase secrets set OPENAI_API_KEY=...`, puis déployez `supabase functions deploy soko-assistant`. Le modèle est `gpt-4o-mini` par défaut; `OPENAI_MODEL` peut le remplacer.
13. Lancez `npm install`, puis `npm run dev` (redémarrez Vite après toute modification des variables `.env`).

## Inscription vendeur sans OTP

- Le parcours vendeur appelle la fonction Edge `seller-signup`. Elle crée le compte Auth avec l’adresse automatiquement confirmée, puis le navigateur ouvre une session par e-mail et mot de passe. Aucun OTP ou e-mail de confirmation n’est envoyé au vendeur.
- Ce contournement est limité au rôle vendeur. Le parcours client et ses réglages de confirmation e-mail restent inchangés.
- La fonction est publique pour permettre l’inscription, impose une limite de cinq tentatives par adresse IP et par heure, valide les champs côté serveur et n’accepte que la création du rôle vendeur. La clé `service_role` ne quitte jamais la fonction Edge.
- Le trigger `on_auth_user_created` crée le profil et la boutique dans la même transaction que le compte Auth. Si le vendeur ne saisit pas de présentation, l’application transmet une courte description par défaut afin de satisfaire le schéma de la boutique.
- L’inscription vendeur ne fonctionnera pas dans un environnement où la migration de limite ou la fonction Edge n’a pas encore été appliquée/déployée. Un push Git vers Vercel ne déploie pas les fonctions Supabase automatiquement.
- Configurez **Site URL** avec `https://sokotn-app.vercel.app` et ajoutez `https://sokotn-app.vercel.app/**`, `http://localhost:5173/**` et `http://localhost:3000/**` aux URL de redirection autorisées.
- La réinitialisation du mot de passe continue d'envoyer un lien par e-mail; configurez un fournisseur SMTP autorisé dans **Authentication → SMTP Settings** avec une adresse d'expéditeur vérifiée. Avec Resend, le domaine de l'adresse d'expédition doit être vérifié et l'adresse `From` doit utiliser ce domaine.
- L'inscription exige un nom complet et un numéro valide; les numéros locaux congolais sont normalisés au format `+243…`. Une connexion client Google sans numéro reste possible et propose de compléter le profil après connexion.
- Depuis l'écran de connexion, **Mot de passe oublié ?** envoie un lien de récupération à l'origine active du site. L'événement `PASSWORD_RECOVERY` ouvre le formulaire de nouveau mot de passe, dont l'enregistrement appelle `auth.updateUser({ password })`. Autorisez les origines de production et locales ci-dessus dans les URL de redirection Supabase.
- Configurez **Site URL** avec `https://sokotn-app.vercel.app` et ajoutez `https://sokotn-app.vercel.app/**`, `http://localhost:5173/**` et `http://localhost:3000/**` aux URL de redirection autorisées.
- La réinitialisation du mot de passe continue d'envoyer un lien par e-mail; configurez un fournisseur SMTP autorisé dans **Authentication → SMTP Settings** avec une adresse d'expéditeur vérifiée. Avec Resend, le domaine de l'adresse d'expédition doit être vérifié et l'adresse `From` doit utiliser ce domaine.
- L'inscription par e-mail exige un nom complet et un numéro valide; les numéros locaux congolais sont normalisés au format `+243…` avant d'être copiés dans `profiles`. L'inscription vendeur exige aussi les coordonnées et la présentation de la boutique; services et numéro d'enregistrement restent facultatifs. Une connexion client Google sans numéro reste possible et propose de compléter le profil après connexion.
- Depuis l'écran de connexion, **Mot de passe oublié ?** envoie un lien de récupération à l'origine active du site. L'événement `PASSWORD_RECOVERY` ouvre le formulaire de nouveau mot de passe, dont l'enregistrement appelle `auth.updateUser({ password })`. Autorisez les origines de production et locales ci-dessus dans les URL de redirection Supabase.

### Auth et données applicatives

Supabase Auth et Supabase Postgres sont actuellement les sources de vérité. `profiles.id` référence `auth.users.id`, et les politiques/fonctions de la base utilisent l'identité JWT Supabase (`auth.uid()`). Le client navigateur et les requêtes applicatives dépendent également des API Supabase; Neon ou un autre service Postgres n'est pas configuré. Le déplacement des données applicatives nécessiterait une API serveur authentifiée (ou une validation JWT compatible), de nouvelles politiques et migrations, puis une migration de données planifiée. Ne connectez pas le navigateur directement à une chaîne de connexion Postgres.

### Réinitialisation unique des comptes avant les essais

À la demande du propriétaire, le script `supabase/manual/one-time-production-account-reset.sql` permet de vider les comptes existants avant les essais. Ce fichier est volontairement hors de `supabase/migrations` : aucun push ni déploiement ne le lance automatiquement. Il doit être exécuté manuellement une seule fois dans le SQL Editor du bon projet. `TRUNCATE ... CASCADE` supprime aussi les données dépendantes (boutiques, produits, commandes, conversations, favoris et notifications); cette action est irréversible.

La migration initiale crée les tables du catalogue, des profils et boutiques, des favoris, adresses, commandes, stories, conversations/messages, certifications et notifications. Elle active aussi les politiques RLS et les buckets d’images avec upload limité au dossier de chaque utilisateur. Les catégories de cette migration servent uniquement à classer les offres; aucun compte ou produit n’est prérempli. La migration suivante ajoute les avis et n'autorise leur publication qu'après la livraison d'un produit acheté par le client connecté. La troisième migration limite les changements de statut aux vendeurs responsables de tous les articles d'une commande et aux transitions permises.

L’assistant SokoTN s’appuie sur le catalogue public et les informations de boutique fournies par les vendeurs. La clé OpenAI reste un secret de fonction Supabase et n’est jamais intégrée au navigateur. Les réponses automatiques de boutique ne sont envoyées que si le vendeur active l’assistant.

## Organisation de l'équipe
À préciser par le Lead tech.

## Workflow Git & GitHub
1. Toujours récupérer les nouveautés de `main` avant de coder (`git checkout main` puis `git pull origin main`).
2. Travailler sur sa propre branche dédiée (`git checkout -b nom-de-la-branche`), jamais directement sur `main`.
3. Publier sa branche (`git push origin nom-de-la-branche`) et ouvrir une **Pull Request** sur GitHub pour validation avant fusion dans `main`.
