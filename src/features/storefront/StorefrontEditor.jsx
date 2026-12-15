import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faImage, faTrash, faWandMagicSparkles, faXmark } from '@fortawesome/free-solid-svg-icons';
import { compressImage } from '../messages/chatUtils.js';
import { MAX_FEATURED, STOREFRONT_THEMES } from './storefront.js';

// Panneau de personnalisation : chaque changement s'affiche aussitôt sur la vitrine.
export default function StorefrontEditor({ shopName, draft, onChange, products, onCancel, onPublish, saving }) {
  const [coverError, setCoverError] = useState('');
  const objectUrlRef = useRef('');

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current); }, []);

  const update = patch => onChange({ ...draft, ...patch });

  async function chooseCover(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCoverError('');
    if (!file.type.startsWith('image/')) { setCoverError('Choisissez une image (JPEG ou PNG).'); return; }
    try {
      const compressed = await compressImage(file, 1920, 0.85);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = URL.createObjectURL(compressed);
      onChange({ ...draft, coverUrl: objectUrlRef.current, coverFile: compressed, coverPosition: 50 });
    } catch {
      setCoverError('Cette image ne peut pas être lue. Essayez une autre photo.');
    }
  }

  function toggleFeatured(id) {
    const selected = draft.featuredIds.includes(id);
    if (!selected && draft.featuredIds.length >= MAX_FEATURED) return;
    update({ featuredIds: selected ? draft.featuredIds.filter(item => item !== id) : [...draft.featuredIds, id] });
  }

  return <aside className="storefront-editor" aria-label="Personnaliser la vitrine">
    <header className="storefront-editor-head">
      <div><p className="eyebrow"><FontAwesomeIcon icon={faWandMagicSparkles} /> Personnaliser</p><h2>Ma vitrine</h2></div>
      <button type="button" className="icon-button" aria-label="Fermer sans enregistrer" onClick={onCancel}><FontAwesomeIcon icon={faXmark} /></button>
    </header>
    <p className="storefront-editor-intro">Vos changements apparaissent tout de suite sur la page. Rien n’est visible par les clients avant « Publier ».</p>

    <div className="storefront-editor-body">
      <section className="storefront-editor-step">
        <h3><b>1</b> Photo de bannière</h3>
        <div className="storefront-cover-picker" style={draft.coverUrl ? { backgroundImage: `url("${draft.coverUrl}")`, backgroundPosition: `center ${draft.coverPosition}%` } : undefined}>
          {!draft.coverUrl && <span>Une belle photo de vos produits ou de votre magasin</span>}
          <label className="button button-sm button-light"><FontAwesomeIcon icon={faImage} /> {draft.coverUrl ? 'Changer' : 'Choisir une photo'}<input type="file" accept="image/*" onChange={chooseCover} /></label>
          {draft.coverUrl && <button type="button" className="button button-sm button-light" onClick={() => update({ coverUrl: '', coverFile: null })}><FontAwesomeIcon icon={faTrash} /> Retirer</button>}
        </div>
        {draft.coverUrl && <label className="storefront-range">Cadrage vertical<input type="range" min="0" max="100" value={draft.coverPosition} onChange={event => update({ coverPosition: Number(event.target.value) })} /></label>}
        {coverError && <p className="form-error">{coverError}</p>}
      </section>

      <section className="storefront-editor-step">
        <h3><b>2</b> Textes</h3>
        <label>Titre<input value={draft.headline} maxLength={80} placeholder={shopName || 'Nom de la boutique'} onChange={event => update({ headline: event.target.value })} /></label>
        <label>Phrase d’accroche<textarea rows="2" value={draft.tagline} maxLength={180} placeholder="Ex. Des pagnes de qualité, livrés le jour même à Goma." onChange={event => update({ tagline: event.target.value })} /><small>{draft.tagline.length}/180</small></label>
        <label>Texte du bouton<input value={draft.ctaLabel} maxLength={30} placeholder="Voir les produits" onChange={event => update({ ctaLabel: event.target.value })} /></label>
        <label>Annonce en haut de la vitrine (facultatif)<input value={draft.announcement} maxLength={100} placeholder="Ex. Livraison gratuite ce week-end à Himbi" onChange={event => update({ announcement: event.target.value })} /></label>
      </section>

      <section className="storefront-editor-step">
        <h3><b>3</b> Couleur</h3>
        <div className="storefront-swatches" role="radiogroup" aria-label="Couleur de la vitrine">
          {STOREFRONT_THEMES.map(theme => <button key={theme.id} type="button" role="radio" aria-checked={draft.theme === theme.id} aria-label={theme.label} title={theme.label} className={draft.theme === theme.id ? 'is-active' : ''} style={{ '--swatch': theme.color }} onClick={() => update({ theme: theme.id })}>{draft.theme === theme.id && <FontAwesomeIcon icon={faCheck} />}</button>)}
        </div>
      </section>

      <section className="storefront-editor-step">
        <h3><b>4</b> Produits vedettes <small>{draft.featuredIds.length}/{MAX_FEATURED}</small></h3>
        {products.length
          ? <div className="storefront-featured-picker">{products.map(product => {
            const selected = draft.featuredIds.includes(product.id);
            return <button key={product.id} type="button" className={selected ? 'is-selected' : ''} aria-pressed={selected} disabled={!selected && draft.featuredIds.length >= MAX_FEATURED} onClick={() => toggleFeatured(product.id)}>
              {product.image ? <img src={product.image} alt="" loading="lazy" /> : <span className="storefront-featured-placeholder" />}
              <span>{product.name}</span>
              {selected && <i><FontAwesomeIcon icon={faCheck} /></i>}
            </button>;
          })}</div>
          : <p className="muted-text">Publiez d’abord des produits pour les mettre en avant.</p>}
        <small className="muted-text">Sans choix, vos produits les plus récents sont mis en avant.</small>
      </section>
    </div>

    <footer className="storefront-editor-foot">
      <button type="button" className="button button-outline" onClick={onCancel} disabled={saving}>Annuler</button>
      <button type="button" className="button button-primary" onClick={() => void onPublish(draft)} disabled={saving}>{saving ? 'Publication…' : 'Publier'}</button>
    </footer>
  </aside>;
}
