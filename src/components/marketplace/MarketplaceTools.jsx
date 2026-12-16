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
  const [balance, setBalance] = useState(null);
  useEffect(() => { supabase?.rpc('seller_balance').then(({ data, error }) => { if (!error) setBalance(data); }); }, [supabase, requests.length]);
  const fc = value => `${Number(value || 0).toLocaleString('fr-FR')} FC`;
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
  return <section className="account-tool-card"><header><div><p className="eyebrow">Portefeuille vendeur</p><h2>Demander un retrait</h2></div></header>{balance && <dl className="payout-balance"><div className="is-main"><dt>Disponible au retrait</dt><dd>{fc(balance.available)}</dd></div><div><dt>Ventes payées</dt><dd>{fc(balance.paidSales)}</dd></div>{Number(balance.held) > 0 && <div className="is-warning"><dt>Bloqué par un litige en cours</dt><dd>{fc(balance.held)}</dd></div>}{Number(balance.refunded) > 0 && <div><dt>Remboursé aux clients</dt><dd>− {fc(balance.refunded)}</dd></div>}<div><dt>Retraits déjà demandés</dt><dd>− {fc(balance.payouts)}</dd></div></dl>}<p className="tool-note">L’argent d’une commande en litige reste bloqué jusqu’à la décision. Cette demande ne déclenche pas encore de transfert automatique.</p><form className="account-tool-form" onSubmit={request}><div className="profile-form-grid"><label>Montant à retirer (FC)<input required type="number" min="1" step="1" value={draft.amount} onChange={event => setDraft(current => ({ ...current, amount: event.target.value }))} /></label><label>Opérateur<select value={draft.operator} onChange={event => setDraft(current => ({ ...current, operator: event.target.value }))}><option value="airtel">Airtel Money</option><option value="orange">Orange Money</option><option value="mpesa">M-Pesa</option><option value="africell">Afrimoney</option></select></label><label>Numéro de réception<input required type="tel" value={draft.phone} onChange={event => setDraft(current => ({ ...current, phone: event.target.value }))} /></label></div><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer la demande'}</button></form><div className="payout-request-list">{requests.map(row => <article key={row.id}><span>{Number(row.amount_fc).toLocaleString('fr-FR')} FC · {row.operator.toUpperCase()} · {row.phone}</span><strong>{({ requested: 'En attente', processing: 'En cours', paid: 'Payé', rejected: 'Refusé' })[row.status] || row.status}</strong></article>)}</div></section>;
}
