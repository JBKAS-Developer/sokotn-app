// Litiges et retours : le client signale un problème avec photos, la boutique
// répond sous 48 h, et SokoTN tranche si les deux ne s'entendent pas.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faBan, faBoxOpen, faCamera, faCheck, faCircleQuestion, faClock, faGavel, faHandshake,
  faImage, faPaperPlane, faPlus, faScaleBalanced, faTriangleExclamation, faTruck, faXmark
} from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';
import { friendlyDate, fullDate } from '../../lib/dates.js';
import { money } from '../../app/shared.jsx';
import { useApp } from '../../app/AppContext.js';

export const DISPUTE_CATEGORIES = {
  not_received: { label: 'Commande non reçue', icon: faTruck, hint: 'Le livreur n’est jamais arrivé.' },
  damaged: { label: 'Produit abîmé', icon: faTriangleExclamation, hint: 'Cassé, déchiré, taché…' },
  wrong_item: { label: 'Mauvais produit', icon: faBoxOpen, hint: 'Autre modèle, taille ou couleur.' },
  not_as_described: { label: 'Différent de l’annonce', icon: faImage, hint: 'Ne correspond pas aux photos.' },
  missing_item: { label: 'Article manquant', icon: faCircleQuestion, hint: 'Il manque une pièce ou un article.' },
  fake: { label: 'Contrefaçon', icon: faBan, hint: 'Le produit n’est pas authentique.' },
  other: { label: 'Autre problème', icon: faCircleQuestion, hint: 'Expliquez-nous.' }
};
export const DISPUTE_OUTCOMES = {
  refund: 'Être remboursé',
  exchange: 'Échanger le produit',
  repair: 'Faire réparer',
  partial_refund: 'Remboursement partiel'
};
export const DISPUTE_STATUS = {
  requested: { label: 'En attente de la boutique', tone: 'status-pending' },
  approved: { label: 'Accepté par la boutique', tone: 'status-confirmed' },
  rejected: { label: 'Refusé par la boutique', tone: 'status-cancelled' },
  escalated: { label: 'Arbitrage SokoTN', tone: 'status-shipped' },
  resolved: { label: 'Résolu', tone: 'status-delivered' },
  cancelled: { label: 'Retiré', tone: '' }
};
export const DISPUTE_RESOLUTIONS = {
  refund: 'Remboursement complet', partial_refund: 'Remboursement partiel', exchange: 'Produit échangé',
  repair: 'Produit réparé', no_action: 'Aucune compensation', withdrawn: 'Demande retirée'
};
const OPEN = ['requested', 'approved', 'rejected', 'escalated'];
const HOUR = 3600 * 1000;

const shortId = id => `#${String(id || '').slice(-8).toUpperCase()}`;

