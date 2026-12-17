// SokoTN — envoi des e-mails transactionnels.
// Appelée par la base de données : décision KYC, annonce de l'équipe, alerte de sécurité.
// L'appel ne contient qu'un identifiant : tout le contenu est relu en base avec la
// clé de service, et chaque décision n'est envoyée qu'une seule fois
// (colonne certification_requests.decision_emailed_at).
//
// Configuration (secrets Supabase) — l'une des deux options :
//   • Gmail : SMTP_USER (adresse Gmail), SMTP_PASS (mot de passe d'application),
//             éventuellement SMTP_HOST (défaut smtp.gmail.com) et SMTP_PORT (défaut 465)
//   • Resend : RESEND_API_KEY et MAIL_FROM (adresse d'un domaine vérifié)
// Facultatif : MAIL_FROM_NAME, APP_URL (adresse du site, pour le bouton de l'e-mail).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] as string));
}

type Mail = { to: string; subject: string; text: string; html: string };

async function deliver(mail: Mail, smtp?: SMTPClient) {
  const fromName = Deno.env.get('MAIL_FROM_NAME') || 'SokoTN';
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (resendKey) {
    const from = Deno.env.get('MAIL_FROM');
    if (!from) throw new Error('MAIL_FROM manquant');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `${fromName} <${from}>`, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html })
    });
    if (!response.ok) throw new Error(`Resend ${response.status} : ${await response.text()}`);
    return;
  }
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  if (!user || !pass) throw new Error('NOT_CONFIGURED');
  if (smtp) {
    await smtp.send({ from: `${fromName} <${Deno.env.get('MAIL_FROM') || user}>`, to: mail.to, subject: mail.subject, content: mail.text, html: mail.html });
    return;
  }
  const client = new SMTPClient({
    connection: {
      hostname: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com',
      port: Number(Deno.env.get('SMTP_PORT') || 465),
      tls: true,
      auth: { username: user, password: pass }
    }
  });
  try {
    await client.send({ from: `${fromName} <${Deno.env.get('MAIL_FROM') || user}>`, to: mail.to, subject: mail.subject, content: mail.text, html: mail.html });
  } finally {
    await client.close();
  }
}

async function branding() {
  const { data } = await admin.from('app_settings').select('key, value').in('key', ['branding', 'support']);
  const values = Object.fromEntries((data ?? []).map(row => [row.key, row.value ?? {}]));
  return {
    appName: String(values.branding?.appName || 'SokoTN'),
    color: /^#[0-9a-f]{6}$/i.test(values.branding?.brandColor || '') ? values.branding.brandColor : '#d71f2b',
    logoUrl: String(values.branding?.logoUrl || ''),
    supportEmail: String(values.support?.email || ''),
    supportWhatsapp: String(values.support?.whatsapp || '')
  };
}

