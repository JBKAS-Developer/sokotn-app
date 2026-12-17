import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faEnvelope, faEye, faFilePdf, faUpRightFromSquare, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { supabase } from '../../lib/supabase.js';
import { formatDateTime, timeAgo } from './adminConfig.js';
import { Avatar, DataTable, FilterChips, Modal, SectionHeader, StateBlock, rpc, useConfirm, useRpc } from './adminKit.jsx';
import { SellerAvatarMark, SellerBadge } from '../../components/SellerMark.jsx';

const DOC_LABELS = { kycFront: 'Pièce d’identité · recto', kycBack: 'Pièce d’identité · verso', kycSelfie: 'Selfie avec la pièce', kycActivity: 'Photo de l’activité', kycPermit: 'Patente / autorisation / RCCM', kycResidence: 'Attestation de résidence' };
const ID_LABELS = { voter_card: 'Carte d’électeur', passport: 'Passeport', driving_licence: 'Permis de conduire', refugee_card: 'Carte de réfugié / déplacé', service_card: 'Carte de service / étudiant', loss_certificate: 'Attestation de perte' };
const OPERATOR_LABELS = { mpesa: 'M-Pesa', airtel: 'Airtel Money', orange: 'Orange Money', africell: 'Afrimoney' };
const STATUS = { review: ['À vérifier', 'status-pending'], approved: ['Acceptée', 'status-delivered'], rejected: ['Refusée', 'status-cancelled'] };

function docLabel(path, index) {
  const name = path.split('/').pop() || '';
  const key = Object.keys(DOC_LABELS).find(item => name.startsWith(item));
  return key ? DOC_LABELS[key] : `Document ${index + 1}`;
}

