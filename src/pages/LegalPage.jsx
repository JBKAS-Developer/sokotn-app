// Pages légales : conditions d'utilisation, confidentialité, retours et litiges.
// Adresse : #/legal/conditions, #/legal/confidentialite, #/legal/litiges
import { useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileContract, faHandshake, faPrint, faUserShield } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { money } from '../app/shared.jsx';

const UPDATED = '17 décembre 2026';

function documents({ appName, email, phone, fee, badge }) {
  const contact = [email && `par e-mail à ${email}`, phone && `par téléphone ou WhatsApp au ${phone}`].filter(Boolean).join(', ') || 'depuis la rubrique « Aide » de votre compte';
  return {
    conditions: {
      icon: faFileContract,
      title: 'Conditions générales d’utilisation',
      intro: `Ces conditions expliquent comment fonctionne ${appName}, ce que vous pouvez y faire et ce que chacun s’engage à respecter. En créant un compte ou en passant une commande, vous les acceptez.`,
      sections: [
        ['Qui sommes-nous ?', [
          `${appName} est une place de marché en ligne qui met en relation des boutiques de Goma et leurs clients. La plateforme est exploitée dans le cadre du projet réalisé pour TSK Company, Mabanga Nord, Osso 2, n° 226, Rue Maman Gouverneur, Goma, République démocratique du Congo.`,
          `Vous pouvez nous joindre ${contact}.`
        ]],
        ['Le rôle de SokoTN', [
          `${appName} n’est pas le vendeur des produits. Chaque boutique fixe ses prix, décrit ses produits, gère son stock et prépare ses commandes. La vente est conclue entre le client et la boutique.`,
          `${appName} fournit les outils : catalogue, messagerie, commande, suivi de livraison, avis, et un service d’aide en cas de litige. Nous intervenons aussi pour faire respecter ces conditions.`
        ]],
        ['Votre compte', [
          'Vous devez avoir au moins 18 ans, ou l’accord d’un parent ou tuteur, pour créer un compte.',
          'Les informations que vous donnez (nom, téléphone, adresse) doivent être exactes. Elles servent à vous livrer et à vous contacter.',
          'Votre mot de passe est personnel. Toute action faite depuis votre compte est considérée comme faite par vous. Prévenez-nous immédiatement si vous pensez que quelqu’un l’utilise sans votre accord.',
          'Un compte par personne. Les faux comptes et les comptes créés pour contourner une sanction sont interdits.'
        ]],
        ['Commandes, prix et paiement', [
          'Les prix sont affichés par les boutiques, en francs congolais ou en dollars. Le montant à payer est confirmé dans le panier avant la commande.',
          `La livraison coûte ${money(fee)} par commande, partout à Goma. Ce montant est indiqué dans le panier avant de valider.`,
          'Le paiement se fait en espèces à la livraison ou par Mobile Money, selon ce que propose la boutique. Ne payez jamais en dehors des moyens indiqués dans l’application.',
          'Une commande peut être annulée tant qu’elle n’a pas été remise au livreur. La boutique peut refuser une commande si le produit n’est plus disponible ; vous en êtes alors informé.'
        ]],
        ['Livraison et code de réception', [
          'Chaque commande a un code de réception à 4 chiffres, visible uniquement dans votre compte.',
          'Donnez ce code au livreur seulement quand vous avez le colis en main et que vous l’avez vérifié. Le code confirme que vous avez bien reçu la commande : ne le communiquez jamais par téléphone ou par message avant la livraison.',
          'Les délais affichés sont des estimations données par la boutique. En cas de retard important, vous pouvez écrire à la boutique depuis la messagerie ou signaler un problème.'
        ]],
        ['Engagements des boutiques', [
          'Ne vendre que des produits autorisés en RDC, dont la boutique a le droit de disposer, décrits honnêtement avec de vraies photos.',
          'Tenir le stock à jour, confirmer ou refuser rapidement les commandes, et livrer dans les délais annoncés.',
          'Répondre aux litiges dans un délai de 48 heures et respecter les décisions de SokoTN.',
          'Ne pas demander au client de payer ou de commander en dehors de l’application pour éviter ses protections.',
          'Sont notamment interdits : armes, munitions, drogues, médicaments sans autorisation, produits contrefaits ou volés, animaux protégés, contenus pornographiques, documents officiels, et tout produit interdit par la loi.'
        ]],
        ['Le badge « Certifiée »', [
          `Le badge signale une boutique dont l’identité a été vérifiée par l’équipe et qui a déjà fait ses preuves. Il ne peut être demandé qu’après au moins ${badge.minDays} jours d’activité, ${badge.minDeliveredOrders} commandes livrées à ${badge.minBuyers} clients différents, une note moyenne d’au moins ${String(badge.minRating).replace('.', ',')}/5 et aucun litige perdu récemment.`,
          'La demande comprend une pièce d’identité, un selfie, une photo de l’activité, l’adresse, le numéro Mobile Money et, si possible, une personne de référence. L’équipe peut appeler le vendeur avant de décider.',
          'Le badge peut être retiré à tout moment, notamment en cas de litiges perdus, de fausses informations ou de non-respect de ces conditions.'
        ]],
        ['Avis, messages et stories', [
          'Seuls les clients ayant reçu leur commande peuvent laisser un avis. Un avis doit être honnête et porter sur le produit ou le service.',
          'Sont interdits dans les avis, messages et stories : insultes, menaces, propos haineux, fausses informations, publicité pour d’autres sites, données personnelles d’autrui et contenus choquants.',
          'Les boutiques peuvent répondre publiquement aux avis. SokoTN peut retirer tout contenu contraire à ces règles.'
        ]],
        ['Argent des boutiques et commission', [
          `À ce jour, ${appName} ne prélève aucune commission sur les ventes. Toute commission future sera annoncée aux boutiques au moins 30 jours avant son entrée en vigueur.`,
          'Les boutiques peuvent demander le versement de leurs ventes payées. Les sommes liées à un litige en cours restent bloquées jusqu’à la décision, et les remboursements décidés sont déduits du solde.'
        ]],
        ['Sanctions', [
          'En cas de non-respect de ces conditions, SokoTN peut, selon la gravité : retirer un contenu, masquer un produit, désactiver une boutique, retirer le badge ou bloquer un compte. Le motif est indiqué à la personne concernée.',
          'Le blocage d’un compte est décidé par le super administrateur de SokoTN. Vous pouvez contester une sanction en nous écrivant.'
        ]],
        ['Responsabilité', [
          'SokoTN fait de son mieux pour que le service fonctionne sans interruption, mais ne peut pas le garantir (coupures de réseau, maintenance, pannes).',
          'Chaque boutique est responsable de ses produits, de leurs descriptions et de leur livraison. SokoTN aide à régler les litiges mais n’est pas responsable des défauts d’un produit vendu par une boutique.'
        ]],
        ['Modifications et droit applicable', [
          'Ces conditions peuvent évoluer. En cas de changement important, vous serez prévenu dans l’application avant son entrée en vigueur.',
          'Ces conditions sont soumises au droit de la République démocratique du Congo. En cas de désaccord, nous cherchons d’abord une solution amiable ; à défaut, les juridictions compétentes de Goma pourront être saisies.'
        ]]
      ]
    },
    confidentialite: {
      icon: faUserShield,
      title: 'Politique de confidentialité',
      intro: `Cette page explique quelles informations ${appName} collecte, pourquoi, qui peut les voir et comment vous gardez le contrôle sur vos données.`,
      sections: [
        ['Les informations que nous collectons', [
          'Votre compte : nom, adresse e-mail, numéro de téléphone, photo de profil (facultative), et votre type de compte (client ou boutique).',
          'Vos commandes : articles, montants, adresse et repère de livraison, position GPS si vous choisissez de l’ajouter, nom du livreur, étapes de livraison.',
          'Vos échanges : messages avec les boutiques, avis, photos jointes aux avis et aux litiges, discussions de litige.',
          'Pour les boutiques : nom et coordonnées de la boutique, produits, stories, et, si vous demandez le badge, les pièces du dossier (pièce d’identité, selfie, photo de l’activité, adresse, numéro Mobile Money, personne de référence).',
          'Informations techniques : produits et stories consultés (pour les statistiques des boutiques), dernière connexion, et l’abonnement aux notifications si vous les activez.'
        ]],
        ['Pourquoi nous les utilisons', [
          'Faire fonctionner le service : créer votre compte, transmettre vos commandes, organiser la livraison, vous envoyer des notifications.',
          'Sécurité et confiance : vérifier l’identité des boutiques qui demandent le badge, prévenir la fraude, traiter les litiges.',
          'Améliorer SokoTN : statistiques globales sur l’utilisation du service.',
          'Vous informer : annonces de SokoTN dans l’application et, si nous l’activons, par e-mail.',
          'Nous ne vendons jamais vos données.'
        ]],
        ['Qui peut voir vos informations', [
          'La boutique à qui vous commandez voit votre nom, votre téléphone et votre adresse de livraison, uniquement pour préparer et livrer la commande. Le livreur reçoit ce qui est nécessaire pour vous trouver.',
          'Votre code de réception n’est visible que par vous.',
          'Vos avis sont publics, avec votre nom tel qu’il apparaît sur votre compte, ainsi que leurs photos.',
          'Les pièces du dossier de badge sont stockées dans un espace privé, accessible uniquement au vendeur concerné et aux membres de l’équipe habilités à examiner les demandes.',
          'Les échanges et photos d’un litige sont visibles par le client, la boutique concernée et l’équipe chargée des litiges.',
          'Toutes les actions de l’équipe d’administration sont enregistrées dans un journal interne.'
        ]],
        ['Nos prestataires', [
          'Supabase : hébergement de la base de données, des fichiers et de la connexion aux comptes.',
          'Vercel : hébergement du site.',
          'Google : seulement si vous choisissez « Continuer avec Google » pour vous connecter.',
          'OpenAI : les questions posées à l’assistant d’achat sont transmises à ce service pour générer une réponse. N’y écrivez pas d’informations personnelles.',
          'Les services de notification de votre navigateur ou de votre téléphone, si vous activez les notifications.',
          'Un service d’envoi d’e-mails pour les messages importants (décision sur le badge, annonces).',
          'Ces prestataires peuvent héberger des données en dehors de la RDC. Nous ne leur transmettons que ce qui est nécessaire au service.'
        ]],
        ['Combien de temps nous les gardons', [
          'Les données de votre compte sont conservées tant que votre compte existe.',
          'Les commandes et litiges sont conservés aussi longtemps que nécessaire pour gérer les réclamations et respecter nos obligations, puis supprimés ou rendus anonymes.',
          'Les pièces d’un dossier de badge sont conservées tant que la boutique est active, puis supprimées au plus tard 12 mois après la fermeture de la boutique, sauf obligation légale de les garder.',
          'À la suppression d’un compte, ses données sont effacées, à l’exception de ce que nous devons garder pour régler un litige en cours ou respecter la loi.'
        ]],
        ['Vos droits', [
          'Vous pouvez consulter et corriger vos informations à tout moment depuis votre compte.',
          `Vous pouvez demander une copie de vos données, la suppression de votre compte ou poser toute question sur vos données ${contact}. Nous répondons dans un délai d’un mois.`,
          'Vous pouvez désactiver les notifications à tout moment dans les paramètres de votre compte ou de votre téléphone.'
        ]],
        ['Sécurité', [
          'Les échanges avec SokoTN sont chiffrés (HTTPS). L’accès aux données est limité par des règles strictes : chacun ne voit que ce qui le concerne, et l’équipe n’accède qu’aux informations nécessaires à sa mission.',
          'Aucun système n’est parfait : si une fuite de données vous concernant devait se produire, nous vous en informerions.'
        ]],
        ['Cadre légal et modifications', [
          'Nous traitons vos données conformément à la législation de la République démocratique du Congo sur la protection des données personnelles, notamment le Code du numérique.',
          'Cette politique peut évoluer ; la date de mise à jour figure en haut de la page. En cas de changement important, vous serez prévenu dans l’application.'
        ]]
      ]
    },
    litiges: {
      icon: faHandshake,
      title: 'Politique de retours et litiges',
      intro: 'Un problème avec une commande ? Voici comment le signaler et comment il est réglé, étape par étape.',
      sections: [
        ['Quand signaler un problème', [
          'Produit abîmé, mauvais produit, différent de l’annonce, article manquant ou contrefaçon : dans les 7 jours qui suivent la livraison.',
          'Commande non reçue : dès que la commande est indiquée « en route ».',
          'Le signalement se fait depuis votre compte : « Mes commandes » puis « Signaler un problème ». Une seule demande par commande et par boutique.'
        ]],
        ['Ce qu’il faut fournir', [
          'Une explication claire de ce qui s’est passé.',
          'Des photos (jusqu’à 4), obligatoires pour un produit abîmé, un mauvais produit ou une contrefaçon : produit, étiquette, emballage.',
          'La solution souhaitée : remboursement, échange, réparation ou remboursement partiel.'
        ]],
        ['Étape 1 : la boutique répond sous 48 heures', [
          'La boutique accepte la demande et organise la solution avec vous, ou la refuse en expliquant pourquoi.',
          'Vous pouvez échanger avec la boutique et ajouter des photos dans la discussion du litige.',
          'Une fois le problème réglé, confirmez-le : le litige est clôturé.'
        ]],
        ['Étape 2 : l’arbitrage de SokoTN', [
          'Vous pouvez demander l’arbitrage de SokoTN si la boutique refuse, si elle ne répond pas dans les 48 heures, si elle a accepté mais n’a rien fait au bout de 5 jours, ou si elle déclare le problème réglé alors qu’il ne l’est pas (dans les 7 jours).',
          'L’équipe examine les photos et la discussion, et peut poser des questions aux deux parties.',
          'La décision est l’une des suivantes : remboursement complet, remboursement partiel, échange, réparation, ou aucune compensation si la demande n’est pas fondée. Elle est expliquée au client et à la boutique.'
        ]],
        ['Remboursements', [
          'Pendant un litige, l’argent de la commande concernée reste bloqué sur le solde de la boutique.',
          'Un remboursement décidé est déduit du solde de la boutique.',
          'Tant que le paiement en ligne n’est pas activé, le remboursement est effectué par Mobile Money ou en espèces, organisé avec la boutique ou avec SokoTN.',
          'Les frais de livraison sont remboursés si la commande n’a jamais été reçue ou si le produit livré n’est pas le bon.'
        ]],
        ['Retour du produit', [
          'En cas d’échange ou de remboursement, la boutique peut demander que le produit lui soit rendu, dans l’état où il a été reçu, avec son emballage si possible.',
          'Les produits d’hygiène, les sous-vêtements, les produits alimentaires et les produits faits sur mesure ne sont repris qu’en cas de défaut ou d’erreur de la boutique.'
        ]],
        ['Abus', [
          'Les fausses réclamations, les photos trompeuses ou les menaces entraînent le rejet de la demande et peuvent conduire au blocage du compte.',
          'Une boutique qui perd plusieurs litiges perd son badge « Certifiée » et peut être désactivée.'
        ]]
      ]
    }
  };
}

