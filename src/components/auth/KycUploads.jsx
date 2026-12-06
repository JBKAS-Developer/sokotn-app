import { useEffect, useRef, useState } from 'react';

const DOCUMENTS = [
  { id: 'kycFront', label: 'Pièce d’identité — recto', hint: 'Carte nationale ou passeport' },
  { id: 'kycBack', label: 'Pièce d’identité — verso', hint: 'Verso de la carte, si applicable' },
  { id: 'kycSelfie', label: 'Selfie avec votre pièce', hint: 'Votre visage et la pièce doivent être lisibles' }
];

export default function KycUploads() {
  const [previews, setPreviews] = useState({});
  const previewUrls = useRef(new Set());

  useEffect(() => () => previewUrls.current.forEach(url => URL.revokeObjectURL(url)), []);

  function updatePreview(id, file) {
    setPreviews(current => {
      if (current[id]?.url) { URL.revokeObjectURL(current[id].url); previewUrls.current.delete(current[id].url); }
      if (!file) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return { ...current, [id]: { url, type: file.type } };
    });
  }

  return (
    <fieldset className="kyc-uploads">
      <legend>Vérification d’identité · obligatoire</legend>
      <p>Ajoutez les trois photos pour envoyer votre demande de vérification.</p>
      <div className="kyc-upload-grid">
        {DOCUMENTS.map(document => (
          <label className="kyc-upload" key={document.id}>
            <span className="kyc-preview">
              {previews[document.id]
                ? previews[document.id].type === 'application/pdf' ? <span className="kyc-file-preview">PDF</span> : <img src={previews[document.id].url} alt={`Aperçu : ${document.label}`} />
                : <span aria-hidden="true">+</span>}
            </span>
            <strong>{document.label}</strong>
            <small>{document.hint}</small>
            <input
              type="file"
              name={document.id}
              accept="image/jpeg,image/png,application/pdf"
              required
              onChange={event => updatePreview(document.id, event.target.files?.[0])}
            />
          </label>
        ))}
      </div>
      <small className="kyc-privacy-note">JPEG, PNG ou PDF · 10 Mo maximum par fichier. Les documents sont transmis de façon privée pour examen.</small>
    </fieldset>
  );
}
