// Conditions du badge « Certifiée » : le vendeur voit ce qu'il lui reste à remplir
// avant de pouvoir envoyer son dossier.
import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faCircleXmark, faLock } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';

export default function CertificationEligibility({ status, children }) {
  const [checks, setChecks] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!supabase || status === 'certified') return;
    let active = true;
    supabase.rpc('seller_certification_checks').then(({ data, error: issue }) => {
      if (!active) return;
      if (issue) setError(true); else setChecks(data || []);
    });
    return () => { active = false; };
  }, [status]);

  if (status === 'certified' || status === 'review') return children(status === 'review');
  if (error) return <p className="inline-alert">Les conditions du badge ne sont pas disponibles pour le moment.</p>;
  if (!checks) return <p className="muted-text" role="status">Vérification des conditions…</p>;

  const done = checks.filter(item => item.ok).length;
  const ready = done === checks.length;
  return <>
    <div className={`badge-eligibility${ready ? ' is-ready' : ''}`}>
      <header>
        <div><strong>{ready ? 'Votre boutique remplit toutes les conditions' : 'Conditions pour demander le badge'}</strong>
          <small>Le badge est réservé aux boutiques sérieuses et déjà reconnues par leurs clients. {done}/{checks.length} conditions remplies.</small></div>
        <span className="badge-eligibility-meter" aria-hidden="true"><i style={{ width: `${(done / checks.length) * 100}%` }} /></span>
      </header>
      <ul>{checks.map(item => <li key={item.id} className={item.ok ? 'is-ok' : ''}>
        <FontAwesomeIcon icon={item.ok ? faCircleCheck : faCircleXmark} />
        <span>{item.label}</span><small>{item.value}</small>
      </li>)}</ul>
      {!ready && <p className="badge-eligibility-lock"><FontAwesomeIcon icon={faLock} /> Le formulaire s’ouvrira dès que toutes les conditions seront remplies. Le badge peut ensuite être retiré en cas de litiges perdus.</p>}
    </div>
    {ready && children(false)}
  </>;
}
