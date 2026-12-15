import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { formatAmount } from '../../lib/currency.js';
import {
  faArrowUpRightFromSquare, faBookmark, faCommentDots, faDownload, faEllipsisVertical,
  faEye, faFlag, faHeart, faPaperPlane, faShareNodes, faStore, faTrash, faVolumeHigh,
  faVolumeXmark, faXmark
} from '@fortawesome/free-solid-svg-icons';

const STORY_FILTERS = {
  none: 'none',
  bright: 'saturate(1.3) contrast(1.05)',
  warm: 'sepia(.22) saturate(1.2)',
  mono: 'grayscale(1)'
};

function formatStoryTime(value) {
  const date = new Date(value || Date.now());
  const elapsed = Math.max(0, Date.now() - date.getTime());
  const relative = elapsed < 60_000
    ? 'À l’instant'
    : elapsed < 3_600_000
      ? `Il y a ${Math.floor(elapsed / 60_000)} min`
      : elapsed < 86_400_000
        ? `Il y a ${Math.floor(elapsed / 3_600_000)} h`
        : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return { date, label: `${relative} · ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` };
}

function formatPrice(story, currency, rate) {
  if (story.priceAmount == null || !Number.isFinite(Number(story.priceAmount))) return '';
  const sourceCurrency = story.priceCurrency || 'FC';
  const amount = Number(story.priceAmount);
  const converted = currency === sourceCurrency
    ? amount
    : currency === 'USD'
      ? amount / rate
      : amount * rate;
  return formatAmount(converted, currency);
}

