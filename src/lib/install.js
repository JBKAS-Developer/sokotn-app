// Installation de SokoTN sur l'écran d'accueil (application web installable).
import { useEffect, useState } from 'react';

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach(listener => listener());

if (typeof window !== 'undefined') {
  // Chrome / Edge / Android : la fenêtre d'installation est gardée pour notre bouton.
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
  // Service worker : page hors connexion et notifications.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
  }
}

export function isInstalledApp() {
  return typeof window !== 'undefined'
    && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
}

function isIos() {
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// 'installed' | 'prompt' (bouton natif disponible) | 'ios' | 'manual'
export function installMode() {
  if (isInstalledApp()) return 'installed';
  if (deferredPrompt) return 'prompt';
  if (isIos()) return 'ios';
  return 'manual';
}

export async function promptInstall() {
  if (!deferredPrompt) return 'unavailable';
  const event = deferredPrompt;
  try {
    await event.prompt();
  } catch {
    return 'error';
  }
  deferredPrompt = null;
  notify();
  const choice = await event.userChoice.catch(() => ({ outcome: 'dismissed' }));
  return choice.outcome;
}

export function useInstallMode() {
  const [mode, setMode] = useState(installMode);
  useEffect(() => {
    const update = () => setMode(installMode());
    listeners.add(update);
    const media = window.matchMedia?.('(display-mode: standalone)');
    media?.addEventListener?.('change', update);
    return () => { listeners.delete(update); media?.removeEventListener?.('change', update); };
  }, []);
  return mode;
}
