import { useEffect, useState } from 'react';

export function AddressPicker({ addresses, selectedId, onSelect }) {
  if (!addresses.length) return null;
  return <label className="saved-address-picker">Utiliser une adresse enregistrée<select value={selectedId || ''} onChange={event => onSelect(addresses.find(address => address.id === event.target.value))}><option value="">Saisir une autre adresse</option>{addresses.map(address => <option value={address.id} key={address.id}>{address.recipient_name} · {address.neighborhood} · {address.street_address}</option>)}</select></label>;
}

export function AddressBook({ supabase, userId, addresses, onChange, onNotice }) {
  const empty = { id: null, recipient_name: '', phone: '', neighborhood: '', street_address: '', landmark: '', is_default: false };
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('save_delivery_address', {
        p_id: draft.id, p_recipient_name: draft.recipient_name, p_phone: draft.phone,
        p_neighborhood: draft.neighborhood, p_street_address: draft.street_address,
        p_landmark: draft.landmark, p_is_default: draft.is_default
      });
      if (error) throw error;
      onChange(current => [...current.filter(item => item.id !== data.id && (!data.is_default || !item.is_default)), data].sort((a, b) => Number(b.is_default) - Number(a.is_default)));
      setDraft(empty);
      onNotice('Adresse enregistrée.');
    } catch (error) { onNotice(error.message || 'Impossible d’enregistrer cette adresse.'); }
    finally { setBusy(false); }
  }
  async function remove(id) {
    try {
      const { error } = await supabase.rpc('delete_delivery_address', { p_id: id });
      if (error) throw error;
      onChange(current => current.filter(item => item.id !== id));
      onNotice('Adresse supprimée.');
    } catch (error) { onNotice(error.message || 'Impossible de supprimer cette adresse.'); }
  }
  return <section className="account-tool-card"><header><div><p className="eyebrow">Livraison</p><h2>Mon carnet d’adresses</h2></div></header>
    {addresses.length ? <div className="saved-address-list">{addresses.map(address => <article key={address.id}><div><strong>{address.recipient_name} · {address.phone}</strong><span>{address.street_address}, {address.neighborhood}</span>{address.landmark && <small>Repère : {address.landmark}</small>}</div>{address.is_default && <b>Par défaut</b>}<button className="text-link" type="button" onClick={() => setDraft({ ...address })}>Modifier</button><button className="text-link danger-text" type="button" onClick={() => remove(address.id)}>Supprimer</button></article>)}</div> : <p className="page-intro">Enregistrez une adresse pour la retrouver au prochain achat.</p>}
    <form className="account-tool-form" onSubmit={save}><h3>{draft.id ? 'Modifier une adresse' : 'Ajouter une adresse'}</h3><div className="profile-form-grid"><label>Nom du destinataire<input required value={draft.recipient_name} onChange={event => setDraft(current => ({ ...current, recipient_name: event.target.value }))} /></label><label>Téléphone<input required type="tel" value={draft.phone} onChange={event => setDraft(current => ({ ...current, phone: event.target.value }))} /></label><label>Quartier<input required value={draft.neighborhood} onChange={event => setDraft(current => ({ ...current, neighborhood: event.target.value }))} /></label><label>Adresse<input required value={draft.street_address} onChange={event => setDraft(current => ({ ...current, street_address: event.target.value }))} /></label><label className="profile-address-field">Repère<input value={draft.landmark} onChange={event => setDraft(current => ({ ...current, landmark: event.target.value }))} /></label></div><label className="tool-checkbox"><input type="checkbox" checked={draft.is_default} onChange={event => setDraft(current => ({ ...current, is_default: event.target.checked }))} /> Définir comme adresse par défaut</label><div className="profile-form-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>{draft.id && <button className="button button-outline" type="button" onClick={() => setDraft(empty)}>Annuler</button>}</div></form>
  </section>;
}