async function uploadDisputePhotos(dataUrls, userId) {
  const urls = [];
  for (const dataUrl of dataUrls) {
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from('dispute-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    urls.push(supabase.storage.from('dispute-photos').getPublicUrl(path).data.publicUrl);
  }
  return urls;
}

function PhotoPicker({ photos, onChange, max = 4, onError }) {
  const { readStoryPhoto } = useApp();
  async function add(event) {
    const files = [...(event.target.files || [])];
    event.target.value = '';
    try {
      const next = [...photos];
      for (const file of files) {
        if (next.length >= max) throw new Error(`${max} photos maximum.`);
        const dataUrl = await readStoryPhoto(file);
        if (dataUrl) next.push(dataUrl);
      }
      onChange(next);
    } catch (error) { onError?.(error.message); }
  }
  return <div className="review-photo-picker">
    {photos.map((photo, index) => <div className="review-photo-preview" key={photo.slice(-24) + index}>
      <img src={photo} alt={`Photo ${index + 1}`} />
      <button type="button" aria-label="Retirer la photo" onClick={() => onChange(photos.filter((_, i) => i !== index))}><FontAwesomeIcon icon={faXmark} /></button>
    </div>)}
    {photos.length < max && <label className="review-photo-add"><FontAwesomeIcon icon={faCamera} /><span>Photo</span><input type="file" accept="image/*" multiple onChange={add} /></label>}
  </div>;
}

function Photos({ urls }) {
  if (!urls?.length) return null;
  return <div className="review-photos">{urls.map(url => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt="Photo jointe" loading="lazy" /></a>)}</div>;
}

function StatusPill({ status }) {
  const meta = DISPUTE_STATUS[status] || { label: status, tone: '' };
  return <span className={`status-pill ${meta.tone}`}>{meta.label}</span>;
}

/* ------------------------- Ouvrir un litige ------------------------- */
function eligibleOrders(orders, requests) {
  const limit = Date.now() - 7 * 24 * HOUR;
  return orders.filter(order => {
    if (order.status === 'shipped') return true;
    if (order.status !== 'delivered') return false;
    const delivered = new Date(order.delivered_at || order.updated_at || order.created_at).getTime();
    return delivered >= limit;
  }).map(order => {
    const shops = new Map();
    for (const item of order.order_items || []) {
      const shopId = item.products?.shop_id;
      if (!shopId) continue;
      shops.set(shopId, [...(shops.get(shopId) || []), item.product_name]);
    }
    const free = [...shops.entries()].filter(([shopId]) => !requests.some(r => r.order_id === order.id && r.shop_id === shopId));
    return { order, shops: free };
  }).filter(entry => entry.shops.length);
}

function DisputeForm({ orders, requests, onDone, onCancel, onNotice }) {
  const { profile, databaseShops } = useApp();
  const options = useMemo(() => eligibleOrders(orders, requests), [orders, requests]);
  const preset = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('sokotn.disputeOrder') : '';
  const [orderId, setOrderId] = useState(() => (options.some(entry => entry.order.id === preset) ? preset : options[0]?.order.id || ''));
  const entry = options.find(item => item.order.id === orderId);
  const [shopId, setShopId] = useState('');
  const [category, setCategory] = useState('');
  const [outcome, setOutcome] = useState('refund');
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { sessionStorage.removeItem('sokotn.disputeOrder'); }, []);
  useEffect(() => { setShopId(entry?.shops.length === 1 ? entry.shops[0][0] : ''); }, [entry]);
  const shipped = entry?.order.status === 'shipped';
  useEffect(() => { if (shipped) setCategory('not_received'); }, [shipped]);

  if (!options.length) return <div className="card dispute-form">
    <p className="muted-text">Vous pouvez signaler un problème sur une commande en route ou livrée depuis moins de 7 jours. Aucune commande ne correspond pour le moment.</p>
    <button className="button button-outline" type="button" onClick={onCancel}>Retour</button>
  </div>;

  async function submit(event) {
    event.preventDefault();
    if (!category) { onNotice('Choisissez le type de problème.'); return; }
    if (entry.shops.length > 1 && !shopId) { onNotice('Choisissez la boutique concernée.'); return; }
    if (category !== 'not_received' && category !== 'other' && !photos.length) { onNotice('Ajoutez au moins une photo du problème : c’est votre meilleure preuve.'); return; }
    setBusy(true);
    try {
      const urls = await uploadDisputePhotos(photos, profile.id);
      const { error } = await supabase.rpc('open_order_dispute', {
        p_order_id: orderId, p_shop_id: shopId || null, p_category: category, p_outcome: outcome, p_reason: reason, p_photos: urls
      });
      if (error) throw error;
      onNotice('Problème signalé. La boutique a 48 heures pour vous répondre.');
      onDone();
    } catch (error) {
      onNotice(error.message || 'Impossible d’envoyer votre demande.');
    } finally { setBusy(false); }
  }

  return <form className="card dispute-form" onSubmit={submit}>
    <div className="card-head"><h2>Signaler un problème</h2><button className="text-link" type="button" onClick={onCancel}>Annuler</button></div>
    <label>Commande
      <select value={orderId} onChange={event => setOrderId(event.target.value)}>
        {options.map(({ order }) => <option key={order.id} value={order.id}>{shortId(order.id)} · {new Date(order.created_at).toLocaleDateString('fr-FR')} · {money(order.total_fc)} · {order.status === 'shipped' ? 'en route' : 'livrée'}</option>)}
      </select>
    </label>
    {entry?.shops.length > 1 && <fieldset className="dispute-choice-list"><legend>Boutique concernée</legend>
      {entry.shops.map(([id, names]) => <label key={id} className={shopId === id ? 'is-active' : ''}><input type="radio" name="dispute-shop" checked={shopId === id} onChange={() => setShopId(id)} /><span><strong>{databaseShops?.find(shop => shop.id === id)?.name || 'Boutique'}</strong><small>{names.join(', ')}</small></span></label>)}
    </fieldset>}
    <fieldset className="dispute-categories"><legend>Quel est le problème ?</legend>
      {Object.entries(DISPUTE_CATEGORIES).filter(([id]) => (shipped ? id === 'not_received' : true)).map(([id, item]) => <label key={id} className={category === id ? 'is-active' : ''}>
        <input type="radio" name="dispute-category" checked={category === id} onChange={() => setCategory(id)} />
        <FontAwesomeIcon icon={item.icon} /><strong>{item.label}</strong><small>{item.hint}</small>
      </label>)}
    </fieldset>
    <label>Ce que vous souhaitez
      <select value={outcome} onChange={event => setOutcome(event.target.value)}>
        {Object.entries(DISPUTE_OUTCOMES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    <label>Expliquez ce qui s’est passé
      <textarea required minLength={10} maxLength={2000} rows={4} value={reason} onChange={event => setReason(event.target.value)} placeholder="Ex. : la chemise reçue est en taille M alors que j’ai commandé du L." />
      <small className="field-hint">{reason.trim().length < 10 ? `${10 - reason.trim().length} caractères minimum encore` : `${reason.length} / 2 000`}</small>
    </label>
    <div className="dispute-photos-field"><span>Photos (4 maximum){category && category !== 'not_received' && category !== 'other' ? ' · obligatoire' : ''}</span>
      <PhotoPicker photos={photos} onChange={setPhotos} onError={onNotice} />
    </div>
    <p className="tool-note">La boutique est prévenue et a 48 heures pour répondre. Si vous n’êtes pas d’accord avec sa réponse, vous pourrez demander l’arbitrage de SokoTN.</p>
    <button className="button button-primary" type="submit" disabled={busy || reason.trim().length < 10}>{busy ? 'Envoi…' : 'Envoyer à la boutique'}</button>
  </form>;
}

/* ------------------------- Détail d'un litige ------------------------- */
function Thread({ disputeId, closed, onNotice, refreshKey }) {
  const { profile } = useApp();
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('loading');
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_dispute_thread', { p_return_id: disputeId });
    if (error) { setStatus('error'); return; }
    setMessages(data || []);
    setStatus('ready');
  }, [disputeId]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  async function send(event) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      const urls = await uploadDisputePhotos(photos, profile.id);
      const { error } = await supabase.rpc('post_dispute_message', { p_return_id: disputeId, p_body: body, p_photos: urls });
      if (error) throw error;
      setBody(''); setPhotos([]);
      void load();
    } catch (error) { onNotice(error.message || 'Message non envoyé.'); }
    finally { setBusy(false); }
  }

  return <section className="dispute-thread">
    <h3>Discussion</h3>
    {status === 'loading' && <p className="muted-text">Chargement…</p>}
    {status === 'error' && <p className="inline-alert">La discussion n’est pas disponible.</p>}
    {status === 'ready' && !messages.length && <p className="muted-text">Aucun message. Ajoutez des précisions ou des photos si besoin.</p>}
    <ol>{messages.map(message => <li key={message.id} className={`is-${message.author_role}${message.is_mine ? ' is-mine' : ''}`}>
      <header><strong>{message.is_mine ? 'Vous' : message.author_role === 'seller' ? 'La boutique' : message.author_role === 'buyer' ? (message.author_name || 'Le client') : 'SokoTN'}</strong><time dateTime={message.created_at} title={fullDate(message.created_at)}>{friendlyDate(message.created_at)}</time></header>
      <p>{message.body}</p>
      <Photos urls={message.photo_urls} />
    </li>)}</ol>
    {!closed && <form className="dispute-compose" onSubmit={send}>
      <textarea rows={2} maxLength={2000} value={body} onChange={event => setBody(event.target.value)} placeholder="Écrire un message…" aria-label="Message" />
      <PhotoPicker photos={photos} onChange={setPhotos} onError={onNotice} />
      <button className="button button-primary" type="submit" disabled={busy || !body.trim()}><FontAwesomeIcon icon={faPaperPlane} /> {busy ? 'Envoi…' : 'Envoyer'}</button>
    </form>}
  </section>;
}

