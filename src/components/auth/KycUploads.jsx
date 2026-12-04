import { useEffect, useRef, useState } from 'react';

const DOCUMENTS = [
  { id: 'kycFront', label: 'Pièce d’identité — recto', hint: 'Carte nationale ou passeport' },
  { id: 'kycBack', label: 'Pièce d’identité — verso', hint: 'Verso de la carte, si applicable' },
  { id: 'kycSelfie', label: 'Selfie avec votre pièce', hint: 'Votre visage et la pièce doivent être lisibles' }
];

export default function KycUploads() {
  const [previews, setPreviews] = useState({});
  const previewUrls = useRef(new Set());

  useEffect(() => () => previewUrls.current.forEach(URL.revokeObjectURL), []);

  function updatePreview(id, file) {
    setPreviews(current => {
      if (current[id]) URL.revokeObjectURL(current[id]);
      if (!file) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return { ...current, [id]: url };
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
                ? <img src={previews[document.id]} alt={`Aperçu : ${document.label}`} />
                : <span aria-hidden="true">+</span>}
            </span>
            <strong>{document.label}</strong>
            <small>{document.hint}</small>
            <input
              type="file"
              name={document.id}
              accept="image/*"
              required
              onChange={event => updatePreview(document.id, event.target.files?.[0])}
            />
          </label>
        ))}
      </div>
      <small className="kyc-privacy-note">Démo uniquement : les fichiers restent dans cette page et ne sont ni envoyés ni enregistrés. La vérification réelle nécessitera un service sécurisé.</small>
    </fieldset>
  );
}