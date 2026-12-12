import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faCamera, faImage, faVideo, faWandMagicSparkles, faXmark } from '@fortawesome/free-solid-svg-icons';

const STORY_FILTERS = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'bright', label: 'Éclatant', css: 'saturate(1.3) contrast(1.05)' },
  { id: 'warm', label: 'Chaleureux', css: 'sepia(.22) saturate(1.2)' },
  { id: 'mono', label: 'Noir et blanc', css: 'grayscale(1)' }
];

function isSupportedMedia(file) {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    ? file.size <= 8 * 1024 * 1024
    : ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) && file.size <= 30 * 1024 * 1024;
}

export default function StoryComposer({ products, onPublish, onClose, busy = false }) {
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [productId, setProductId] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [priceCurrency, setPriceCurrency] = useState('FC');
  const [filter, setFilter] = useState('none');
  const [scale, setScale] = useState(1);
  const [positionX, setPositionX] = useState(50);
  const [positionY, setPositionY] = useState(50);
  const [previewError, setPreviewError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');

  const selectedFilter = STORY_FILTERS.find(item => item.id === filter) || STORY_FILTERS[0];
  const previewStyle = {
    filter: selectedFilter.css,
    objectPosition: `${positionX}% ${positionY}%`,
    transform: `scale(${scale})`
  };

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(event) {
    const nextFile = event.target.files?.[0] || null;
    setPreviewError('');
    if (nextFile && !isSupportedMedia(nextFile)) {
      setFile(null);
      setPreviewError('Choisissez une image de moins de 8 Mo ou une vidéo MP4, WebM ou MOV de moins de 30 Mo.');
      event.target.value = '';
      return;
    }
    setFile(nextFile);
  }

  function chooseProduct(event) {
    const nextId = event.target.value;
    const product = products.find(item => item.id === nextId);
    setProductId(nextId);
    if (product) {
      setPriceAmount(String(product.price || ''));
      setPriceCurrency('FC');
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!file) {
      setPreviewError('Ajoutez une photo ou une vidéo pour continuer.');
      return;
    }
    await onPublish({
      file,
      text: caption.trim(),
      productId,
      priceAmount: priceAmount === '' ? null : Number(priceAmount),
      priceCurrency,
      filter,
      scale,
      positionX,
      positionY
    });
  }

  return <div className="story-composer-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget && !busy) onClose();
  }}>
    <section className="story-composer" role="dialog" aria-modal="true" aria-labelledby="story-composer-title">
      <header className="story-composer-header">
        <button className="story-composer-back" type="button" aria-label="Fermer la préparation" onClick={onClose} disabled={busy}><FontAwesomeIcon icon={faArrowLeft} /></button>
        <div><p className="eyebrow">Nouvelle story</p><h2 id="story-composer-title">Préparez votre publication</h2></div>
        <button className="story-composer-close" type="button" aria-label="Fermer" onClick={onClose} disabled={busy}><FontAwesomeIcon icon={faXmark} /></button>
      </header>
      <form className="story-composer-form" onSubmit={submit}>
        <div className="story-editor-grid">
          <div className="story-editor-preview-wrap">
            {file && previewUrl
              ? <div className="story-editor-preview">
                {file.type.startsWith('video/')
                  ? <video key={previewUrl} src={previewUrl} muted autoPlay loop playsInline style={previewStyle} aria-label="Aperçu de la vidéo" />
                  : <img src={previewUrl} alt="Aperçu de la photo" style={previewStyle} />}
                {caption && <span className="story-editor-caption">{caption}</span>}
                {priceAmount && <span className="story-editor-price">{priceCurrency === 'USD' ? '$' : ''}{Number(priceAmount).toLocaleString('fr-FR')}{priceCurrency === 'FC' ? ' FC' : ''}</span>}
              </div>
              : <label className="story-editor-empty"><span><FontAwesomeIcon icon={faCamera} /></span><strong>Ajoutez un média</strong><small>Photo ou vidéo verticale</small><input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" onChange={chooseFile} /></label>}
            {file && <label className="story-replace-media"><FontAwesomeIcon icon={file.type.startsWith('video/') ? faVideo : faImage} /> Changer de média<input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" onChange={chooseFile} /></label>}
          </div>
          <div className="story-editor-controls">
            <section className="story-editor-section"><h3><FontAwesomeIcon icon={faWandMagicSparkles} /> Retouche rapide</h3>
              <div className="story-filter-options" aria-label="Filtres visuels">{STORY_FILTERS.map(item => <button className={filter === item.id ? 'active' : ''} type="button" key={item.id} onClick={() => setFilter(item.id)}><span className={`story-filter-swatch ${item.id}`} />{item.label}</button>)}</div>
              <label className="story-range-field">Recadrage léger <span>{Math.round(scale * 100)}%</span><input type="range" min="1" max="1.8" step="0.05" value={scale} onChange={event => setScale(Number(event.target.value))} /></label>
              <label className="story-range-field">Position horizontale <span>{positionX}%</span><input type="range" min="0" max="100" value={positionX} onChange={event => setPositionX(Number(event.target.value))} /></label>
              <label className="story-range-field">Position verticale <span>{positionY}%</span><input type="range" min="0" max="100" value={positionY} onChange={event => setPositionY(Number(event.target.value))} /></label>
            </section>
            <label className="story-editor-label">Texte ou légende
              <textarea rows="3" maxLength="120" value={caption} onChange={event => setCaption(event.target.value)} placeholder="Présentez votre nouveauté…" />
              <small>{caption.length}/120 caractères</small>
            </label>
            <label className="story-editor-label">Produit associé
              <select value={productId} onChange={chooseProduct}><option value="">Aucun produit</option>{products.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
            </label>
            <div className="story-price-fields">
              <label className="story-editor-label">Prix (facultatif)<input type="number" min="0" step="0.01" value={priceAmount} onChange={event => setPriceAmount(event.target.value)} placeholder="Ex. 25000" /></label>
              <label className="story-editor-label">Devise<select value={priceCurrency} onChange={event => setPriceCurrency(event.target.value)}><option value="FC">Franc congolais (FC)</option><option value="USD">Dollar ($)</option></select></label>
            </div>
            {previewError && <p className="story-editor-error" role="alert">{previewError}</p>}
            <button className="button button-primary story-publish-button" type="submit" disabled={busy || !file}><FontAwesomeIcon icon={faWandMagicSparkles} />{busy ? 'Publication…' : 'Publier la story'}</button>
            <small className="story-editor-expiry">Votre story sera visible pendant 24 heures.</small>
          </div>
        </div>
      </form>
    </section>
  </div>;
}