export function SavedMobileWallets({ supabase, userId, wallets, onChange, onNotice }) {
  const [draft, setDraft] = useState({ label: '', operator: 'airtel', phone: '' });
  const [busy, setBusy] = useState(false);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.from('saved_mobile_wallets').insert({ user_id: userId, ...draft }).select('*').single();
      if (error) throw error;
      onChange(current => [data, ...current]);
      setDraft({ label: '', operator: 'airtel', phone: '' });
      onNotice('Coordonnées Mobile Money enregistrées. Les paiements seront activés après l’intégration du prestataire.');
    } catch (error) { onNotice(error.code === '23505' ? 'Ces coordonnées sont déjà enregistrées.' : error.message || 'Impossible d’enregistrer ce moyen de paiement.'); }
    finally { setBusy(false); }
  }
  async function remove(id) {
    const { error } = await supabase.from('saved_mobile_wallets').delete().eq('id', id);
    if (error) onNotice('Impossible de supprimer ces coordonnées.');
    else onChange(current => current.filter(wallet => wallet.id !== id));
  }
  return <section className="account-tool-card"><header><div><p className="eyebrow">Paiement</p><h2>Coordonnées Mobile Money</h2></div></header><p className="tool-note">Seuls l’opérateur et le numéro sont conservés. Aucun code secret ni numéro de carte n’est demandé. Le paiement Mobile Money reste en attente de l’intégration Getapay.</p>
    {wallets.map(wallet => <article className="saved-wallet-row" key={wallet.id}><div><strong>{wallet.label}</strong><span>{wallet.operator.toUpperCase()} · {wallet.phone}</span></div><button className="text-link danger-text" type="button" onClick={() => remove(wallet.id)}>Supprimer</button></article>)}
    <form className="account-tool-form" onSubmit={save}><div className="profile-form-grid"><label>Nom du moyen<input required maxLength="40" value={draft.label} onChange={event => setDraft(current => ({ ...current, label: event.target.value }))} placeholder="Mon numéro Airtel" /></label><label>Opérateur<select value={draft.operator} onChange={event => setDraft(current => ({ ...current, operator: event.target.value }))}><option value="airtel">Airtel Money</option><option value="orange">Orange Money</option><option value="mpesa">M-Pesa</option><option value="africell">Afrimoney</option></select></label><label>Téléphone<input required type="tel" value={draft.phone} onChange={event => setDraft(current => ({ ...current, phone: event.target.value }))} placeholder="+243…" /></label></div><button className="button button-outline" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les coordonnées'}</button></form>
  </section>;
}

export function CouponWallet({ coupons }) {
  const now = Date.now();
  const liveCoupons = coupons.filter(coupon => (!coupon.expires_at || new Date(coupon.expires_at).getTime() > now) && (coupon.max_uses == null || coupon.usage_count < coupon.max_uses));
  return <section className="account-tool-card"><header><div><p className="eyebrow">Offres boutiques</p><h2>Codes de réduction</h2></div></header>{liveCoupons.length ? <div className="coupon-wallet-grid">{liveCoupons.map(coupon => <article key={coupon.id}><span>{coupon.discount_type === 'percent' ? `${coupon.discount_value}%` : `${Number(coupon.discount_value).toLocaleString('fr-FR')} FC`} de réduction</span><strong>{coupon.code}</strong><small>{coupon.shops?.name || 'Boutique locale'}{Number(coupon.minimum_subtotal_fc) ? ` · dès ${Number(coupon.minimum_subtotal_fc).toLocaleString('fr-FR')} FC` : ''}</small>{coupon.expires_at && <small>Valable jusqu’au {new Date(coupon.expires_at).toLocaleDateString('fr-FR')}</small>}</article>)}</div> : <p className="page-intro">Aucun code actif pour le moment. Les offres des boutiques apparaîtront ici.</p>}</section>;
}

