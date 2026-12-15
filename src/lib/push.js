// Notifications push (Web Push) : abonnement de l'appareil et enregistrement côté Supabase.
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY
  || 'BHuU0geMXXJ48LwyR3EX3f6pyIPzzv3on4xI3A9VS_E_fn3NSuGnNf9sK8balwFHhzOKKi3yXjXoPYLdsWqONns';

export function isPushSupported() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window
    && window.isSecureContext;
}

function urlBase64ToUint8Array(value) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, character => character.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

// 'unsupported' | 'denied' | 'enabled' | 'disabled'
export async function getPushState() {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const existing = await navigator.serviceWorker.getRegistration('/sw.js');
  const subscription = await existing?.pushManager.getSubscription();
  return subscription && Notification.permission === 'granted' ? 'enabled' : 'disabled';
}

async function saveSubscription(supabase, subscription) {
  const json = subscription.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent
  });
  if (error) throw error;
}

export async function enablePush(supabase) {
  if (!isPushSupported()) throw new Error('Les notifications ne sont pas prises en charge sur cet appareil.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Autorisez les notifications dans les réglages du navigateur.');
  const worker = await registration();
  await navigator.serviceWorker.ready;
  const subscription = await worker.pushManager.getSubscription()
    || await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
  await saveSubscription(supabase, subscription);
  return 'enabled';
}

// Réassocie l'abonnement existant au compte connecté (après une connexion).
export async function refreshPushSubscription(supabase) {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  const existing = await navigator.serviceWorker.getRegistration('/sw.js');
  const subscription = await existing?.pushManager.getSubscription();
  if (subscription) await saveSubscription(supabase, subscription);
}

export async function disablePush(supabase) {
  const existing = await navigator.serviceWorker.getRegistration('/sw.js');
  const subscription = await existing?.pushManager.getSubscription();
  if (subscription) {
    await supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
  return 'disabled';
}
