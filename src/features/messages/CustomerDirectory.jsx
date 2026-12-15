import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';

// Annuaire des clients pour un vendeur : rechercher et écrire à un client.
export default function CustomerDirectory({ onClose, listCustomers, onStart, onlineIds }) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [hasMore, setHasMore] = useState(false);
  const [busyId, setBusyId] = useState('');
  const requestRef = useRef(0);

  async function load(query, offset = 0) {
    const request = ++requestRef.current;
    setStatus(offset ? 'more' : 'loading');
    try {
      const data = await listCustomers(query, offset);
      if (request !== requestRef.current) return;
      setRows(current => offset ? [...current, ...data] : data);
      setHasMore(data.length === 30);
      setStatus('ready');
    } catch (error) {
      if (request !== requestRef.current) return;
      console.error('Impossible de charger les clients.', error);
      setStatus(error?.code === 'PGRST202' ? 'unavailable' : 'error');
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(search.trim()), search ? 300 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    const close = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  async function start(row) {
    setBusyId(row.user_id);
    const ok = await onStart(row.user_id);
    setBusyId('');
    if (ok) onClose();
  }

  return <div className="message-filter-modal-backdrop" onClick={onClose}>
    <section className="message-filter-modal customer-directory" role="dialog" aria-modal="true" aria-labelledby="customer-directory-title" onClick={event => event.stopPropagation()}>
      <div className="message-filter-modal-heading">
        <div><p className="eyebrow">Messagerie</p><h2 id="customer-directory-title">Clients SokoTN</h2></div>
        <button type="button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
      </div>
      <label className="conversation-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Chercher un client par son nom" aria-label="Chercher un client" /></label>
      <p className="customer-directory-note">Seuls le nom et la photo sont visibles. Les clients peuvent choisir de ne pas apparaître ici.</p>
      <div className="customer-directory-list">
        {status === 'loading' && Array.from({ length: 4 }, (_, index) => <div className="conversation-skeleton" key={index}><i /><span><b /><small /></span></div>)}
        {status === 'unavailable' && <p className="message-filter-empty">Cette liste sera disponible après la mise à jour du serveur.</p>}
        {status === 'error' && <p className="message-filter-empty">Impossible de charger les clients. Réessayez plus tard.</p>}
        {status !== 'loading' && status !== 'error' && status !== 'unavailable' && !rows.length && <p className="message-filter-empty">{search ? 'Aucun client ne correspond à cette recherche.' : 'Aucun client pour le moment.'}</p>}
        {status !== 'loading' && rows.map(row => {
          const name = (row.full_name || '').trim() || 'Client SokoTN';
          return <article className="customer-row" key={row.user_id}>
            <span className="conversation-avatar">{row.avatar_url ? <img src={row.avatar_url} alt="" /> : name.slice(0, 1)}{onlineIds?.has(row.user_id) && <i className="online-dot" aria-label="En ligne" />}</span>
            <span className="customer-row-info"><strong>{name}</strong><small>{row.conversation_id ? 'Discussion déjà ouverte' : `Membre depuis ${new Date(row.member_since).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`}</small></span>
            <button type="button" className="button button-primary button-sm" disabled={Boolean(busyId)} onClick={() => void start(row)}>
              <FontAwesomeIcon icon={faCommentDots} /> {busyId === row.user_id ? 'Ouverture…' : row.conversation_id ? 'Ouvrir' : 'Écrire'}
            </button>
          </article>;
        })}
        {hasMore && status === 'ready' && <button type="button" className="button button-outline" onClick={() => void load(search.trim(), rows.length)}>Voir plus de clients</button>}
        {status === 'more' && <p className="message-filter-empty">Chargement…</p>}
      </div>
    </section>
  </div>;
}