export function ReturnCenter({ supabase, profile, orders, requests, onChange, onNotice }) {
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('');
  const [responses, setResponses] = useState({});
  const [busyId, setBusyId] = useState('');
  const eligible = orders.filter(order => order.status === 'delivered' && !requests.some(item => item.order_id === order.id));
  async function requestReturn(event) {
    event.preventDefault();
    setBusyId(orderId);
    try {
      const { error } = await supabase.rpc('request_order_return', { p_order_id: orderId, p_reason: reason });
      if (error) throw error;
      const { data, error: readError } = await supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').eq('buyer_id', profile.id).order('created_at', { ascending: false });
      if (readError) throw readError;
      onChange(data || []);
      setReason(''); setOrderId('');
      onNotice('Votre demande a été transmise aux boutiques concernées.');
    } catch (error) { onNotice(error.message || 'Impossible de transmettre la demande.'); }
    finally { setBusyId(''); }
  }
  async function respond(item, status) {
    setBusyId(item.id);
    try {
      const { error } = await supabase.rpc('respond_to_order_return', { p_return_id: item.id, p_status: status, p_response: responses[item.id] || '' });
      if (error) throw error;
      onChange(current => current.map(row => row.id === item.id ? { ...row, status, seller_response: responses[item.id] || '' } : row));
      onNotice('Réponse enregistrée.');
    } catch (error) { onNotice(error.message || 'Impossible de mettre à jour cette demande.'); }
    finally { setBusyId(''); }
  }
  const sellerMode = profile.type === 'vendeur';
  return <section className="account-tool-card"><header><div><p className="eyebrow">Après-vente</p><h2>{sellerMode ? 'Retours et litiges' : 'Mes demandes de retour'}</h2></div></header>
    {!sellerMode && (eligible.length ? <form className="account-tool-form" onSubmit={requestReturn}><label>Commande livrée<select required value={orderId} onChange={event => setOrderId(event.target.value)}><option value="">Choisir une commande</option>{eligible.map(order => <option value={order.id} key={order.id}>{new Date(order.created_at).toLocaleDateString('fr-FR')} · {Number(order.total_fc).toLocaleString('fr-FR')} FC</option>)}</select></label><label>Motif de la demande<textarea minLength="10" maxLength="2000" required value={reason} onChange={event => setReason(event.target.value)} placeholder="Décrivez le problème rencontré…" /></label><button className="button button-outline" type="submit" disabled={Boolean(busyId)}>{busyId ? 'Envoi…' : 'Demander un retour'}</button></form> : <p className="page-intro">Les demandes peuvent être envoyées après la livraison d’une commande.</p>)}
    {requests.length ? <div className="return-request-list">{requests.map(item => <article key={item.id}><div><strong>Commande · {item.orders?.id?.slice(-8) || item.order_id.slice(-8)}</strong><span>{item.reason}</span><small>Statut : {({ requested: 'À traiter', approved: 'Acceptée', rejected: 'Refusée', resolved: 'Clôturée' })[item.status] || item.status}</small>{item.seller_response && <p>Réponse : {item.seller_response}</p>}</div>{sellerMode && item.status === 'requested' && <div className="return-response-controls"><label>Réponse<textarea maxLength="2000" value={responses[item.id] || ''} onChange={event => setResponses(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className="button button-outline" type="button" disabled={Boolean(busyId)} onClick={() => respond(item, 'approved')}>Accepter</button><button className="text-link danger-text" type="button" disabled={Boolean(busyId)} onClick={() => respond(item, 'rejected')}>Refuser</button></div>}{sellerMode && item.status === 'approved' && <button className="button button-outline" type="button" disabled={Boolean(busyId)} onClick={() => respond(item, 'resolved')}>Clôturer la demande</button>}</article>)}</div> : sellerMode ? <p className="page-intro">Aucune demande à traiter.</p> : !eligible.length ? null : null}
    <p className="tool-note">Les remboursements financiers restent gérés manuellement tant que le paiement en ligne n’est pas intégré.</p>
  </section>;
}

export function SellerCouponManager({ supabase, shopId, onNotice }) {
  const [coupons, setCoupons] = useState([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ code: '', discount_type: 'percent', discount_value: '', minimum_subtotal_fc: '', expires_at: '', max_uses: '' });
  async function refresh() {
    const { data, error } = await supabase.from('coupons').select('*').eq('shop_id', shopId).order('created_at', { ascending: false });
    if (!error) setCoupons(data || []);
  }
  useEffect(() => { void refresh(); }, [shopId]);
  async function create(event) {
    event.preventDefault(); setBusy(true);
    const payload = { shop_id: shopId, code: draft.code.trim().toUpperCase(), discount_type: draft.discount_type, discount_value: Number(draft.discount_value), minimum_subtotal_fc: Number(draft.minimum_subtotal_fc) || 0, expires_at: draft.expires_at ? new Date(draft.expires_at).toISOString() : null, max_uses: draft.max_uses ? Number(draft.max_uses) : null };
    try {
      const { error } = await supabase.from('coupons').insert(payload);
      if (error) throw error;
      await refresh(); setDraft({ code: '', discount_type: 'percent', discount_value: '', minimum_subtotal_fc: '', expires_at: '', max_uses: '' }); onNotice('Code de réduction publié.');
    } catch (error) { onNotice(error.code === '23505' ? 'Ce code est déjà utilisé par une boutique. Choisissez un autre code.' : error.message || 'Impossible de créer ce code.'); }
    finally { setBusy(false); }
  }
  async function toggle(coupon) {
    const { error } = await supabase.from('coupons').update({ active: !coupon.active }).eq('id', coupon.id).eq('shop_id', shopId);
    if (error) onNotice('Impossible de modifier ce code.'); else refresh();
  }
  return <section className="account-tool-card"><header><div><p className="eyebrow">Promotions</p><h2>Codes de réduction</h2></div></header><form className="account-tool-form" onSubmit={create}><div className="profile-form-grid"><label>Code<input required minLength="3" maxLength="32" pattern="[A-Za-z0-9_-]+" value={draft.code} onChange={event => setDraft(current => ({ ...current, code: event.target.value }))} placeholder="BIENVENUE10" /></label><label>Type<select value={draft.discount_type} onChange={event => setDraft(current => ({ ...current, discount_type: event.target.value }))}><option value="percent">Pourcentage</option><option value="fixed">Montant fixe (FC)</option></select></label><label>Réduction<input required type="number" min="1" max={draft.discount_type === 'percent' ? 100 : undefined} step="0.01" value={draft.discount_value} onChange={event => setDraft(current => ({ ...current, discount_value: event.target.value }))} /></label><label>Achat minimum (FC)<input type="number" min="0" value={draft.minimum_subtotal_fc} onChange={event => setDraft(current => ({ ...current, minimum_subtotal_fc: event.target.value }))} /></label><label>Fin de validité<input type="datetime-local" value={draft.expires_at} onChange={event => setDraft(current => ({ ...current, expires_at: event.target.value }))} /></label><label>Nombre d’utilisations maximum<input type="number" min="1" value={draft.max_uses} onChange={event => setDraft(current => ({ ...current, max_uses: event.target.value }))} /></label></div><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier le code'}</button></form><div className="seller-coupon-list">{coupons.map(coupon => <article key={coupon.id}><span><strong>{coupon.code}</strong><small>{coupon.discount_type === 'percent' ? `${coupon.discount_value}%` : `${coupon.discount_value} FC`} · utilisé {coupon.usage_count}{coupon.max_uses ? `/${coupon.max_uses}` : ''}</small></span><button className="button button-outline" type="button" onClick={() => toggle(coupon)}>{coupon.active ? 'Désactiver' : 'Réactiver'}</button></article>)}</div></section>;
}

export function SellerPayoutCenter({ supabase, requests, onChange, onNotice }) {
  const [draft, setDraft] = useState({ amount: '', operator: 'airtel', phone: '' });
  const [busy, setBusy] = useState(false);
  async function request(event) {
    event.preventDefault(); setBusy(true);
    try {
      const { data, error } = await supabase.rpc('request_seller_payout', { p_amount_fc: Number(draft.amount), p_operator: draft.operator, p_phone: draft.phone });
      if (error) throw error;
      const { data: row, error: readError } = await supabase.from('seller_payout_requests').select('*').eq('id', data).single();
      if (readError) throw readError;
      onChange(current => [row, ...current]); setDraft({ amount: '', operator: 'airtel', phone: '' });
      onNotice('Demande enregistrée. Le transfert sera traité après vérification manuelle.');
    } catch (error) { onNotice(error.message || 'Impossible d’envoyer la demande de retrait.'); }
    finally { setBusy(false); }
  }
  return <section className="account-tool-card"><header><div><p className="eyebrow">Portefeuille vendeur</p><h2>Demander un retrait</h2></div></header><p className="tool-note">Le solde est calculé à partir des commandes marquées payées, moins les retraits déjà demandés. Cette demande ne déclenche pas encore de transfert automatique.</p><form className="account-tool-form" onSubmit={request}><div className="profile-form-grid"><label>Montant à retirer (FC)<input required type="number" min="1" step="1" value={draft.amount} onChange={event => setDraft(current => ({ ...current, amount: event.target.value }))} /></label><label>Opérateur<select value={draft.operator} onChange={event => setDraft(current => ({ ...current, operator: event.target.value }))}><option value="airtel">Airtel Money</option><option value="orange">Orange Money</option><option value="mpesa">M-Pesa</option><option value="africell">Afrimoney</option></select></label><label>Numéro de réception<input required type="tel" value={draft.phone} onChange={event => setDraft(current => ({ ...current, phone: event.target.value }))} /></label></div><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer la demande'}</button></form><div className="payout-request-list">{requests.map(row => <article key={row.id}><span>{Number(row.amount_fc).toLocaleString('fr-FR')} FC · {row.operator.toUpperCase()} · {row.phone}</span><strong>{({ requested: 'En attente', processing: 'En cours', paid: 'Payé', rejected: 'Refusé' })[row.status] || row.status}</strong></article>)}</div></section>;
}