// Les pièces sont dans un espace privé : on crée des liens temporaires (10 minutes).
function useSignedDocuments(paths) {
  const [urls, setUrls] = useState({});
  const key = (paths || []).join('|');
  useEffect(() => {
    let active = true;
    if (!supabase || !paths?.length) return undefined;
    supabase.storage.from('seller-kyc-documents').createSignedUrls(paths, 600).then(({ data }) => {
      if (!active) return;
      setUrls(Object.fromEntries((data || []).filter(item => item.signedUrl).map(item => [item.path, item.signedUrl])));
    });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return urls;
}

export default function AdminKyc({ onChange }) {
  const [status, setStatus] = useState('review');
  const { data, loading, error, reload } = useRpc('admin_list_certifications', { p_status: status }, [status]);
  const [viewer, setViewer] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const rows = data || [];
  const selected = rows.find(row => row.id === selectedId);
  const columns = [
    { label: 'Boutique', render: request => <div className="admin-who"><Avatar src={request.shop_logo} name={request.shop_name} /><div><strong>{request.shop_name}<SellerBadge /></strong><small>{request.shop_location || 'Boutique'}</small></div></div> },
    { label: 'Titulaire', render: request => <><strong className="admin-plain">{request.owner_name || '—'}</strong><small className="admin-sub">{request.owner_email}</small></> },
    { label: 'Pièce', render: request => <>{ID_LABELS[request.id_type] || (request.business_id ? 'RCCM' : '—')}<small className="admin-sub">{request.id_number || request.business_id || ''}</small></> },
    { label: 'Pièces', render: request => `${(request.document_paths || []).length} fichier${(request.document_paths || []).length > 1 ? 's' : ''}` },
    { label: 'Envoyé', render: request => <>{formatDateTime(request.created_at)}<small className="admin-sub">{timeAgo(request.created_at)}</small></> },
    { label: 'Statut', render: request => { const [label, className] = STATUS[request.status] || [request.status, '']; return <><span className={`status-pill ${className}`}>{label}</span>{request.status !== 'review' && <small className="admin-sub">{request.emailed_at ? 'E-mail envoyé' : 'E-mail en attente'}</small>}</>; } }
  ];
  return <>
    <SectionHeader title="Vérifications KYC" description="Les vendeurs envoient leur pièce d’identité et un selfie pour obtenir le badge « Certifiée ». Après votre décision, le vendeur reçoit une notification dans l’application et un e-mail.">
      <button className="button button-outline button-sm" type="button" onClick={reload}>Actualiser</button>
    </SectionHeader>
    <FilterChips value={status} onChange={setStatus} options={[{ id: 'review', label: 'À vérifier' }, { id: 'approved', label: 'Acceptées' }, { id: 'rejected', label: 'Refusées' }, { id: '', label: 'Toutes' }]} />
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} emptyText={status === 'review' ? 'Aucun KYC en attente. Tout est à jour.' : 'Aucune demande.'} onRetry={reload} />
    {rows.length > 0 && <DataTable columns={columns} rows={rows} onOpen={request => setSelectedId(request.id)} detailsLabel="Examiner" />}
    {selected && <KycModal request={selected} onClose={() => setSelectedId(null)} onDone={() => { void reload(); onChange?.(); }} onView={setViewer} />}
    {viewer && <div className="admin-viewer" role="dialog" aria-modal="true" aria-label={viewer.label} onClick={() => setViewer(null)}>
      <button className="icon-button" type="button" aria-label="Fermer" onClick={() => setViewer(null)}><FontAwesomeIcon icon={faXmark} /></button>
      <img src={viewer.url} alt={viewer.label} onClick={event => event.stopPropagation()} />
      <p>{viewer.label}</p>
    </div>}
  </>;
}

const REVIEW_CHECKS = [
  ['identity', 'Le nom sur la pièce correspond au titulaire du compte et au compte Mobile Money.'],
  ['selfie', 'Le visage du selfie est celui de la pièce ; la pièce est lisible et originale (pas de capture ni de photocopie).'],
  ['activity', 'La photo de l’activité montre un vrai commerce, cohérent avec les produits publiés.'],
  ['momo', 'Le numéro Mobile Money est au nom du vendeur.'],
  ['call', 'J’ai appelé le vendeur (et la personne de référence si elle est indiquée) pour confirmer l’activité.']
];

function useCertificationChecks(shopId) {
  const [checks, setChecks] = useState(null);
  useEffect(() => {
    let active = true;
    rpc('admin_certification_checks', { p_shop: shopId }).then(data => { if (active) setChecks(data || []); }).catch(() => { if (active) setChecks([]); });
    return () => { active = false; };
  }, [shopId]);
  return checks;
}

function KycModal({ request, onClose, onDone, onView }) {
  const { adminAccess, navigate, openStore, setNotice } = useApp();
  const isSuper = Boolean(adminAccess?.isSuper);
  const eligibility = useCertificationChecks(request.shop_id);
  const [ticked, setTicked] = useState(() => new Set());
  const allTicked = REVIEW_CHECKS.every(([id]) => ticked.has(id));
  const eligible = eligibility ? eligibility.filter(item => item.id !== 'cooldown').every(item => item.ok) : false;
  const urls = useSignedDocuments(request.document_paths);
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  const [label, className] = STATUS[request.status] || [request.status, ''];

  async function decide(approve) {
    const note = await confirm(approve
      ? { title: `Accepter le KYC de ${request.owner_name} ?`, message: `La boutique « ${request.shop_name} » recevra le badge « Certifiée ». Le vendeur est prévenu par notification et par e-mail.`, reason: true, reasonLabel: 'Message au vendeur (facultatif)', reasonPlaceholder: 'Ex. : Bienvenue parmi les boutiques certifiées !', confirmLabel: 'Accepter le KYC' }
      : { title: `Refuser le KYC de ${request.owner_name} ?`, message: 'Le vendeur reçoit votre explication par notification et par e-mail, et pourra envoyer une nouvelle demande.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif du refus (envoyé au vendeur)', reasonPlaceholder: 'Ex. : La photo du recto est floue, le nom ne correspond pas au compte…', confirmLabel: 'Refuser', danger: true });
    if (note === null) return;
    setBusy(true);
    try {
      await rpc('admin_review_certification', { p_request: request.id, p_approve: approve, p_note: note, p_checks: approve ? [...ticked] : [] });
      setNotice(approve ? 'KYC accepté : le vendeur a été prévenu.' : 'KYC refusé : le vendeur a été prévenu.');
      onDone();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  async function revoke() {
    const reason = await confirm({ title: `Retirer le badge de « ${request.shop_name} » ?`, message: 'Le badge disparaît immédiatement de la vitrine et des produits. Le vendeur est prévenu.', reason: true, reasonRequired: true, reasonMin: 5, reasonLabel: 'Motif (envoyé au vendeur)', confirmLabel: 'Retirer le badge', danger: true });
    if (reason === null) return;
    setBusy(true);
    try {
      await rpc('admin_revoke_certification', { p_shop: request.shop_id, p_reason: reason });
      setNotice('Badge retiré.');
      onDone();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  async function resend() {
    setBusy(true);
    try {
      await rpc('admin_resend_certification_email', { p_request: request.id });
      setNotice('E-mail renvoyé au vendeur.');
      window.setTimeout(onDone, 2500);
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  const footer = <>
    <button className="button button-ghost" type="button" onClick={() => openStore(request.shop_id)}><FontAwesomeIcon icon={faUpRightFromSquare} /> Vitrine</button>
    <button className="button button-ghost" type="button" onClick={() => navigate(`#/admin/utilisateurs/${request.owner_id}`)}>Fiche du vendeur</button>
    {request.status === 'review' ? <>
      <button className="button button-outline danger-text" type="button" disabled={busy} onClick={() => decide(false)}><FontAwesomeIcon icon={faXmark} /> Refuser</button>
      <button className="button button-primary" type="button" disabled={busy || !isSuper || !allTicked || !eligible} title={!isSuper ? 'Réservé au super administrateur' : !eligible ? 'La boutique ne remplit pas les conditions' : !allTicked ? 'Cochez tous les points de contrôle' : undefined} onClick={() => decide(true)}><FontAwesomeIcon icon={faCircleCheck} /> Attribuer le badge</button>
    </> : <>{request.status === 'approved' && isSuper && <button className="button button-outline danger-text" type="button" disabled={busy} onClick={revoke}>Retirer le badge</button>}<button className="button button-outline" type="button" disabled={busy} onClick={resend}><FontAwesomeIcon icon={faEnvelope} /> Renvoyer l’e-mail</button></>}
  </>;

  return <>
    <Modal wide onClose={onClose} title={request.shop_name} subtitle={[request.shop_location, request.shop_phone].filter(Boolean).join(' · ') || 'Boutique'} footer={footer}
      media={<span className="admin-profile-photo"><Avatar src={request.shop_logo} name={request.shop_name} size={52} /><SellerAvatarMark /></span>}>
      <div className="admin-tags"><span className={`status-pill ${className}`}>{label}</span></div>
      <dl className="admin-kyc-facts">
        <dt>Titulaire du compte</dt><dd>{request.owner_name || '—'}</dd>
        <dt>E-mail</dt><dd>{request.owner_email}</dd>
        <dt>Téléphone</dt><dd>{request.owner_phone || '—'}</dd>
        <dt>Pièce d’identité</dt><dd>{ID_LABELS[request.id_type] || 'Non précisée (ancienne demande)'}{request.id_number ? ` · n° ${request.id_number}` : ''}</dd>
        <dt>RCCM / Id. Nat.</dt><dd>{request.business_id || 'Aucun (facultatif)'}</dd>
        {request.details?.quartier && <><dt>Adresse de l’activité</dt><dd>{[request.details.avenue, request.details.quartier, request.details.commune].filter(Boolean).join(', ')}{request.details.landmark ? ` · ${request.details.landmark}` : ''}</dd></>}
        {request.details?.momoNumber && <><dt>Mobile Money</dt><dd>{OPERATOR_LABELS[request.details.momoOperator] || request.details.momoOperator} · {request.details.momoNumber}{request.details.momoName ? ` · au nom de ${request.details.momoName}` : ''}</dd></>}
        {request.details?.referenceName && <><dt>Personne de référence</dt><dd>{request.details.referenceName}{request.details.referencePhone ? <> · <a href={`tel:${request.details.referencePhone}`}>{request.details.referencePhone}</a></> : ''}{request.details.referenceRelation ? ` (${request.details.referenceRelation})` : ''}</dd></>}
        <dt>Envoyé</dt><dd>{formatDateTime(request.created_at)} ({timeAgo(request.created_at)})</dd>
        {request.previous_requests > 0 && <><dt>Demandes précédentes</dt><dd>{request.previous_requests}</dd></>}
      </dl>
      <h4>Pièces justificatives</h4>
      <div className="admin-kyc-docs">
        {(request.document_paths || []).length ? request.document_paths.map((path, index) => {
          const url = urls[path];
          const isPdf = /\.pdf$/i.test(path);
          const labelText = docLabel(path, index);
          return <figure key={path}>
            {!url ? <div className="admin-kyc-doc is-loading" /> : isPdf
              ? <a className="admin-kyc-doc is-pdf" href={url} target="_blank" rel="noopener noreferrer"><FontAwesomeIcon icon={faFilePdf} /> Ouvrir le PDF</a>
              : <button className="admin-kyc-doc" type="button" onClick={() => onView({ url, label: `${request.shop_name} · ${labelText}` })}><img src={url} alt={labelText} /><span><FontAwesomeIcon icon={faEye} /></span></button>}
            <figcaption>{labelText}</figcaption>
          </figure>;
        }) : <p className="admin-hint">Aucun document joint.</p>}
      </div>
      <h4>Conditions du badge</h4>
      {!eligibility ? <p className="admin-hint">Vérification des conditions…</p> : <ul className="admin-eligibility">{eligibility.map(item => <li key={item.id} className={item.ok ? 'is-ok' : 'is-ko'}>
        <FontAwesomeIcon icon={item.ok ? faCircleCheck : faXmark} /><span>{item.label}</span><small>{item.value}</small>
      </li>)}</ul>}
      {request.status === 'review' && <div className="admin-kyc-checklist">
        <h4>Contrôle obligatoire avant d’attribuer le badge</h4>
        {REVIEW_CHECKS.map(([id, text]) => <label key={id} className="admin-check"><input type="checkbox" checked={ticked.has(id)} onChange={event => setTicked(current => { const next = new Set(current); if (event.target.checked) next.add(id); else next.delete(id); return next; })} />{text}</label>)}
        {request.details?.referencePhone && <p className="admin-hint">Personne de référence : {request.details.referenceName} · <a href={`tel:${request.details.referencePhone}`}>{request.details.referencePhone}</a></p>}
        {!isSuper && <p className="admin-hint">Seul le super administrateur peut attribuer le badge. Vous pouvez refuser la demande avec un motif, ou laisser le dossier en attente.</p>}
      </div>}
      {request.status !== 'review' && <div className="admin-kyc-decision">
        <p><strong>{request.status === 'approved' ? 'Acceptée' : 'Refusée'}</strong> {request.reviewer_name ? `par ${request.reviewer_name} ` : ''}le {formatDateTime(request.reviewed_at)}</p>
        {request.review_note && <p className="admin-quote">« {request.review_note} »</p>}
        <p className="admin-kyc-mail"><FontAwesomeIcon icon={faEnvelope} /> {request.emailed_at ? `E-mail envoyé le ${formatDateTime(request.emailed_at)}` : 'E-mail pas encore envoyé (vérifiez la configuration e-mail)'}</p>
      </div>}
    </Modal>
    {dialog}
  </>;
}
