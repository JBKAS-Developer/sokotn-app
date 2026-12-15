// Avis reçus par la boutique : le vendeur les lit et y répond publiquement.
import { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faReply, faStar } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';
import { friendlyDate } from '../../lib/dates.js';

function Stars({ rating }) {
  return <span className="stars" aria-label={`${rating} sur 5`}>{'★'.repeat(rating)}{'☆'.repeat(5 - rating)}</span>;
}

export default function SellerReviews({ onNotice }) {
  const [filter, setFilter] = useState('all');
  const [reviews, setReviews] = useState([]);
  const [status, setStatus] = useState('loading');
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) { setStatus('ready'); return; }
    setStatus('loading');
    const { data, error } = await supabase.rpc('seller_list_reviews', { p_unanswered: filter === 'unanswered', p_limit: 100 });
    if (error) { setStatus('error'); return; }
    setReviews(data || []);
    setStatus('ready');
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  async function save(review) {
    setSaving(true);
    try {
      const { error } = await supabase.rpc('reply_to_review', { p_review: review.id, p_reply: draft });
      if (error) throw error;
      onNotice(draft.trim() ? 'Réponse publiée. Le client a été prévenu.' : 'Réponse supprimée.');
      setEditing('');
      setDraft('');
      void load();
    } catch (error) {
      onNotice(error.message || 'La réponse n’a pas pu être publiée.');
    } finally {
      setSaving(false);
    }
  }

  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
  return <>
    <div className="seller-content-head"><div><p className="eyebrow">Confiance</p><h1>Avis clients</h1><p className="muted-text">Répondre aux avis, même aux critiques, rassure les futurs clients. Votre réponse est publique.</p></div></div>
    <div className="seller-review-summary card">
      <div><strong>{reviews.length && filter === 'all' ? average.toFixed(1).replace('.', ',') : '—'}</strong><Stars rating={Math.round(average)} /></div>
      <p>{filter === 'all' ? `${reviews.length} avis vérifié${reviews.length > 1 ? 's' : ''}` : `${reviews.length} avis sans réponse`}</p>
      <div className="segmented" role="tablist">
        <button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>Tous</button>
        <button type="button" role="tab" aria-selected={filter === 'unanswered'} className={filter === 'unanswered' ? 'is-active' : ''} onClick={() => setFilter('unanswered')}>Sans réponse</button>
      </div>
    </div>
    {status === 'loading' && <p className="muted-text" role="status">Chargement des avis…</p>}
    {status === 'error' && <p className="inline-alert" role="alert">Les avis ne sont pas disponibles. Réessayez plus tard.</p>}
    {status === 'ready' && !reviews.length && <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faStar} /></span><h3>{filter === 'all' ? 'Aucun avis pour le moment' : 'Vous avez répondu à tous les avis'}</h3><p>Les clients peuvent noter un produit après l’avoir reçu.</p></div>}
    <div className="seller-review-list">{reviews.map(review => <article className="card seller-review" key={review.id}>
      <header>
        {review.product_image ? <img className="inventory-thumb" src={review.product_image} alt="" /> : <span className="inventory-thumb" />}
        <div><strong>{review.product_name}</strong><small><Stars rating={review.rating} /> · {review.author_name || 'Client'} · {friendlyDate(review.created_at)}</small></div>
      </header>
      {review.comment ? <p className="seller-review-text">« {review.comment} »</p> : <p className="muted-text">Note sans commentaire.</p>}
      {review.photo_urls?.length > 0 && <div className="review-photos">{review.photo_urls.map(url => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Photo du client" loading="lazy" /></a>)}</div>}
      {editing === review.id
        ? <form className="stack" onSubmit={event => { event.preventDefault(); void save(review); }}>
          <label>Votre réponse publique<textarea rows="3" maxLength="1000" value={draft} onChange={event => setDraft(event.target.value)} placeholder="Merci pour votre avis…" autoFocus /></label>
          <div className="button-row"><button className="button button-primary button-sm" type="submit" disabled={saving}>{saving ? 'Publication…' : 'Publier la réponse'}</button><button className="button button-ghost button-sm" type="button" onClick={() => { setEditing(''); setDraft(''); }}>Annuler</button></div>
        </form>
        : review.seller_reply
          ? <div className="review-reply"><strong><FontAwesomeIcon icon={faCommentDots} /> Votre réponse · {friendlyDate(review.seller_replied_at)}</strong><p>{review.seller_reply}</p><button className="text-link" type="button" onClick={() => { setEditing(review.id); setDraft(review.seller_reply); }}>Modifier</button></div>
          : <button className="button button-outline button-sm" type="button" onClick={() => { setEditing(review.id); setDraft(''); }}><FontAwesomeIcon icon={faReply} /> Répondre</button>}
    </article>)}</div>
  </>;
}