function Deadline({ item }) {
  if (item.status !== 'requested') return null;
  const remaining = new Date(item.created_at).getTime() + 48 * HOUR - Date.now();
  if (remaining <= 0) return <span className="dispute-deadline is-late"><FontAwesomeIcon icon={faClock} /> Délai de réponse dépassé</span>;
  const hours = Math.ceil(remaining / HOUR);
  return <span className="dispute-deadline"><FontAwesomeIcon icon={faClock} /> {hours > 1 ? `${hours} h` : 'moins d’1 h'} pour répondre</span>;
}

function DisputeSteps({ status }) {
  const steps = [['requested', 'Signalé'], ['answer', 'Réponse boutique'], ['escalated', 'Arbitrage'], ['resolved', 'Clôturé']];
  const reached = {
    requested: 1, approved: 2, rejected: 2, escalated: 3, resolved: 4, cancelled: 4
  }[status] || 1;
  return <ol className="dispute-steps">{steps.map(([id, label], index) => <li key={id} className={index < reached ? 'is-done' : ''}>{label}</li>)}</ol>;
}

function DisputeDetail({ item, mode, order, onBack, onChanged, onNotice }) {
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState('');
  const [text, setText] = useState('');
  const [resolution, setResolution] = useState(item.desired_outcome === 'partial_refund' ? 'partial_refund' : item.desired_outcome || 'refund');
  const [refreshKey, setRefreshKey] = useState(0);
  const category = DISPUTE_CATEGORIES[item.category] || DISPUTE_CATEGORIES.other;
  const closed = ['resolved', 'cancelled'].includes(item.status);
  const age = Date.now() - new Date(item.created_at).getTime();
  const sinceAnswer = Date.now() - new Date(item.seller_responded_at || item.updated_at).getTime();
  const canEscalate = mode === 'buyer' && (item.status === 'rejected'
    || (item.status === 'requested' && age > 48 * HOUR)
    || (item.status === 'approved' && sinceAnswer > 5 * 24 * HOUR)
    || (item.status === 'resolved' && item.resolved_by === 'seller' && Date.now() - new Date(item.resolved_at).getTime() < 7 * 24 * HOUR));

  async function run(call, success) {
    setBusy(true);
    try {
      const { error } = await call();
      if (error) throw error;
      onNotice(success);
      setPanel(''); setText('');
      setRefreshKey(key => key + 1);
      await onChanged();
    } catch (error) { onNotice(error.message || 'Action impossible.'); }
    finally { setBusy(false); }
  }
  const respond = (status, extra = {}) => run(() => supabase.rpc('respond_to_order_return', { p_return_id: item.id, p_status: status, p_response: text, p_resolution: extra.resolution || '' }),
    status === 'approved' ? 'Demande acceptée. Organisez la solution avec le client.' : status === 'rejected' ? 'Réponse envoyée au client.' : 'Litige marqué comme réglé.');
  const buyerAction = (action, success) => run(() => supabase.rpc('buyer_update_dispute', { p_return_id: item.id, p_action: action, p_note: text }), success);

  return <article className="card dispute-detail">
    <button className="text-link" type="button" onClick={onBack}><FontAwesomeIcon icon={faArrowLeft} /> Tous les litiges</button>
    <header className="dispute-detail-head">
      <span className="dispute-icon"><FontAwesomeIcon icon={category.icon} /></span>
      <div><h2>{category.label}</h2><p className="muted-text">Commande {shortId(item.order_id)} · ouvert {friendlyDate(item.created_at).toLowerCase()}{order ? ` · ${order.recipient_name}` : ''}</p></div>
      <StatusPill status={item.status} />
    </header>
    <DisputeSteps status={item.status} />
    {mode === 'seller' && <Deadline item={item} />}

    <dl className="dispute-facts">
      <div><dt>Souhait du client</dt><dd>{DISPUTE_OUTCOMES[item.desired_outcome] || '—'}</dd></div>
      {item.resolution && <div><dt>Issue</dt><dd>{DISPUTE_RESOLUTIONS[item.resolution]}{Number(item.refund_amount_fc) > 0 ? ` · ${money(item.refund_amount_fc)}` : ''}</dd></div>}
      {order && <div><dt>Montant de la commande</dt><dd>{money(order.total_fc)}</dd></div>}
    </dl>
    <blockquote className="dispute-reason">{item.reason}</blockquote>
    <Photos urls={item.photo_urls} />

    {item.status === 'escalated' && <p className="inline-info"><FontAwesomeIcon icon={faGavel} /> SokoTN examine ce litige. {mode === 'seller' ? 'Ajoutez vos explications et vos preuves dans la discussion.' : 'Vous recevrez la décision par notification.'}</p>}
    {mode === 'seller' && item.status === 'approved' && <p className="inline-info"><FontAwesomeIcon icon={faHandshake} /> Contactez le client, organisez la solution, puis indiquez-la ci-dessous pour clôturer.</p>}
    {mode === 'buyer' && item.status === 'approved' && <p className="inline-info"><FontAwesomeIcon icon={faHandshake} /> La boutique accepte votre demande. Une fois le problème réglé, confirmez-le ici.</p>}
    {mode === 'buyer' && item.status === 'requested' && !canEscalate && <p className="muted-text">La boutique a jusqu’au {new Date(new Date(item.created_at).getTime() + 48 * HOUR).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} pour répondre. Sans réponse, vous pourrez demander l’arbitrage de SokoTN.</p>}

    {!closed || canEscalate ? <div className="dispute-actions">
      {mode === 'seller' && item.status === 'requested' && <>
        <button className="button button-primary" type="button" disabled={busy} onClick={() => setPanel(panel === 'approve' ? '' : 'approve')}><FontAwesomeIcon icon={faCheck} /> Accepter</button>
        <button className="button button-outline danger-text" type="button" disabled={busy} onClick={() => setPanel(panel === 'reject' ? '' : 'reject')}>Refuser</button>
      </>}
      {mode === 'seller' && item.status === 'approved' && <button className="button button-primary" type="button" disabled={busy} onClick={() => setPanel(panel === 'resolve' ? '' : 'resolve')}><FontAwesomeIcon icon={faCheck} /> Marquer comme réglé</button>}
      {mode === 'buyer' && item.status === 'approved' && <button className="button button-primary" type="button" disabled={busy} onClick={() => { if (window.confirm('Confirmez-vous que le problème est réglé ? Le litige sera clôturé.')) void buyerAction('confirm', 'Merci ! Le litige est clôturé.'); }}><FontAwesomeIcon icon={faCheck} /> Le problème est réglé</button>}
      {canEscalate && <button className="button button-outline" type="button" disabled={busy} onClick={() => setPanel(panel === 'escalate' ? '' : 'escalate')}><FontAwesomeIcon icon={faScaleBalanced} /> Demander l’arbitrage de SokoTN</button>}
      {mode === 'buyer' && !closed && <button className="text-link danger-text" type="button" disabled={busy} onClick={() => { if (window.confirm('Retirer votre demande ? Vous ne pourrez plus la rouvrir.')) void buyerAction('cancel', 'Demande retirée.'); }}>Retirer ma demande</button>}
    </div> : null}

    {panel && <div className="order-panel">
      {panel === 'resolve' && <label>Solution apportée<select value={resolution} onChange={event => setResolution(event.target.value)}>
        {['refund', 'partial_refund', 'exchange', 'repair'].map(id => <option key={id} value={id}>{DISPUTE_RESOLUTIONS[id]}</option>)}
      </select></label>}
      <label>{panel === 'reject' ? 'Expliquez votre refus au client (obligatoire)' : panel === 'escalate' ? 'Pourquoi n’êtes-vous pas d’accord ? (obligatoire)' : 'Message au client (facultatif)'}
        <textarea rows={3} maxLength={2000} value={text} onChange={event => setText(event.target.value)} />
      </label>
      {panel === 'resolve' && resolution === 'refund' && <p className="tool-note">Un remboursement complet sera déduit de votre solde.</p>}
      <div className="button-row">
        <button className="button button-primary" type="button" disabled={busy || ((panel === 'reject' || panel === 'escalate') && text.trim().length < 10)}
          onClick={() => panel === 'approve' ? respond('approved') : panel === 'reject' ? respond('rejected') : panel === 'resolve' ? respond('resolved', { resolution }) : buyerAction('escalate', 'SokoTN a été saisi. Vous serez notifié de la décision.')}>
          {busy ? 'Envoi…' : 'Confirmer'}
        </button>
        <button className="button button-ghost" type="button" onClick={() => setPanel('')}>Annuler</button>
      </div>
    </div>}

    <Thread disputeId={item.id} closed={closed} onNotice={onNotice} refreshKey={refreshKey} />
  </article>;
}

