// Sécurité des comptes : code reçu par e-mail, double authentification (2FA).
// Tout fonctionne avec des codes à saisir (et non des liens) pour marcher aussi bien
// sur le site que dans l'application installée sur le téléphone.
import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCopy, faLock, faMobileScreenButton, faRightFromBracket, faShieldHalved } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';

// Niveau de la session : « aal2 » quand le code 2FA a été saisi.
export function sessionAal(session) {
  try {
    const payload = session?.access_token?.split('.')[1];
    if (!payload) return 'aal1';
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return json.aal || 'aal1';
  } catch {
    return 'aal1';
  }
}

export function sessionNeedsMfa(session) {
  return Boolean(session?.user?.factors?.some(factor => factor.status === 'verified')) && sessionAal(session) !== 'aal2';
}

function friendlyError(error, fallback) {
  const text = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  if (/expired|invalid|otp|token|code/.test(text)) return 'Code incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.';
  if (/rate|too many|429/.test(text)) return 'Trop de tentatives. Patientez une minute avant de réessayer.';
  if (/network|fetch/.test(text)) return 'Connexion impossible. Vérifiez votre accès à Internet.';
  return fallback;
}

function CodeInput({ value, onChange, length = 6, autoFocus = true, id }) {
  return <input
    id={id}
    className="security-code-input"
    value={value}
    onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 8))}
    inputMode="numeric"
    autoComplete="one-time-code"
    pattern="[0-9]*"
    maxLength={8}
    placeholder={'•'.repeat(length)}
    autoFocus={autoFocus}
    aria-label="Code de vérification"
    required
  />;
}

// Code à 6 chiffres reçu par e-mail : confirmation d'inscription ou mot de passe oublié.
export function EmailCodeForm({ email, purpose, onVerified, onCancel, setNotice }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function verify(event) {
    event.preventDefault();
    if (code.length < 6) { setError('Saisissez les chiffres reçus par e-mail.'); return; }
    setBusy(true);
    setError('');
    const { data, error: verifyError } = await supabase.auth.verifyOtp({ email, token: code, type: purpose === 'recovery' ? 'recovery' : 'signup' });
    setBusy(false);
    if (verifyError) { setError(friendlyError(verifyError, 'La vérification a échoué. Réessayez.')); return; }
    onVerified?.(data.session);
  }

  async function resend() {
    setBusy(true);
    setError('');
    const { error: resendError } = purpose === 'recovery'
      ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      : await supabase.auth.resend({ type: 'signup', email });
    setBusy(false);
    if (resendError) { setError(friendlyError(resendError, 'Impossible de renvoyer le code pour le moment.')); return; }
    setCooldown(60);
    setNotice?.('Un nouveau code vient d’être envoyé.');
  }

  return <form className="account-form auth-form security-code-form" onSubmit={verify}>
    <div className="security-code-intro account-field-full">
      <span className="security-code-icon"><FontAwesomeIcon icon={faLock} /></span>
      <p>Nous avons envoyé un code à <strong>{email}</strong>. Saisissez-le ci-dessous. Pensez à regarder dans les courriers indésirables (spam).</p>
    </div>
    <label className="account-field-full" htmlFor="email-code">Code reçu par e-mail</label>
    <CodeInput id="email-code" value={code} onChange={setCode} />
    {error && <p className="security-error account-field-full" role="alert">{error}</p>}
    <button className="button button-primary auth-submit account-field-full" type="submit" disabled={busy}>{busy ? 'Vérification…' : purpose === 'recovery' ? 'Continuer' : 'Confirmer mon adresse'}</button>
    <div className="security-code-actions account-field-full">
      <button type="button" className="auth-vendor-link" onClick={resend} disabled={busy || cooldown > 0}>{cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : 'Renvoyer le code'}</button>
      <button type="button" className="auth-vendor-link" onClick={onCancel}>Retour</button>
    </div>
  </form>;
}

// Activation de la 2FA : application d'authentification (Google Authenticator, Microsoft Authenticator…).
export function TwoFactorSetup({ onDone, onCancel, setNotice }) {
  const [factor, setFactor] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBusy(true);
      // Nettoie une activation commencée mais jamais terminée.
      const { data: list } = await supabase.auth.mfa.listFactors();
      for (const item of (list?.all || []).filter(entry => entry.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: item.id });
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `SokoTN ${new Date().toISOString().slice(0, 16)}` });
      if (cancelled) return;
      setBusy(false);
      if (enrollError) { setError('Impossible de préparer la double authentification. Réessayez plus tard.'); return; }
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
    })();
    return () => { cancelled = true; };
  }, []);

  async function confirm(event) {
    event.preventDefault();
    if (!factor || code.length < 6) return;
    setBusy(true);
    setError('');
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (verifyError) { setError(friendlyError(verifyError, 'Le code n’a pas été accepté.')); return; }
    setNotice?.('Double authentification activée.');
    onDone?.();
  }

  async function copySecret() {
    try { await navigator.clipboard.writeText(factor.secret); setNotice?.('Clé copiée.'); } catch { /* copie manuelle */ }
  }

  return <form className="two-factor-setup" onSubmit={confirm}>
    <ol>
      <li>Installez une application d’authentification gratuite sur votre téléphone : <strong>Google Authenticator</strong> ou <strong>Microsoft Authenticator</strong>.</li>
      <li>Ajoutez SokoTN dans l’application :
        {!factor && !error && <p className="muted-text">Préparation…</p>}
        {factor && <div className="two-factor-keys">
          <img src={factor.qr} alt="QR code à scanner avec l’application d’authentification" width="168" height="168" />
          <div>
            <a className="button button-outline button-sm" href={factor.uri}><FontAwesomeIcon icon={faMobileScreenButton} /> Ouvrir l’application</a>
            <small>Sur ce téléphone, touchez « Ouvrir l’application ». Sur un ordinateur, scannez le QR code. Ou saisissez cette clé :</small>
            <button type="button" className="two-factor-secret" onClick={copySecret} title="Copier la clé"><code>{factor.secret.match(/.{1,4}/g)?.join(' ')}</code><FontAwesomeIcon icon={faCopy} /></button>
          </div>
        </div>}
      </li>
      <li>Saisissez le code à 6 chiffres affiché par l’application :
        <CodeInput id="totp-setup-code" value={code} onChange={setCode} autoFocus={false} />
      </li>
    </ol>
    {error && <p className="security-error" role="alert">{error}</p>}
    <div className="two-factor-actions">
      <button className="button button-primary" type="submit" disabled={busy || !factor || code.length < 6}>{busy ? 'Vérification…' : 'Activer'}</button>
      {onCancel && <button className="button button-outline" type="button" onClick={async () => { if (factor) await supabase.auth.mfa.unenroll({ factorId: factor.id }); onCancel(); }}>Annuler</button>}
    </div>
  </form>;
}

