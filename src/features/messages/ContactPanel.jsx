import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { SellerAvatarMark } from '../../components/SellerMark.jsx';
import { faCircleCheck, faLocationDot, faPhone, faStar, faStore, faXmark } from '@fortawesome/free-solid-svg-icons';
import { money } from '../../app/shared.jsx';
import { timeLabel, dayLabel } from './chatUtils.js';

const ORDER_STATUS = {
  pending: 'En attente', confirmed: 'Confirmée', preparing: 'En préparation',
  shipped: 'En route', delivered: 'Livrée', cancelled: 'Annulée'
};

function SharedPhoto({ path, getAttachmentUrl, onOpen }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    getAttachmentUrl(path).then(value => { if (active) setUrl(value); }).catch(() => {});
    return () => { active = false; };
  }, [path, getAttachmentUrl]);
  return <button type="button" className="contact-media-item" onClick={() => url && onOpen(url)} aria-label="Agrandir la photo">{url ? <img src={url} alt="" loading="lazy" /> : null}</button>;
}

// Fiche de l'interlocuteur : vendeur (vitrine, produits) ou client (commandes).
export default function ContactPanel({
  row, shop, contact, online, products, orders, messages, messageStates, getAttachmentUrl, onClose, onOpenStore, onOpenProduct, onJump
}) {
  const [lightbox, setLightbox] = useState('');
  const isShop = Boolean(shop);
  useEffect(() => {
    const close = event => { if (event.key === 'Escape') { if (lightbox) setLightbox(''); else onClose(); } };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose, lightbox]);

  const photos = messages.filter(message => message.attachment?.type === 'image' && !message.deletedAt).slice(-9).reverse();
  const starred = messages.filter(message => messageStates[message.id]?.starred && !message.deletedAt).slice(-5).reverse();
  const shopProducts = isShop ? products.filter(product => product.shopId === shop.id).slice(0, 6) : [];
  const phone = (shop?.phone || '').replace(/\D/g, '');
  const status = online ? 'En ligne' : '';

  return <div className="contact-panel-backdrop" onClick={onClose}>
    <aside className="contact-panel" role="dialog" aria-modal="true" aria-label={`Profil de ${row.name}`} onClick={event => event.stopPropagation()}>
      <header className="contact-panel-head">
        <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
        <span>{isShop ? 'Infos de la boutique' : 'Infos du client'}</span>
      </header>
      <div className="contact-panel-body">
        <section className="contact-identity">
          <span className="contact-avatar">{row.avatarUrl ? <img src={row.avatarUrl} alt="" /> : row.name.slice(0, 1)}{(isShop || row.isShop) && <SellerAvatarMark />}{online && <i className="online-dot" />}</span>
          <h2>{row.name}{shop?.certified && <FontAwesomeIcon className="contact-certified" icon={faCircleCheck} title="Boutique certifiée" />}</h2>
          <p>{isShop ? [shop.location || 'Goma', status].filter(Boolean).join(' · ') : [status || 'Client SokoTN', contact?.memberSince && `membre depuis ${new Date(contact.memberSince).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}`].filter(Boolean).join(' · ')}</p>
          {isShop && <div className="contact-actions">
            <button type="button" className="button button-primary" onClick={() => onOpenStore(shop.id)}><FontAwesomeIcon icon={faStore} /> Voir la vitrine</button>
            {phone && <a className="button button-outline" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer"><FontAwesomeIcon icon={faPhone} /> WhatsApp</a>}
          </div>}
        </section>

        {isShop && shop.description && <section className="contact-section"><h3>À propos</h3><p>{shop.description}</p>{shop.address && <p className="contact-muted"><FontAwesomeIcon icon={faLocationDot} /> {shop.address}</p>}</section>}

        {isShop && shopProducts.length > 0 && <section className="contact-section">
          <h3>Produits <button type="button" className="text-link" onClick={() => onOpenStore(shop.id)}>Tout voir</button></h3>
          <div className="contact-products">{shopProducts.map(product => <button type="button" key={product.id} onClick={() => onOpenProduct(product)}>
            {product.image ? <img src={product.image} alt="" loading="lazy" /> : <span />}
            <small>{product.name}</small>
          </button>)}</div>
        </section>}

        {!isShop && <section className="contact-section">
          <h3>Commandes dans votre boutique</h3>
          {orders.length
            ? <div className="contact-orders">{orders.slice(0, 4).map(order => <div key={order.id}><span><strong>#{String(order.id).slice(-8).toUpperCase()}</strong><small>{new Date(order.created_at).toLocaleDateString('fr-FR')}</small></span><span><b>{money(order.total_fc)}</b><small>{ORDER_STATUS[order.status] || order.status}</small></span></div>)}</div>
            : <p className="contact-muted">{contact?.orderCount ? `${contact.orderCount} commande(s) passée(s) chez vous.` : 'Aucune commande pour le moment.'}</p>}
        </section>}

        <section className="contact-section">
          <h3>Photos partagées <small>{photos.length}</small></h3>
          {photos.length
            ? <div className="contact-media">{photos.map(message => <SharedPhoto key={message.id} path={message.attachment.path} getAttachmentUrl={getAttachmentUrl} onOpen={setLightbox} />)}</div>
            : <p className="contact-muted">Aucune photo échangée.</p>}
        </section>

        {starred.length > 0 && <section className="contact-section">
          <h3><FontAwesomeIcon icon={faStar} /> Messages importants</h3>
          <div className="contact-starred">{starred.map(message => <button type="button" key={message.id} onClick={() => { onJump(message.id); onClose(); }}>
            <span>{message.text || (message.attachment?.type === 'audio' ? 'Message vocal' : 'Photo')}</span>
            <small>{dayLabel(message.at)} · {timeLabel(message.at)}</small>
          </button>)}</div>
        </section>}
      </div>
    </aside>
    {lightbox && <div className="chat-lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={event => { event.stopPropagation(); setLightbox(''); }}>
      <button type="button" aria-label="Fermer" onClick={() => setLightbox('')}><FontAwesomeIcon icon={faXmark} /></button>
      <img src={lightbox} alt="" />
    </div>}
  </div>;
}