/* ------------------------- Liste ------------------------- */
export default function DisputeCenter({ mode, orders, requests, onChange, onNotice }) {
  const { profile } = useApp();
  const [view, setView] = useState(() => (mode === 'buyer' && typeof sessionStorage !== 'undefined' && sessionStorage.getItem('sokotn.disputeOrder') ? 'new' : 'list'));
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState('open');

  const reload = useCallback(async () => {
    if (!supabase || !profile) return;
    const query = supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').order('created_at', { ascending: false });
    const { data, error } = await (mode === 'seller' ? query.eq('shop_id', profile.shopId) : query.eq('buyer_id', profile.id));
    if (!error) onChange(data || []);
  }, [mode, profile, onChange]);

  useEffect(() => { void reload(); }, [reload]);

  const selected = requests.find(item => item.id === selectedId);
  const orderOf = id => orders.find(order => order.id === id);
  const list = requests.filter(item => (filter === 'open' ? OPEN.includes(item.status) : !OPEN.includes(item.status)));
  const openCount = requests.filter(item => OPEN.includes(item.status)).length;

  const head = <div className="seller-content-head"><div><p className="eyebrow">Après-vente</p><h1>{mode === 'seller' ? 'Litiges et retours' : 'Mes litiges et retours'}</h1>
    <p className="muted-text">{mode === 'seller' ? 'Répondez sous 48 heures. Un litige bien géré protège votre note et votre argent.' : 'Un problème avec une commande ? Signalez-le dans les 7 jours qui suivent la livraison.'}</p></div>
    {mode === 'buyer' && view === 'list' && <button className="button button-primary" type="button" onClick={() => setView('new')}><FontAwesomeIcon icon={faPlus} /> Signaler un problème</button>}
  </div>;

  if (view === 'new') return <>{head}<DisputeForm orders={orders} requests={requests} onNotice={onNotice} onCancel={() => setView('list')} onDone={async () => { await reload(); setView('list'); }} /></>;
  if (selected) return <>{head}<DisputeDetail item={selected} mode={mode} order={orderOf(selected.order_id)} onBack={() => setSelectedId('')} onChanged={reload} onNotice={onNotice} /></>;

  return <>
    {head}
    <ol className="dispute-how">
      <li><b>1</b><span><strong>Le client signale</strong> le problème avec des photos.</span></li>
      <li><b>2</b><span><strong>La boutique répond</strong> sous 48 heures : elle accepte ou explique son refus.</span></li>
      <li><b>3</b><span><strong>SokoTN tranche</strong> si les deux ne s’entendent pas.</span></li>
    </ol>
    <div className="segmented" role="tablist">
      <button type="button" role="tab" aria-selected={filter === 'open'} className={filter === 'open' ? 'is-active' : ''} onClick={() => setFilter('open')}>En cours{openCount ? ` (${openCount})` : ''}</button>
      <button type="button" role="tab" aria-selected={filter === 'closed'} className={filter === 'closed' ? 'is-active' : ''} onClick={() => setFilter('closed')}>Clôturés</button>
    </div>
    {list.length ? <ul className="dispute-list">{list.map(item => {
      const category = DISPUTE_CATEGORIES[item.category] || DISPUTE_CATEGORIES.other;
      const order = orderOf(item.order_id);
      return <li key={item.id}><button type="button" onClick={() => setSelectedId(item.id)}>
        <span className="dispute-icon"><FontAwesomeIcon icon={category.icon} /></span>
        <span className="dispute-list-main"><strong>{category.label} · {shortId(item.order_id)}</strong><small>{item.reason}</small>
          <small className="dispute-list-meta">{friendlyDate(item.updated_at || item.created_at)}{order ? ` · ${money(order.total_fc)}` : ''}{item.photo_urls?.length ? ` · ${item.photo_urls.length} photo${item.photo_urls.length > 1 ? 's' : ''}` : ''}</small></span>
        <span className="dispute-list-side"><StatusPill status={item.status} />{mode === 'seller' && <Deadline item={item} />}</span>
      </button></li>;
    })}</ul> : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faHandshake} /></span>
      <h3>{filter === 'open' ? 'Aucun litige en cours' : 'Aucun litige clôturé'}</h3>
      <p>{mode === 'seller' ? 'Tant mieux ! Les demandes de vos clients apparaîtront ici.' : 'Si une commande pose problème, signalez-le : la boutique et SokoTN vous aideront.'}</p></div>}
  </>;
}
