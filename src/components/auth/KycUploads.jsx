import { useEffect, useRef, useState } from 'react';

// Vérification adaptée à Goma : beaucoup de commerçants n'ont ni RCCM ni patente.
// On s'appuie sur une pièce d'identité courante, une preuve que l'activité existe,
// une adresse précise, un numéro Mobile Money et, si possible, une personne de référence.
export const ID_TYPES = [
  { id: 'voter_card', label: 'Carte d’électeur (CENI)' },
  { id: 'passport', label: 'Passeport' },
  { id: 'driving_licence', label: 'Permis de conduire' },
  { id: 'refugee_card', label: 'Carte de réfugié ou de déplacé (HCR)' },
  { id: 'service_card', label: 'Carte de service ou d’étudiant' },
  { id: 'loss_certificate', label: 'Attestation de perte de pièce (commune)' }
];

export const KYC_DOCUMENTS = [
  { id: 'kycFront', label: 'Pièce d’identité · recto', hint: 'Toute la carte, bien lisible', required: true },
  { id: 'kycBack', label: 'Pièce d’identité · verso', hint: 'Si la pièce a un verso', required: false },
  { id: 'kycSelfie', label: 'Selfie avec la pièce', hint: 'Votre visage et la pièce dans la même photo', required: true },
  { id: 'kycActivity', label: 'Photo de votre activité', hint: 'Boutique, étal au marché, dépôt ou stock, avec vous dessus si possible', required: true },
  { id: 'kycPermit', label: 'Patente, autorisation ou RCCM', hint: 'Facultatif · si vous en avez une', required: false },
  { id: 'kycResidence', label: 'Attestation de résidence', hint: 'Facultatif · signée par le chef de quartier ou d’avenue', required: false }
];

const COMMUNES = ['Goma', 'Karisimbi', 'Nyiragongo', 'Autre (préciser dans le quartier)'];
const OPERATORS = [['mpesa', 'M-Pesa (Vodacom)'], ['airtel', 'Airtel Money'], ['orange', 'Orange Money'], ['africell', 'Afrimoney']];

export default function KycUploads({ defaults = {} }) {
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

  return <div className="kyc-form">
    <fieldset className="kyc-section">
      <legend><span>1</span> Votre pièce d’identité</legend>
      <div className="form-grid">
        <label>Type de pièce<select name="idType" required defaultValue="voter_card">{ID_TYPES.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select></label>
        <label>Numéro de la pièce<input name="idNumber" required maxLength={60} placeholder="Numéro inscrit sur la pièce" /></label>
      </div>
    </fieldset>

    <fieldset className="kyc-section">
      <legend><span>2</span> Photos à envoyer</legend>
      <p>Prenez les photos à la lumière du jour, sans reflet. Les champs marqués d’une étoile sont obligatoires.</p>
      <div className="kyc-upload-grid">
        {KYC_DOCUMENTS.map(document => (
          <label className={`kyc-upload${document.required ? ' is-required' : ''}`} key={document.id}>
            <span className="kyc-preview">
              {previews[document.id]
                ? previews[document.id].type === 'application/pdf' ? <span className="kyc-file-preview">PDF</span> : <img src={previews[document.id].url} alt={`Aperçu : ${document.label}`} />
                : <span aria-hidden="true">+</span>}
            </span>
            <strong>{document.label}{document.required && <em aria-label="obligatoire"> *</em>}</strong>
            <small>{document.hint}</small>
            <input type="file" name={document.id} accept="image/jpeg,image/png,application/pdf" required={document.required}
              onChange={event => updatePreview(document.id, event.target.files?.[0])} />
          </label>
        ))}
      </div>
    </fieldset>

    <fieldset className="kyc-section">
      <legend><span>3</span> Où se trouve votre activité ?</legend>
      <div className="form-grid">
        <label>Commune<select name="commune" required defaultValue="">{[<option key="" value="" disabled>Choisir…</option>, ...COMMUNES.map(item => <option key={item} value={item}>{item}</option>)]}</select></label>
        <label>Quartier<input name="quartier" required maxLength={80} placeholder="Ex. : Himbi, Katindo, Majengo…" /></label>
        <label>Avenue et numéro<input name="avenue" maxLength={120} placeholder="Ex. : Av. du Lac n° 12" /></label>
        <label>Point de repère ou marché<input name="landmark" maxLength={120} placeholder="Ex. : en face de l’église, marché Virunga…" /></label>
      </div>
    </fieldset>

    <fieldset className="kyc-section">
      <legend><span>4</span> Votre numéro Mobile Money</legend>
      <p>Il servira à vous verser l’argent de vos ventes. Le nom du compte doit correspondre à votre pièce d’identité.</p>
      <div className="form-grid">
        <label>Opérateur<select name="momoOperator" required defaultValue="">{[<option key="" value="" disabled>Choisir…</option>, ...OPERATORS.map(([id, label]) => <option key={id} value={id}>{label}</option>)]}</select></label>
        <label>Numéro<input name="momoNumber" type="tel" required maxLength={20} defaultValue={defaults.phone || ''} placeholder="+243 …" /></label>
        <label className="form-grid-full">Nom enregistré sur ce compte<input name="momoName" required maxLength={80} defaultValue={defaults.name || ''} placeholder="Tel qu’il s’affiche lors d’un transfert" /></label>
      </div>
    </fieldset>

    <fieldset className="kyc-section">
      <legend><span>5</span> Une personne qui vous connaît <small>(facultatif)</small></legend>
      <p>Chef d’avenue, président du marché, fournisseur, pasteur… Nous pouvons l’appeler pour confirmer que vous exercez bien cette activité.</p>
      <div className="form-grid">
        <label>Nom<input name="referenceName" maxLength={80} /></label>
        <label>Téléphone<input name="referencePhone" type="tel" maxLength={20} placeholder="+243 …" /></label>
        <label className="form-grid-full">Lien avec vous<input name="referenceRelation" maxLength={80} placeholder="Ex. : président du marché de Birere" /></label>
      </div>
    </fieldset>
    <small className="kyc-privacy-note">JPEG, PNG ou PDF · 10 Mo maximum par fichier. Vos documents restent privés : seule l’équipe de vérification SokoTN peut les voir.</small>
  </div>;
}