function layout(brand: Awaited<ReturnType<typeof branding>>, title: string, paragraphs: string[], highlight: string, button?: { label: string; url: string }, reason?: string) {
  const logo = brand.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.appName)}" style="max-height:40px;max-width:180px">`
    : `<strong style="font-size:22px;color:${brand.color}">${escapeHtml(brand.appName)}</strong>`;
  const contact = [brand.supportEmail && `e-mail : ${escapeHtml(brand.supportEmail)}`, brand.supportWhatsapp && `WhatsApp : ${escapeHtml(brand.supportWhatsapp)}`].filter(Boolean).join(' · ');
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f5f6f8;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#15171c">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e6e8ec">
      <tr><td style="padding:22px 28px;border-bottom:4px solid ${brand.color}">${logo}</td></tr>
      <tr><td style="padding:28px">
        <h1 style="margin:0 0 16px;font-size:21px">${escapeHtml(title)}</h1>
        ${paragraphs.map(text => `<p style="margin:0 0 14px;line-height:1.6;color:#353a45">${escapeHtml(text)}</p>`).join('')}
        ${highlight ? `<div style="margin:18px 0;padding:14px 16px;border-left:4px solid ${brand.color};background:#f8f9fb;border-radius:0 10px 10px 0;line-height:1.6">${escapeHtml(highlight)}</div>` : ''}
        ${button ? `<p style="margin:22px 0 6px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:${brand.color};color:#fff;text-decoration:none;font-weight:600">${escapeHtml(button.label)}</a></p>` : ''}
      </td></tr>
      <tr><td style="padding:18px 28px;background:#f8f9fb;color:#6b7280;font-size:12px;line-height:1.5">
        ${escapeHtml(brand.appName)} · Goma, RDC${contact ? `<br>Une question ? ${contact}` : ''}<br>${escapeHtml(reason || `Cet e-mail vous est envoyé car vous avez une boutique sur ${brand.appName}.`)}
      </td></tr>
    </table>
  </td></tr></table></body></html>`;
}

async function certificationMail(id: string): Promise<{ mail: Mail; release: () => Promise<void> } | null> {
  // Réservation : une décision n'est envoyée qu'une fois.
  const { data: request } = await admin
    .from('certification_requests')
    .update({ decision_emailed_at: new Date().toISOString() })
    .eq('id', id)
    .is('decision_emailed_at', null)
    .in('status', ['approved', 'rejected'])
    .select('id, shop_id, status, review_note')
    .maybeSingle();
  if (!request) return null;
  const release = async () => { await admin.from('certification_requests').update({ decision_emailed_at: null }).eq('id', id); };

  const { data: shop } = await admin.from('shops').select('name, owner_id').eq('id', request.shop_id).maybeSingle();
  if (!shop) { await release(); return null; }
  const { data: userResult } = await admin.auth.admin.getUserById(shop.owner_id);
  const email = userResult?.user?.email;
  if (!email) { await release(); return null; }
  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', shop.owner_id).maybeSingle();

  const brand = await branding();
  const firstName = String(profile?.full_name || '').trim().split(/\s+/)[0] || 'Bonjour';
  const appUrl = (Deno.env.get('APP_URL') || '').replace(/\/+$/, '');
  const button = appUrl ? { label: 'Ouvrir mon espace vendeur', url: `${appUrl}/#/compte` } : undefined;
  const approved = request.status === 'approved';
  const note = String(request.review_note || '').trim();

  const subject = approved
    ? `Votre boutique « ${shop.name} » est vérifiée ✔`
    : `Votre vérification KYC n’a pas été acceptée`;
  const title = approved ? 'Votre identité est vérifiée' : 'Votre vérification doit être complétée';
  const paragraphs = approved
    ? [`${firstName},`, `Bonne nouvelle : l’équipe ${brand.appName} a vérifié les documents envoyés pour votre boutique « ${shop.name} ».`, 'Le badge « Certifiée » apparaît désormais sur votre vitrine et sur vos produits. Il rassure vos clients et met votre boutique en avant.']
    : [`${firstName},`, `L’équipe ${brand.appName} a examiné votre demande de vérification pour la boutique « ${shop.name} », mais elle ne peut pas être acceptée pour le moment.`, 'Vous pouvez envoyer une nouvelle demande depuis votre espace vendeur (rubrique Certification), avec des documents lisibles et à jour.'];
  const highlight = note ? `${approved ? 'Message de l’équipe' : 'Motif du refus'} : ${note}` : '';
  const text = [title, '', ...paragraphs, highlight, button ? `${button.label} : ${button.url}` : '', '', `— L’équipe ${brand.appName}`].filter(line => line !== undefined).join('\n');
  return { mail: { to: email, subject, text, html: layout(brand, title, paragraphs, highlight, button) }, release };
}

// Alerte de sécurité (mot de passe, e-mail, double authentification) : une seule fois par événement.
const SECURITY_TEXT: Record<string, { subject: string; title: string; what: string }> = {
  password_changed: { subject: 'Votre mot de passe a été modifié', title: 'Mot de passe modifié', what: 'Le mot de passe de votre compte vient d’être modifié.' },
  email_changed: { subject: 'Votre adresse e-mail a été modifiée', title: 'Adresse e-mail modifiée', what: 'L’adresse e-mail de votre compte vient d’être modifiée.' },
  mfa_enabled: { subject: 'Double authentification activée', title: 'Double authentification activée', what: 'La double authentification vient d’être activée sur votre compte. Un code de votre application d’authentification sera demandé à chaque connexion.' },
  mfa_disabled: { subject: 'Double authentification désactivée', title: 'Double authentification désactivée', what: 'La double authentification vient d’être désactivée sur votre compte.' }
};

async function sendSecurity(id: string) {
  const { data: event } = await admin
    .from('security_events')
    .update({ emailed_at: new Date().toISOString() })
    .eq('id', id)
    .is('emailed_at', null)
    .select('id')
    .maybeSingle();
  if (!event) return json({ skipped: true });
  const release = async () => { await admin.from('security_events').update({ emailed_at: null }).eq('id', id); };
  const { data: rows } = await admin.rpc('security_event_email', { p_event: id });
  const row = (rows ?? [])[0] as { email: string; full_name: string; kind: string; created_at: string } | undefined;
  const copy = row && SECURITY_TEXT[row.kind];
  if (!row?.email || !copy) return json({ skipped: true });

  const brand = await branding();
  const firstName = String(row.full_name || '').trim().split(/\s+/)[0];
  const when = new Date(row.created_at).toLocaleString('fr-FR', { timeZone: 'Africa/Lubumbashi', dateStyle: 'long', timeStyle: 'short' });
  const appUrl = (Deno.env.get('APP_URL') || '').replace(/\/+$/, '');
  const button = appUrl ? { label: 'Ouvrir mon compte', url: `${appUrl}/#/compte` } : undefined;
  const paragraphs = [firstName ? `Bonjour ${firstName},` : 'Bonjour,', copy.what, `Date : ${when} (heure de Goma).`, 'Si c’est bien vous, il n’y a rien à faire.'];
  const highlight = 'Ce n’est pas vous ? Changez votre mot de passe tout de suite avec « Mot de passe oublié » et contactez le support : quelqu’un a peut-être accès à votre compte.';
  const text = [copy.title, '', ...paragraphs, highlight, button ? `${button.label} : ${button.url}` : '', '', `— L’équipe ${brand.appName}`].join('\n');
  try {
    await deliver({ to: row.email, subject: copy.subject, text, html: layout(brand, copy.title, paragraphs, highlight, button, `Alerte de sécurité envoyée automatiquement pour votre compte ${brand.appName}.`) });
    return json({ sent: true });
  } catch (error) {
    await release();
    const message = (error as Error).message;
    if (message === 'NOT_CONFIGURED') return json({ skipped: true, reason: 'Envoi d’e-mails non configuré' });
    console.error('Alerte de sécurité non envoyée', message);
    return json({ error: 'Envoi impossible' }, 502);
  }
}

