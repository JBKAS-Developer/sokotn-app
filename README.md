# SokoTN

SokoTN est une marketplace mobile-first pour les boutiques locales de Goma. Les comptes, boutiques et produits affichés proviennent de Supabase. Aucun compte ni produit de démonstration n’est chargé dans le catalogue.

## Fonctionnalités disponibles
- Catalogue Supabase avec recherche par nom, description, boutique ou catégorie, filtres de prix, disponibilité, boutique et délai de livraison.
- Fiches produit avec prix, stock, délai affiché, contact de la boutique et avis réservés aux achats livrés.
- Panier et commandes enregistrés dans Supabase; suivi du statut dans l'espace de compte.
- Comptes client/vendeur, authentification Google (après configuration OAuth Supabase), favoris, stories et messagerie en direct.
- Stories photo/vidéo avec filtres, recadrage, texte, prix converti, réactions, statistiques vendeur et signalement.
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
10. Exécutez `supabase/migrations/20261211233000_story_experience.sql` pour activer les vidéos, réglages de retouche, prix, réactions, signalements et statistiques détaillées des stories. Cette migration doit être appliquée à Supabase avant d’utiliser ces fonctions; le push Vercel ne l’exécute pas.
11. Pour les assistants IA, définissez le secret `OPENAI_API_KEY` avec `supabase secrets set OPENAI_API_KEY=...`, puis déployez `supabase functions deploy soko-assistant`. Le modèle est `gpt-4o-mini` par défaut; `OPENAI_MODEL` peut le remplacer.
12. Lancez `npm install`, puis `npm run dev` (redémarrez Vite après toute modification des variables `.env`).

## Stories vendeur

- Le vendeur peut ouvrir le préparateur depuis la carte « Ajouter » de l’accueil ou depuis Compte → Gérer ma boutique → Stories.
- Le préparateur accepte les images JPEG/PNG/WebP (8 Mo maximum) et les vidéos MP4/WebM/MOV (30 Mo maximum), avec filtres, recadrage, légende et prix en FC ou USD.
- Les stories d’une boutique se lisent de la plus ancienne à la plus récente. Les visiteurs peuvent répondre, aimer, ajouter aux favoris, ouvrir la boutique/le produit, partager ou signaler une story.
- Le propriétaire peut consulter les vues, les j’aime et les favoris avec les profils correspondants, puis enregistrer, partager ou supprimer sa story.
- Le prix est présenté dans la devise choisie par le visiteur au taux indicatif `USD_RATE`; les commandes restent calculées en FC.

## Inscription sans confirmation par e-mail

- Les inscriptions client et vendeur créent directement une session Supabase, sans code OTP ni e-mail de confirmation.
- `supabase/config.toml` définit `auth.email.enable_confirmations = false`. Pour répercuter ce réglage sur le projet lié, vérifiez `supabase config diff`, puis lancez `supabase config push`.
- Le trigger `on_auth_user_created` crée le profil et, pour les vendeurs, la boutique dans la même transaction que le compte Auth.
- Les adresses e-mail ne sont pas vérifiées. La réinitialisation du mot de passe continue d’envoyer un lien et nécessite un SMTP configuré dans Supabase; gardez les identifiants SMTP dans Supabase, jamais dans le navigateur, `.env.local` ou GitHub.
- Configurez **Site URL** avec `https://sokotn-app.vercel.app` et ajoutez `https://sokotn-app.vercel.app/**`, `http://localhost:5173/**` et `http://localhost:3000/**` aux URL de redirection autorisées.
- L'inscription exige un nom complet et un numéro valide; les numéros locaux congolais sont normalisés au format `+243…`. Une connexion client Google sans numéro reste possible et propose de compléter le profil après connexion.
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
