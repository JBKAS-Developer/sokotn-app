import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faImage, faStar } from '@fortawesome/free-solid-svg-icons';

const MAX_FILES = 4;
const MAX_SIZE = 5 * 1024 * 1024;

export default function ProductImagePicker({ files, onChange, primaryIndex, onPrimaryChange }) {
  const [previews, setPreviews] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(URL.revokeObjectURL);
  }, [files]);

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []);
    const invalid = incoming.find(file => !file.type.startsWith('image/') || file.size > MAX_SIZE);
    if (invalid) {
      setError(invalid.type.startsWith('image/') ? 'Chaque photo doit faire moins de 5 Mo.' : 'Choisissez uniquement des images.');
      return;
    }
    const next = [...files, ...incoming].slice(0, MAX_FILES);
    onChange(next);
    if (incoming.length + files.length > MAX_FILES) setError(`Maximum ${MAX_FILES} photos. Les premières ont été conservées.`);
    else setError('');
    if (primaryIndex >= next.length) onPrimaryChange(0);
  }

  return (
    <div className="seller-image-picker">
      <label className="product-image-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); addFiles(event.dataTransfer.files); }}>
        <FontAwesomeIcon icon={faImage} />
        <strong>Ajouter des photos</strong>
        <small>Glissez-déposez ou sélectionnez jusqu’à 4 images · 5 Mo chacune</small>
        <input type="file" accept="image/*" multiple onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
      </label>
      {previews.length > 0 && <div className="product-image-previews">{previews.map((preview, index) => <button type="button" className={index === primaryIndex ? 'selected' : ''} key={preview} onClick={() => onPrimaryChange(index)} aria-label={`Utiliser la photo ${index + 1} comme image principale`}><img src={preview} alt={`Aperçu produit ${index + 1}`} /><span><FontAwesomeIcon icon={faStar} /> {index === primaryIndex ? 'Principale' : 'Choisir'}</span><span className="product-image-remove" onClick={event => { event.stopPropagation(); const next = files.filter((_, fileIndex) => fileIndex !== index); onChange(next); onPrimaryChange(Math.max(0, Math.min(primaryIndex, next.length - 1))); }}>×</span></button>)}</div>}
      {error && <small className="form-error" role="status">{error}</small>}
    </div>
  );
}