// Annonce de l'équipe : un e-mail par destinataire, une seule fois par annonce.
async function sendBroadcast(id: string) {
  const { data: broadcast } = await admin
    .from('admin_broadcasts')
    .update({ email_status: 'sending' })
    .eq('id', id)
    .eq('email_status', 'queued')
    .select('id, title, body, link')
    .maybeSingle();
  if (!broadcast) return json({ skipped: true });
  const { data: recipients, error } = await admin.rpc('broadcast_email_recipients', { p_broadcast: id });
  if (error) {
    await admin.from('admin_broadcasts').update({ email_status: 'failed', finished_at: new Date().toISOString() }).eq('id', id);
    return json({ error: 'Destinataires introuvables' }, 500);
  }
  const brand = await branding();
  const appUrl = (Deno.env.get('APP_URL') || '').replace(/\/+$/, '');
  const link = String(broadcast.link || '');
  const url = link.startsWith('https://') ? link : appUrl ? `${appUrl}/${link || '#/'}` : '';
  const button = url ? { label: `Ouvrir ${brand.appName}`, url } : undefined;
  const paragraphs = String(broadcast.body || '').split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
  const reason = `Vous recevez cet e-mail car vous avez un compte sur ${brand.appName}.`;

  let smtp: SMTPClient | undefined;
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  if (!Deno.env.get('RESEND_API_KEY')) {
    if (!user || !pass) {
      await admin.from('admin_broadcasts').update({ email_status: 'not_configured', finished_at: new Date().toISOString() }).eq('id', id);
      return json({ skipped: true, reason: 'Envoi d’e-mails non configuré' });
    }
    smtp = new SMTPClient({ connection: { hostname: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com', port: Number(Deno.env.get('SMTP_PORT') || 465), tls: true, auth: { username: user, password: pass } } });
  }
  let sent = 0;
  let failed = 0;
  try {
    for (const recipient of (recipients ?? []) as { email: string; full_name: string }[]) {
      const firstName = String(recipient.full_name || '').trim().split(/\s+/)[0];
      const body = [firstName ? `Bonjour ${firstName},` : 'Bonjour,', ...paragraphs];
      const text = [broadcast.title, '', ...body, button ? `${button.label} : ${button.url}` : '', '', `— L’équipe ${brand.appName}`].join('\n');
      try {
        await deliver({ to: recipient.email, subject: broadcast.title, text, html: layout(brand, broadcast.title, body, '', button, reason) }, smtp);
        sent += 1;
      } catch (issue) {
        failed += 1;
        console.error('Annonce non envoyée', (issue as Error).message);
      }
      if ((sent + failed) % 10 === 0) await admin.from('admin_broadcasts').update({ emails_sent: sent, emails_failed: failed }).eq('id', id);
    }
  } finally {
    if (smtp) await smtp.close().catch(() => undefined);
  }
  await admin.from('admin_broadcasts').update({
    emails_sent: sent, emails_failed: failed, finished_at: new Date().toISOString(),
    email_status: failed === 0 ? 'sent' : sent === 0 ? 'failed' : 'partial'
  }).eq('id', id);
  return json({ sent, failed });
}

Deno.serve(async request => {
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  let input: { kind?: string; id?: string };
  try {
    input = await request.json();
  } catch {
    return json({ error: 'Requête invalide' }, 400);
  }
  const id = typeof input.id === 'string' && UUID.test(input.id) ? input.id : '';
  if (!id || !['certification', 'broadcast', 'security'].includes(String(input.kind))) return json({ error: 'Requête invalide' }, 400);
  if (input.kind === 'broadcast') return await sendBroadcast(id);
  if (input.kind === 'security') return await sendSecurity(id);

  const prepared = await certificationMail(id);
  if (!prepared) return json({ skipped: true });
  try {
    await deliver(prepared.mail);
    return json({ sent: true });
  } catch (error) {
    // Échec : on libère la réservation pour permettre un nouvel essai.
    await prepared.release();
    const message = (error as Error).message;
    if (message === 'NOT_CONFIGURED') return json({ skipped: true, reason: 'Envoi d’e-mails non configuré (SMTP_USER / SMTP_PASS)' });
    console.error('Envoi de l’e-mail impossible', message);
    return json({ error: 'Envoi impossible' }, 502);
  }
});