export default function StoryViewer({
  story, queue, activeIndex, paused, profile, supabase, products, displayCurrency, exchangeRate, imageSource,
  onClose, onMove, onPauseChange, onMediaEnded, onOpenProduct, onOpenStore, onToggleProductSaved, onReply, onDelete, onNotice,
  onTouchStart, onTouchEnd
}) {
  const [summary, setSummary] = useState({ like_count: 0, favorite_count: 0, viewer_liked: false, viewer_favorited: false });
  const [interactions, setInteractions] = useState([]);
  const [detailsType, setDetailsType] = useState('');
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Contenu inapproprié');
  const [reportDetails, setReportDetails] = useState('');
  const [reply, setReply] = useState('');
  const [videoMuted, setVideoMuted] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const videoRef = useRef(null);
  const progressRef = useRef(null);
  const interacting = actionMenuOpen || reportOpen || Boolean(detailsType) || replyFocused || Boolean(reply);
  const isOwn = Boolean(profile?.type === 'vendeur' && profile.shopId === story.shopId);
  const product = products.find(item => item.id === story.productId);
  const storyViewCount = Math.max(Number(story.views || 0), interactions.filter(item => item.interaction_type === 'view').length);
  const storyTime = formatStoryTime(story.createdAt);
  // Le logo de la boutique qui a publié la story (jamais la photo de la story elle-même).
  const shopLogo = (isOwn ? profile?.shopLogo : '') || story.profilePhoto || '';
  const storyCurrency = displayCurrency || story.priceCurrency || 'FC';
  const visiblePrice = formatPrice(story, storyCurrency, exchangeRate);
  const mediaStyle = {
    filter: STORY_FILTERS[story.mediaFilter] || STORY_FILTERS.none,
    objectFit: 'cover',
    objectPosition: `${story.mediaPositionX ?? 50}% ${story.mediaPositionY ?? 50}%`,
    transform: `scale(${story.mediaScale || 1})`
  };

  useEffect(() => {
    onPauseChange?.(interacting);
  }, [interacting, onPauseChange]);

  // Les stories vidéo avancent au rythme de la vidéo : la barre suit la lecture.
  useEffect(() => {
    const video = videoRef.current;
    if (story.mediaType !== 'video' || !video) return undefined;
    if (paused) video.pause();
    else void video.play().catch(() => {});
    let frame = 0;
    const update = () => {
      if (progressRef.current && Number.isFinite(video.duration) && video.duration > 0) progressRef.current.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration)})`;
      frame = window.requestAnimationFrame(update);
    };
    update();
    return () => window.cancelAnimationFrame(frame);
  }, [story.id, story.mediaType, paused]);

  useEffect(() => {
    let active = true;
    async function loadStoryDetails() {
      if (!supabase || !story.id) return;
      try {
        const { data: summaryData, error: summaryError } = await supabase.rpc('get_story_reaction_summary', { p_story_id: story.id });
        if (summaryError) throw summaryError;
        const row = Array.isArray(summaryData) ? summaryData[0] : summaryData;
        if (active && row) setSummary(row);
        if (isOwn) {
          const { data, error } = await supabase.rpc('get_story_interactions', { p_story_id: story.id });
          if (error) throw error;
          if (active) setInteractions(data || []);
        } else if (profile?.id) {
          const { data, error } = await supabase
            .from('story_reactions')
            .select('reaction')
            .eq('story_id', story.id)
            .eq('user_id', profile.id);
          if (error) throw error;
          if (active) setInteractions(data || []);
        }
      } catch (error) {
        console.error('Impossible de charger les interactions de cette story.', error);
        if (active) onNotice('Les interactions nécessitent la dernière migration Stories de SokoTN.');
      }
    }
    void loadStoryDetails();
    return () => { active = false; };
  }, [isOwn, onNotice, profile?.id, story.id, supabase]);

  async function toggleReaction(reaction) {
    if (!profile?.id) {
      onNotice('Connectez-vous pour aimer ou ajouter cette story à vos favoris.');
      return;
    }
    setBusyAction(reaction);
    try {
      const active = reaction === 'like' ? summary.viewer_liked : summary.viewer_favorited;
      if (reaction === 'favorite' && product) {
        const saved = await onToggleProductSaved(product, !active);
        if (saved === false) return;
      } else {
        const result = active
          ? await supabase.from('story_reactions').delete().eq('story_id', story.id).eq('user_id', profile.id).eq('reaction', reaction)
          : await supabase.from('story_reactions').insert({ story_id: story.id, user_id: profile.id, reaction });
        if (result.error) throw result.error;
      }
      const { data, error } = await supabase.rpc('get_story_reaction_summary', { p_story_id: story.id });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (row) setSummary(row);
      if (isOwn) {
        const { data: rows, error: interactionError } = await supabase.rpc('get_story_interactions', { p_story_id: story.id });
        if (interactionError) throw interactionError;
        setInteractions(rows || []);
      }
    } catch (error) {
      console.error('Impossible d’enregistrer la réaction à cette story.', error);
      onNotice(error.message || 'Impossible d’enregistrer cette réaction.');
    } finally {
      setBusyAction('');
    }
  }

  async function shareStory() {
    const url = story.image;
    try {
      if (navigator.share) {
        await navigator.share({ title: `Story de ${story.shopName}`, text: story.text || 'Découvrez cette story sur SokoTN', url });
        return;
      }
      if (!navigator.clipboard?.writeText) throw new Error('Le partage n’est pas disponible sur cet appareil.');
      await navigator.clipboard.writeText(url);
      onNotice('Lien de la story copié.');
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error('Impossible de partager cette story.', error);
      onNotice(error.message || 'Le partage de la story a échoué.');
    }
  }

  async function downloadStory() {
    setBusyAction('download');
    try {
      const response = await fetch(story.image);
      if (!response.ok) throw new Error('Le média de cette story n’a pas pu être téléchargé.');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const extension = story.storagePath?.split('.').pop() || (story.mediaType === 'video' ? 'mp4' : 'jpg');
      link.download = `sokotn-story-${story.id}.${extension}`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      onNotice('Téléchargement de la story lancé.');
    } catch (error) {
      console.error('Impossible de télécharger cette story.', error);
      onNotice(error.message || 'Le téléchargement de cette story a échoué.');
    } finally {
      setBusyAction('');
      setActionMenuOpen(false);
    }
  }

  async function submitReport(event) {
    event.preventDefault();
    if (!profile?.id) {
      onNotice('Connectez-vous pour signaler cette story.');
      return;
    }
    const reason = [reportReason, reportDetails.trim()].filter(Boolean).join(' — ');
    setBusyAction('report');
    try {
      const { error } = await supabase.from('story_reports').insert({ story_id: story.id, reporter_id: profile.id, reason });
      if (error) throw error;
      setReportOpen(false);
      setActionMenuOpen(false);
      onNotice('Signalement transmis à l’équipe SokoTN.');
    } catch (error) {
      console.error('Impossible de signaler cette story.', error);
      onNotice(error.code === '23505' ? 'Vous avez déjà signalé cette story.' : error.message || 'Le signalement n’a pas pu être envoyé.');
    } finally {
      setBusyAction('');
    }
  }

  function submitReply(event) {
    event.preventDefault();
    const text = reply.trim();
    if (!text) return;
    onReply(text);
    setReply('');
  }

  const interactionRows = detailsType
    ? interactions.filter(item => item.interaction_type === detailsType)
    : [];
  const mediaUrl = imageSource(story.image, 900);

  return <div className="story-viewer" role="dialog" aria-modal="true" aria-label={`Story de ${isOwn ? 'Moi' : story.shopName}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
    <div className="story-viewer-card">
      <div className={`story-progress${paused ? ' paused' : ''}${story.mediaType === 'video' ? ' is-video' : ''}`}>{queue.map((item, index) => <span className={index < activeIndex ? 'done' : index === activeIndex ? 'current' : ''} key={item.id}><i ref={index === activeIndex && story.mediaType === 'video' ? progressRef : undefined} /></span>)}</div>
      <header className="story-viewer-header">
        {shopLogo
          ? <img className="story-viewer-avatar" src={imageSource(shopLogo, 100)} alt={`Logo de ${story.shopName}`} />
          : <span className="story-viewer-avatar story-viewer-avatar-fallback" aria-hidden="true">{(story.shopName || 'B').trim().charAt(0).toUpperCase()}</span>}
        <div className="story-viewer-identity"><strong>{isOwn ? 'Moi' : story.shopName}</strong><time dateTime={storyTime.date.toISOString()} title={storyTime.date.toLocaleString('fr-FR')}>{storyTime.label}</time></div>
        <button className="story-viewer-icon" type="button" aria-label="Options de la story" aria-expanded={actionMenuOpen} onClick={() => setActionMenuOpen(value => !value)}><FontAwesomeIcon icon={faEllipsisVertical} /></button>
        <button className="story-viewer-icon" type="button" aria-label="Fermer la story" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
        {actionMenuOpen && <div className="story-action-menu" role="menu">
          {isOwn
            ? <>
              <button type="button" role="menuitem" onClick={downloadStory} disabled={busyAction === 'download'}><FontAwesomeIcon icon={faDownload} />{busyAction === 'download' ? 'Téléchargement…' : 'Enregistrer / télécharger'}</button>
              <button type="button" role="menuitem" onClick={() => void shareStory()}><FontAwesomeIcon icon={faShareNodes} />Partager la story</button>
              <button className="danger" type="button" role="menuitem" onClick={() => { setActionMenuOpen(false); onDelete(story); }}><FontAwesomeIcon icon={faTrash} />Supprimer la story</button>
            </>
            : <>
              <button type="button" role="menuitem" onClick={() => { setActionMenuOpen(false); onReply('Bonjour, je vous contacte au sujet de cette story.'); }}><FontAwesomeIcon icon={faCommentDots} />Contacter / envoyer un message</button>
              <button type="button" role="menuitem" onClick={() => onOpenStore(story.shopId)}><FontAwesomeIcon icon={faStore} />Voir la boutique</button>
              <button type="button" role="menuitem" onClick={() => void shareStory()}><FontAwesomeIcon icon={faShareNodes} />Partager la story</button>
              <button type="button" role="menuitem" onClick={() => { setActionMenuOpen(false); setReportOpen(true); }}><FontAwesomeIcon icon={faFlag} />Signaler</button>
            </>}
        </div>}
      </header>
      <div className="story-viewer-media">
        {story.mediaType === 'video'
          ? <video key={story.id} ref={videoRef} className="story-viewer-photo" src={mediaUrl} style={mediaStyle} autoPlay playsInline muted={videoMuted} onEnded={() => onMediaEnded?.()} aria-label={story.text || `Story vidéo de ${story.shopName}`} />
          : <img className="story-viewer-photo" src={mediaUrl} alt={story.text || `Story de ${story.shopName}`} style={mediaStyle} />}
        {story.mediaType === 'video' && <button className="story-sound-toggle" type="button" aria-label={videoMuted ? 'Activer le son' : 'Couper le son'} onClick={() => setVideoMuted(value => !value)}><FontAwesomeIcon icon={videoMuted ? faVolumeXmark : faVolumeHigh} /></button>}
        {story.text && <p className="story-viewer-caption">{story.text}</p>}
        {visiblePrice && <span className="story-viewer-price">{visiblePrice}</span>}
        <button className="story-navigation-zone previous" type="button" aria-label="Story précédente" onClick={() => onMove(-1)} />
        <button className="story-navigation-zone next" type="button" aria-label="Story suivante" onClick={() => onMove(1)} />
      </div>
      {reportOpen && <form className="story-report-panel" onSubmit={submitReport}>
        <label>Pourquoi signalez-vous cette story ?<select value={reportReason} onChange={event => setReportReason(event.target.value)}><option>Contenu inapproprié</option><option>Spam ou publicité trompeuse</option><option>Produit interdit ou dangereux</option><option>Autre motif</option></select></label>
        <label>Précisions (facultatif)<textarea rows="2" maxLength="400" value={reportDetails} onChange={event => setReportDetails(event.target.value)} placeholder="Ajoutez un détail utile à l’équipe de modération." /></label>
        <div><button className="button button-outline" type="button" onClick={() => setReportOpen(false)}>Annuler</button><button className="button button-primary" type="submit" disabled={busyAction === 'report'}>{busyAction === 'report' ? 'Envoi…' : 'Envoyer le signalement'}</button></div>
      </form>}
      {isOwn
        ? <section className="story-owner-panel">
          {product && <p className="story-viewer-product-line">{product.name}</p>}
          <div className="story-insight-buttons">
            <button type="button" className={detailsType === 'view' ? 'active' : ''} onClick={() => setDetailsType(value => value === 'view' ? '' : 'view')}><FontAwesomeIcon icon={faEye} /><span>Vues</span><b>{storyViewCount}</b></button>
            <button type="button" className={detailsType === 'like' ? 'active' : ''} onClick={() => setDetailsType(value => value === 'like' ? '' : 'like')}><FontAwesomeIcon icon={faHeart} /><span>J’aime</span><b>{summary.like_count || 0}</b></button>
            <button type="button" className={detailsType === 'favorite' ? 'active' : ''} onClick={() => setDetailsType(value => value === 'favorite' ? '' : 'favorite')}><FontAwesomeIcon icon={faBookmark} /><span>Favoris</span><b>{summary.favorite_count || 0}</b></button>
          </div>
          {detailsType && <div className="story-interaction-list" aria-live="polite">
            {interactionRows.length ? interactionRows.map((item, index) => <div key={`${item.interaction_type}-${item.user_id}-${index}`}><span className="story-interaction-avatar">{item.avatar_url ? <img src={imageSource(item.avatar_url, 80)} alt="" /> : (item.user_name || 'U').slice(0, 1)}</span><strong>{item.user_name || 'Utilisateur SokoTN'}</strong><small>{item.interaction_type === 'view' ? 'A vu la story' : item.interaction_type === 'like' ? 'A aimé' : 'A ajouté aux favoris'}</small></div>) : <p>Aucune interaction pour le moment.</p>}
          </div>}
          {product && <button className="story-product-link" type="button" onClick={() => onOpenProduct(product)}><FontAwesomeIcon icon={faArrowUpRightFromSquare} /> Voir le produit associé</button>}
        </section>
        : <section className="story-visitor-panel">
          <div className="story-visitor-actions">
            <button className={summary.viewer_liked ? 'active' : ''} type="button" disabled={Boolean(busyAction)} onClick={() => void toggleReaction('like')} aria-label={summary.viewer_liked ? 'Retirer le j’aime' : 'Aimer la story'}><FontAwesomeIcon icon={faHeart} /><span>{summary.like_count || 0}</span></button>
            <button className={summary.viewer_favorited ? 'active' : ''} type="button" disabled={Boolean(busyAction)} onClick={() => void toggleReaction('favorite')} aria-label={summary.viewer_favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}><FontAwesomeIcon icon={faBookmark} /><span>{summary.favorite_count || 0}</span></button>
            {product && <button className="story-product-link" type="button" onClick={() => onOpenProduct(product)}><FontAwesomeIcon icon={faArrowUpRightFromSquare} /> Produit</button>}
            <button className="story-product-link" type="button" onClick={() => onOpenStore(story.shopId)}><FontAwesomeIcon icon={faStore} /> Boutique</button>
          </div>
          {product && <p className="story-viewer-product-line">{product.name}</p>}
          <form className="story-reply-form" onSubmit={submitReply}><input aria-label="Répondre à la story" onFocus={() => setReplyFocused(true)} onBlur={() => setReplyFocused(false)} value={reply} onChange={event => setReply(event.target.value)} placeholder="Répondre à la story…" maxLength={1000} /><button type="submit" aria-label="Envoyer une réponse"><FontAwesomeIcon icon={faPaperPlane} /></button></form>
        </section>}
    </div>
  </div>;
}