const ORDER = [['conditions', 'Conditions d’utilisation', 'Conditions'], ['confidentialite', 'Confidentialité', 'Confidentialité'], ['litiges', 'Retours et litiges', 'Litiges']];

export function LegalPage() {
  const { appSettings, route, navigate } = useApp();
  const docs = documents({
    appName: appSettings?.branding?.appName?.trim() || 'SokoTN',
    email: appSettings?.support?.email || '',
    phone: appSettings?.support?.whatsapp || appSettings?.support?.phone || '',
    fee: Number(appSettings?.delivery?.feeFc ?? 2500),
    badge: { minDays: 30, minDeliveredOrders: 10, minBuyers: 5, minRating: 4, ...(appSettings?.certification || {}) }
  });
  const current = docs[route.id] ? route.id : 'conditions';
  const doc = docs[current];
  useEffect(() => { window.scrollTo({ top: 0 }); }, [current]);

  return <div className="page-container legal-page">
    <nav className="legal-tabs" aria-label="Documents légaux">
      {ORDER.map(([id, label, short]) => <button key={id} type="button" className={id === current ? 'is-active' : ''} aria-current={id === current ? 'page' : undefined} onClick={() => navigate(`#/legal/${id}`)}><span className="legal-tab-long">{label}</span><span className="legal-tab-short">{short}</span></button>)}
    </nav>
    <article className="legal-doc">
      <header>
        <span className="legal-icon"><FontAwesomeIcon icon={doc.icon} /></span>
        <h1>{doc.title}</h1>
        <p className="legal-updated">Dernière mise à jour : {UPDATED}</p>
        <p className="legal-intro">{doc.intro}</p>
        <button className="button button-outline button-sm legal-print" type="button" onClick={() => window.print()}><FontAwesomeIcon icon={faPrint} /> Imprimer</button>
      </header>
      <ol className="legal-toc">{doc.sections.map(([heading], index) => <li key={heading}><a href={`#/legal/${current}`} onClick={event => { event.preventDefault(); document.getElementById(`legal-${index}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{heading}</a></li>)}</ol>
      {doc.sections.map(([heading, paragraphs], index) => <section key={heading} id={`legal-${index}`}>
        <h2><span>{index + 1}.</span> {heading}</h2>
        {paragraphs.length > 1 ? <ul>{paragraphs.map(text => <li key={text}>{text}</li>)}</ul> : <p>{paragraphs[0]}</p>}
      </section>)}
    </article>
  </div>;
}
