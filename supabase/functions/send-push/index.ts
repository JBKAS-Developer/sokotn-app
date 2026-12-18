// SokoTN — envoi des notifications push (Web Push).
// Appelée par les triggers de la base à chaque nouveau message ou nouvelle notification.
// L'appel ne contient qu'un identifiant : tout le contenu est relu en base avec la clé
// de service, et chaque élément n'est envoyé qu'une fois (table push_deliveries).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE_MS = 5 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@sokotn.app';
if (publicKey && privateKey) webpush.setVapidDetails(subject, publicKey, privateKey);

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false }
});

type Payload = { userId: string; title: string; body: string; url: string; tag: string };

async function buildMessagePayload(id: string): Promise<Payload | null> {
  const { data: message } = await admin
    .from('messages')
    .select('id, conversation_id, sender_id, body, attachment_type, is_automated, created_at')
    .eq('id', id)
    .maybeSingle();
  if (!message || Date.now() - new Date(message.created_at).getTime() > MAX_AGE_MS) return null;
  const { data: conversation } = await admin
    .from('conversations')
    .select('id, customer_id, seller_id, shop_id, shops!conversations_shop_id_fkey(name)')
    .eq('id', message.conversation_id)
    .maybeSingle();
  if (!conversation) return null;
  const toSeller = message.sender_id === conversation.customer_id;
  const recipientId = toSeller ? conversation.seller_id : conversation.customer_id;
  const shop = Array.isArray(conversation.shops) ? conversation.shops[0] : conversation.shops;
  let senderName = shop?.name || 'Boutique';
  if (toSeller) {
    const { data: sender } = await admin.from('profiles').select('full_name').eq('id', message.sender_id).maybeSingle();
    senderName = sender?.full_name?.trim() || 'Un client';
  }
  const body = message.attachment_type === 'image'
    ? `📷 Photo${message.body ? ` · ${message.body}` : ''}`
    : message.attachment_type === 'audio'
      ? '🎤 Message vocal'
      : String(message.body || '').slice(0, 180);
  return {
    userId: recipientId,
    title: senderName,
    body,
    url: `/#/messages/${toSeller ? conversation.id : conversation.shop_id}`,
    tag: `conversation-${conversation.id}`
  };
}

async function buildNotificationPayload(id: string): Promise<Payload | null> {
  const { data: notification } = await admin
    .from('notifications')
    .select('id, user_id, title, body, link, created_at')
    .eq('id', id)
    .maybeSingle();
  if (!notification || Date.now() - new Date(notification.created_at).getTime() > MAX_AGE_MS) return null;
  return {
    userId: notification.user_id,
    title: notification.title || 'SokoTN',
    body: String(notification.body || '').slice(0, 180),
    url: `/#/notifications/${notification.id}`,
    tag: `notification-${notification.id}`
  };
}

Deno.serve(async request => {
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  if (!publicKey || !privateKey) return json({ error: 'Clés VAPID manquantes' }, 500);

  let input: { kind?: string; id?: string };
  try {
    input = await request.json();
  } catch {
    return json({ error: 'Requête invalide' }, 400);
  }
  const kind = input.kind === 'message' || input.kind === 'notification' ? input.kind : '';
  const id = typeof input.id === 'string' && UUID.test(input.id) ? input.id : '';
  if (!kind || !id) return json({ error: 'Requête invalide' }, 400);

  const payload = kind === 'message' ? await buildMessagePayload(id) : await buildNotificationPayload(id);
  if (!payload) return json({ skipped: true });

  // Anti-doublon : un même élément n'est jamais poussé deux fois.
  const { error: logError } = await admin.from('push_deliveries').insert({ kind, record_id: id });
  if (logError) return json({ skipped: true, reason: 'déjà envoyé' });

  const { data: subscriptions } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', payload.userId);

  let sent = 0;
  await Promise.all((subscriptions ?? []).map(async subscription => {
    try {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify({ title: payload.title, body: payload.body, url: payload.url, tag: payload.tag }),
        // urgency « high » : livrée tout de suite, même téléphone verrouillé ou en veille (mode Doze d'Android).
        { TTL: 60 * 60 * 24, urgency: 'high' }
      );
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // Abonnement expiré ou révoqué : on le retire.
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', subscription.id);
      else console.error('Envoi push impossible', status, (error as Error).message);
    }
  }));

  return json({ sent });
});