// Carte « Double authentification » dans Paramètres.
export function TwoFactorCard({ setNotice, isAdmin }) {
  const [factors, setFactors] = useState(null);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors((data?.all || []).filter(factor => factor.status === 'verified'));
  }
  useEffect(() => { void load(); }, []);

  async function disable() {
    if (isAdmin) { setNotice('La double authentification est obligatoire pour l’équipe d’administration.'); return; }
    if (!window.confirm('Désactiver la double authentification ? Votre compte sera moins protégé.')) return;
    setBusy(true);
    for (const factor of factors) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) { setBusy(false); setNotice('Impossible de désactiver la double authentification. Reconnectez-vous puis réessayez.'); return; }
    }
    await supabase.auth.refreshSession();
    setBusy(false);
    setNotice('Double authentification désactivée.');
    void load();
  }

  async function signOutOthers() {
    if (!window.confirm('Déconnecter tous vos autres appareils (téléphones, ordinateurs) ?')) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    setBusy(false);
    setNotice(error ? 'Impossible de déconnecter les autres appareils pour le moment.' : 'Vos autres appareils ont été déconnectés.');
  }

  const enabled = factors?.length > 0;
  return <section className="card two-factor-card">
    <h2><FontAwesomeIcon icon={faShieldHalved} /> Double authentification</h2>
    {factors === null ? <p className="muted-text">Chargement…</p> : setup
      ? <TwoFactorSetup setNotice={setNotice} onCancel={() => setSetup(false)} onDone={() => { setSetup(false); void load(); }} />
      : <>
        <p className={`two-factor-status ${enabled ? 'is-on' : ''}`}><strong>{enabled ? 'Activée' : 'Désactivée'}</strong> · {enabled ? 'un code de votre application vous est demandé à chaque connexion.' : 'ajoutez un code demandé à chaque connexion : même avec votre mot de passe, personne ne pourra entrer sans votre téléphone.'}</p>
        {isAdmin && !enabled && <p className="security-error">Obligatoire pour accéder à l’administration.</p>}
        <div className="two-factor-actions">
          {enabled
            ? !isAdmin && <button className="button button-outline danger-text" type="button" onClick={disable} disabled={busy}>Désactiver</button>
            : <button className="button button-primary" type="button" onClick={() => setSetup(true)}>Activer la double authentification</button>}
          <button className="button button-outline" type="button" onClick={signOutOthers} disabled={busy}><FontAwesomeIcon icon={faRightFromBracket} /> Déconnecter mes autres appareils</button>
        </div>
      </>}
  </section>;
}

// Écran affiché après le mot de passe quand la 2FA est active.
export function MfaChallengeScreen({ onSignOut }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function verify(event) {
    event.preventDefault();
    if (code.length < 6) return;
    setBusy(true);
    setError('');
    const { data } = await supabase.auth.mfa.listFactors();
    const factor = (data?.totp || []).find(item => item.status === 'verified');
    if (!factor) { setBusy(false); setError('Aucune application d’authentification n’est liée à ce compte. Contactez le support.'); return; }
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (verifyError) { setError(friendlyError(verifyError, 'Le code n’a pas été accepté.')); setCode(''); }
  }

  return <div className="page-container mfa-gate">
    <form className="mfa-gate-card" onSubmit={verify}>
      <span className="security-code-icon"><FontAwesomeIcon icon={faShieldHalved} /></span>
      <h1>Vérification en deux étapes</h1>
      <p>Ouvrez votre application d’authentification et saisissez le code à 6 chiffres affiché pour SokoTN.</p>
      <CodeInput id="mfa-code" value={code} onChange={setCode} />
      {error && <p className="security-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={busy || code.length < 6}>{busy ? 'Vérification…' : 'Valider'}</button>
      <button className="auth-vendor-link" type="button" onClick={onSignOut}>Se déconnecter</button>
      <small className="muted-text">Téléphone perdu ? Contactez le support SokoTN pour récupérer l’accès à votre compte après vérification de votre identité.</small>
    </form>
  </div>;
}
