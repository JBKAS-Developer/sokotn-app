// Bouton, bandeau et guide « Installer l'application ».
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowUpFromBracket, faBell, faCircleCheck, faEllipsisVertical, faMobileScreenButton, faSquarePlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { promptInstall, useInstallMode } from '../lib/install.js';
import { enablePush, getPushState, isPushSupported } from '../lib/push.js';
import { supabase } from '../lib/supabase.js';
import { useApp } from '../app/AppContext.js';

const BANNER_KEY = 'sokotn.installBannerHidden';

function InstallGuide({ mode, onClose }) {
  return <div className="install-guide-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="install-guide" role="dialog" aria-modal="true" aria-labelledby="install-guide-title">
      <button className="icon-button install-guide-close" type="button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
      <img src="/sokotn-icon-192.png" alt="" width="64" height="64" />
      <h2 id="install-guide-title">Installer SokoTN</h2>
      <p>Ajoutez SokoTN à votre écran d’accueil : il s’ouvre comme une application, en plein écran, sans passer par un magasin d’applications.</p>
      {mode === 'ios' ? <ol>
        <li><span><FontAwesomeIcon icon={faArrowUpFromBracket} /></span><p>Dans <strong>Safari</strong>, touchez le bouton <strong>Partager</strong> en bas de l’écran.</p></li>
        <li><span><FontAwesomeIcon icon={faSquarePlus} /></span><p>Choisissez <strong>« Sur l’écran d’accueil »</strong>.</p></li>
        <li><span><FontAwesomeIcon icon={faCircleCheck} /></span><p>Touchez <strong>Ajouter</strong> : l’icône SokoTN apparaît sur votre écran.</p></li>
      </ol> : <ol>
        <li><span><FontAwesomeIcon icon={faEllipsisVertical} /></span><p>Ouvrez le site dans <strong>Chrome</strong> et touchez le menu <strong>⋮</strong> en haut à droite.</p></li>
        <li><span><FontAwesomeIcon icon={faSquarePlus} /></span><p>Choisissez <strong>« Installer l’application »</strong> ou <strong>« Ajouter à l’écran d’accueil »</strong>.</p></li>
        <li><span><FontAwesomeIcon icon={faCircleCheck} /></span><p>Confirmez : l’icône SokoTN apparaît sur votre écran.</p></li>
      </ol>}
      <button className="button button-primary" type="button" onClick={onClose}>J’ai compris</button>
    </section>
  </div>;
}

function useInstallAction() {
  const mode = useInstallMode();
  const [guide, setGuide] = useState(false);
  async function install() {
    if (mode === 'prompt') {
      const result = await promptInstall();
      if (result === 'accepted' || result === 'dismissed') return;
    }
    setGuide(true);
  }
  const dialog = guide ? <InstallGuide mode={mode === 'ios' ? 'ios' : 'android'} onClose={() => setGuide(false)} /> : null;
  return { mode, install, dialog };
}

// Ligne « Installer l'application » (paramètres du compte, pied de page…).
export function InstallButton({ className = 'button button-outline', label = 'Installer l’application' }) {
  const { mode, install, dialog } = useInstallAction();
  if (mode === 'installed') return null;
  return <>
    <button className={className} type="button" onClick={install}><FontAwesomeIcon icon={faMobileScreenButton} /> {label}</button>
    {dialog}
  </>;
}

// Bandeau discret sur l'accueil, sur téléphone uniquement, que l'on peut fermer.
export function InstallBanner() {
  const { mode, install, dialog } = useInstallAction();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(BANNER_KEY) === '1'; } catch { return false; } });
  if (mode === 'installed' || hidden) return dialog;
  const close = () => { setHidden(true); try { localStorage.setItem(BANNER_KEY, '1'); } catch { /* stockage indisponible */ } };
  return <>
    <aside className="install-banner" aria-label="Installer l’application">
      <img src="/sokotn-icon-192.png" alt="" width="44" height="44" />
      <div><strong>SokoTN sur votre téléphone</strong><small>Gratuit, léger, sans magasin d’applications.</small></div>
      <button className="button button-primary button-sm" type="button" onClick={install}>Installer</button>
      <button className="install-banner-close" type="button" aria-label="Ne plus afficher" onClick={close}><FontAwesomeIcon icon={faXmark} /></button>
    </aside>
    {dialog}
  </>;
}

// Bandeau « Activer les notifications » : pour les recevoir même téléphone verrouillé.
const PUSH_BANNER_KEY = 'sokotn.pushBannerHiddenAt';
const PUSH_BANNER_PAUSE = 7 * 24 * 60 * 60 * 1000;

export function usePushBanner() {
  const { profile, pushState, setPushState, pushPermissionBusy, setPushPermissionBusy, setNotice } = useApp();
  const { mode, install, dialog } = useInstallAction();
  const [hidden, setHidden] = useState(() => {
    try { return Date.now() - Number(localStorage.getItem(PUSH_BANNER_KEY) || 0) < PUSH_BANNER_PAUSE; } catch { return false; }
  });
  const needsInstall = mode === 'ios' && !isPushSupported();
  const visible = Boolean(profile) && !hidden && pushState !== 'enabled' && pushState !== 'denied'
    && (needsInstall || (pushState !== 'unsupported' && isPushSupported()));

  async function enable() {
    if (needsInstall) { install(); return; }
    setPushPermissionBusy(true);
    try {
      setPushState(await enablePush(supabase));
      setNotice('Notifications activées : vous les recevrez même téléphone verrouillé.');
    } catch (error) {
      setPushState(await getPushState().catch(() => 'disabled'));
      setNotice(error.message || 'Activation impossible.');
    } finally {
      setPushPermissionBusy(false);
    }
  }
  const close = () => { setHidden(true); try { localStorage.setItem(PUSH_BANNER_KEY, String(Date.now())); } catch { /* stockage indisponible */ } };

  const element = visible ? <aside className="install-banner push-banner" aria-label="Activer les notifications">
    <span className="push-banner-icon"><FontAwesomeIcon icon={faBell} /></span>
    <div>
      <strong>{needsInstall ? 'Recevez les notifications sur iPhone' : 'Ne manquez aucune commande ni message'}</strong>
      <small>{needsInstall ? 'Ajoutez d’abord SokoTN à l’écran d’accueil, puis activez les notifications.' : 'Activez les notifications : elles arrivent même téléphone verrouillé.'}</small>
    </div>
    <button className="button button-primary button-sm" type="button" disabled={pushPermissionBusy} onClick={enable}>{needsInstall ? 'Comment faire' : 'Activer'}</button>
    <button className="install-banner-close" type="button" aria-label="Plus tard" onClick={close}><FontAwesomeIcon icon={faXmark} /></button>
  </aside> : null;
  return { visible, element: <>{element}{dialog}</> };
}

export function PushBanner() {
  return usePushBanner().element;
}

// Accueil : un seul bandeau à la fois (notifications d'abord, sinon installation).
export function HomePhoneBanner() {
  const push = usePushBanner();
  return push.visible ? push.element : <InstallBanner />;
}
