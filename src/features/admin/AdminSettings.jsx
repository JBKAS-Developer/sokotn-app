import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faImage, faRotateLeft } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { supabase } from '../../lib/supabase.js';
import { AUDIT_LABELS, DEFAULT_SETTINGS, mergeSettings, timeAgo } from './adminConfig.js';
import { fullDate } from '../../lib/dates.js';
import { Avatar, DataTable, Facts, Modal, SectionHeader, StateBlock, rpc, useConfirm } from './adminKit.jsx';
import defaultLogo from '../../assets/sokotn-logo.png';

export default function AdminSettings({ section }) {
  return section === 'audit' ? <AuditLog /> : <SettingsForm />;
}

const COLORS = ['#d71f2b', '#e4572e', '#f59e0b', '#16a34a', '#0d9488', '#2563eb', '#7c3aed', '#db2777', '#111827'];

function SettingsForm() {
  const { adminAccess, profile, setNotice, setAppSettings } = useApp();
  const [settings, setSettings] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dialog, confirm] = useConfirm();

  useEffect(() => {
    let active = true;
    supabase.from('app_settings').select('key, value').then(({ data, error: issue }) => {
      if (!active) return;
      if (issue) { setError(issue.message); return; }
      const merged = mergeSettings(data);
      setSettings(merged);
      setSaved(merged);
    });
    return () => { active = false; };
  }, []);

  if (!settings) return <><SectionHeader title="Paramètres de l’application" /><StateBlock loading={!error} error={error ? 'Les paramètres seront disponibles après la mise à jour du serveur (migration admin).' : ''} /></>;

  const set = (group, key, value) => setSettings(current => ({ ...current, [group]: { ...current[group], [key]: value } }));
  const changedKeys = Object.keys(DEFAULT_SETTINGS).filter(key => JSON.stringify(settings[key]) !== JSON.stringify(saved[key]));

  async function uploadLogo(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setNotice('Choisissez une image (PNG, JPG, SVG ou WebP).'); return; }
    if (file.size > 2 * 1024 * 1024) { setNotice('Le logo doit peser moins de 2 Mo.'); return; }
    setUploading(true);
    try {
      const extension = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
      const path = `${profile.id}/branding/logo-${crypto.randomUUID()}.${extension}`;
      const { error: issue } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false });
      if (issue) throw issue;
      const { data } = supabase.storage.from('product-images').getPublicUrl(path);
      set('branding', 'logoUrl', data.publicUrl);
    } catch (issue) {
      setNotice(issue.message || 'Le logo n’a pas pu être envoyé.');
    } finally { setUploading(false); }
  }

  async function save(event) {
    event.preventDefault();
    if (!changedKeys.length) return;
    if (changedKeys.includes('maintenance') && settings.maintenance.enabled && !saved.maintenance.enabled) {
      const ok = await confirm({ title: 'Activer le mode maintenance ?', message: 'Les clients et vendeurs verront un message d’attente et ne pourront plus utiliser SokoTN. Les membres de l’équipe gardent l’accès.', confirmLabel: 'Activer la maintenance', danger: true });
      if (ok === null) return;
    }
    if (changedKeys.includes('signups') && (!settings.signups.clients || !settings.signups.sellers)) {
      const ok = await confirm({ title: 'Fermer des inscriptions ?', message: 'Les nouvelles personnes ne pourront plus créer ce type de compte jusqu’à leur réouverture.', confirmLabel: 'Confirmer' });
      if (ok === null) return;
    }
    setBusy(true);
    try {
      await rpc('admin_update_settings', { p_values: Object.fromEntries(changedKeys.map(key => [key, settings[key]])) });
      setSaved(settings);
      setAppSettings(current => ({ ...current, ...Object.fromEntries(changedKeys.filter(key => !['signups', 'moderation'].includes(key)).map(key => [key, settings[key]])) }));
      setNotice('Paramètres enregistrés : les utilisateurs voient les changements immédiatement.');
    } catch (issue) { setNotice(issue.message); } finally { setBusy(false); }
  }

  const { branding, announcement, support, maintenance, seo, signups, moderation, delivery, certification } = settings;
  const setNumber = (group, key) => event => set(group, key, Number(event.target.value));
  return <form className="admin-settings" onSubmit={save}>
    {dialog}
    <SectionHeader title="Paramètres de l’application" description="Ce que voient les utilisateurs (nom, logo, couleur, annonces, contacts) et les réglages cachés (inscriptions, modération, maintenance)." />

    <fieldset className="admin-card admin-fieldset">
      <legend>Identité visuelle</legend>
      <div className="admin-brand-preview" style={{ '--preview': branding.brandColor }}>
        <img src={branding.logoUrl || defaultLogo} alt="Logo actuel" />
        <div><strong>{branding.appName || 'SokoTN'}</strong><small>{branding.tagline}</small></div>
        <span className="admin-brand-button">Commander</span>
      </div>
      <div className="admin-form-grid">
        <label>Nom de l’application<input value={branding.appName} maxLength={40} required onChange={event => set('branding', 'appName', event.target.value)} /></label>
        <label>Slogan<input value={branding.tagline} maxLength={80} onChange={event => set('branding', 'tagline', event.target.value)} /></label>
      </div>
      <div className="admin-logo-row">
        <label className="button button-outline button-sm admin-file"><FontAwesomeIcon icon={faImage} /> {uploading ? 'Envoi…' : 'Changer le logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={uploading} onChange={event => { void uploadLogo(event.target.files?.[0]); event.target.value = ''; }} /></label>
        {branding.logoUrl && <button className="button button-ghost button-sm" type="button" onClick={() => set('branding', 'logoUrl', '')}><FontAwesomeIcon icon={faRotateLeft} /> Logo d’origine</button>}
        <small>PNG transparent conseillé, format horizontal, 2 Mo maximum.</small>
      </div>
      <div className="admin-colors" role="radiogroup" aria-label="Couleur principale">
        {COLORS.map(color => <button key={color} type="button" role="radio" aria-checked={branding.brandColor === color} aria-label={color} style={{ background: color }} className={branding.brandColor === color ? 'is-active' : ''} onClick={() => set('branding', 'brandColor', color)} />)}
        <label className="admin-color-custom">Autre<input type="color" value={branding.brandColor} onChange={event => set('branding', 'brandColor', event.target.value)} /></label>
      </div>
    </fieldset>

    <fieldset className="admin-card admin-fieldset">
      <legend>Bandeau d’annonce</legend>
      <label className="admin-switch"><input type="checkbox" checked={announcement.enabled} onChange={event => set('announcement', 'enabled', event.target.checked)} /> Afficher un bandeau en haut de toutes les pages</label>
      <div className="admin-form-grid">
        <label>Texte<input value={announcement.text} maxLength={160} onChange={event => set('announcement', 'text', event.target.value)} placeholder="Ex. : Livraison gratuite à Goma ce samedi !" /></label>
        <label>Lien (facultatif)<input value={announcement.link} maxLength={300} onChange={event => set('announcement', 'link', event.target.value)} placeholder="#/catalogue ou https://…" /></label>
      </div>
    </fieldset>

    <fieldset className="admin-card admin-fieldset">
      <legend>Contacts du service client</legend>
      <div className="admin-form-grid three">
        <label>E-mail<input type="email" value={support.email} onChange={event => set('support', 'email', event.target.value)} /></label>
        <label>Téléphone<input value={support.phone} onChange={event => set('support', 'phone', event.target.value)} placeholder="+243 …" /></label>
        <label>WhatsApp<input value={support.whatsapp} onChange={event => set('support', 'whatsapp', event.target.value)} placeholder="+243 …" /></label>
      </div>
      <label>Description pour Google et le partage de liens<textarea rows={2} maxLength={300} value={seo.description} onChange={event => set('seo', 'description', event.target.value)} /></label>
    </fieldset>

    <fieldset className="admin-card admin-fieldset">
      <legend>Livraison</legend>
      <label className="admin-inline-number">Frais de livraison par commande, partout à Goma<input type="number" min={0} max={100000} step={100} value={delivery.feeFc} onChange={setNumber('delivery', 'feeFc')} /> FC</label>
      <p className="admin-hint">Le nouveau montant s’applique aux commandes passées après l’enregistrement.</p>
    </fieldset>

    {adminAccess?.isSuper && <fieldset className="admin-card admin-fieldset">
      <legend>Conditions du badge « Certifiée »</legend>
      <div className="admin-form-grid three">
        <label>Ancienneté minimale (jours)<input type="number" min={0} max={365} value={certification.minDays} onChange={setNumber('certification', 'minDays')} /></label>
        <label>Commandes livrées<input type="number" min={0} max={1000} value={certification.minDeliveredOrders} onChange={setNumber('certification', 'minDeliveredOrders')} /></label>
        <label>Clients différents<input type="number" min={0} max={1000} value={certification.minBuyers} onChange={setNumber('certification', 'minBuyers')} /></label>
        <label>Note minimale (sur 5)<input type="number" min={0} max={5} step={0.1} value={certification.minRating} onChange={setNumber('certification', 'minRating')} /></label>
        <label>Nombre d’avis minimum<input type="number" min={0} max={1000} value={certification.minReviews} onChange={setNumber('certification', 'minReviews')} /></label>
        <label>Attente après un refus (jours)<input type="number" min={0} max={365} value={certification.cooldownDays} onChange={setNumber('certification', 'cooldownDays')} /></label>
        <label>Litiges perdus avant retrait (90 j)<input type="number" min={1} max={20} value={certification.maxLostDisputes} onChange={setNumber('certification', 'maxLostDisputes')} /></label>
      </div>
      <p className="admin-hint">Réservé au super administrateur. Les vendeurs voient ces conditions dans leur espace avant de demander le badge.</p>
    </fieldset>}

    <fieldset className="admin-card admin-fieldset">
      <legend>Réglages cachés aux utilisateurs</legend>
      <label className="admin-switch"><input type="checkbox" checked={signups.clients} onChange={event => set('signups', 'clients', event.target.checked)} /> Inscriptions des clients ouvertes</label>
      <label className="admin-switch"><input type="checkbox" checked={signups.sellers} onChange={event => set('signups', 'sellers', event.target.checked)} /> Inscriptions des vendeurs ouvertes</label>
      <label className="admin-inline-number">Masquer automatiquement une story après<input type="number" min={0} max={50} value={moderation.autoHideStoryReports} onChange={event => set('moderation', 'autoHideStoryReports', Math.max(0, Math.min(50, Number(event.target.value) || 0)))} />signalements (0 = jamais)</label>
    </fieldset>

    <fieldset className={`admin-card admin-fieldset${maintenance.enabled ? ' is-danger' : ''}`}>
      <legend>Mode maintenance</legend>
      <label className="admin-switch"><input type="checkbox" checked={maintenance.enabled} onChange={event => set('maintenance', 'enabled', event.target.checked)} /> Fermer temporairement SokoTN aux utilisateurs (l’équipe garde l’accès)</label>
      <label>Message affiché<textarea rows={2} maxLength={300} value={maintenance.message} onChange={event => set('maintenance', 'message', event.target.value)} /></label>
    </fieldset>

    <div className="admin-savebar">
      <span>{changedKeys.length ? `${changedKeys.length} section${changedKeys.length > 1 ? 's' : ''} modifiée${changedKeys.length > 1 ? 's' : ''}` : 'Aucune modification'}</span>
      <button className="button button-ghost" type="button" disabled={!changedKeys.length || busy} onClick={() => setSettings(saved)}>Annuler</button>
      <button className="button button-primary" type="submit" disabled={!changedKeys.length || busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
    </div>
  </form>;
}

function describeDetails(entry) {
  const details = entry.details || {};
  const parts = [];
  if (details.name) parts.push(details.name);
  if (details.title) parts.push(`« ${details.title} »`);
  if (details.role) parts.push(`rôle : ${details.role}`);
  if (details.recipients != null) parts.push(`${details.recipients} destinataires`);
  if (details.reason) parts.push(`motif : ${details.reason}`);
  if (details.note) parts.push(details.note);
  if (details.reference) parts.push(`réf. ${details.reference}`);
  if (entry.action === 'settings.update') parts.push(entry.target_id.split(',').join(', '));
  return parts.join(' · ');
}

function AuditLog() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [opened, setOpened] = useState(null);

  async function load(before = null) {
    setLoading(true);
    try {
      const data = await rpc('admin_audit', { p_limit: 100, p_before: before });
      setItems(current => before ? [...current, ...(data || [])] : (data || []));
      setHasMore((data || []).length === 100);
      setError('');
    } catch (issue) { setError(issue.message); } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  return <>
    <SectionHeader title="Journal d’audit" description="Toutes les actions de l’équipe d’administration. Ce journal ne peut être ni modifié ni effacé, même par un super administrateur."><button className="button button-outline button-sm" type="button" onClick={() => load()}>Actualiser</button></SectionHeader>
    <StateBlock loading={loading && !items.length} error={error} empty={!loading && !error && !items.length} emptyText="Aucune action d’administration pour le moment." onRetry={() => load()} />
    {items.length > 0 && <DataTable rows={items} onOpen={setOpened} columns={[
      { label: 'Administrateur', render: entry => <div className="admin-who"><Avatar src={entry.actor_avatar} name={entry.actor_name} size={32} /><div><strong>{entry.actor_name || 'Un administrateur'}</strong></div></div> },
      { label: 'Action', render: entry => AUDIT_LABELS[entry.action] || entry.action },
      { label: 'Détail', className: 'admin-col-text', render: entry => <span className="admin-clamp">{describeDetails(entry) || '—'}</span> },
      { label: 'Date', render: entry => <time dateTime={entry.created_at} title={fullDate(entry.created_at)}>{timeAgo(entry.created_at)}</time> }
    ]} />}
    {opened && <Modal title={`${opened.actor_name || 'Un administrateur'} ${AUDIT_LABELS[opened.action] || opened.action}`} subtitle={fullDate(opened.created_at)} onClose={() => setOpened(null)}>
      <Facts items={[
        ['Administrateur', opened.actor_name || '—'],
        ['Action', AUDIT_LABELS[opened.action] || opened.action],
        ['Élément', opened.target_type ? `${opened.target_type} · ${opened.target_id || ''}` : '—'],
        ['Date', fullDate(opened.created_at)]
      ]} />
      <h4>Détail</h4>
      <p className="admin-event-body">{describeDetails(opened) || 'Aucun détail supplémentaire.'}</p>
      {opened.details && Object.keys(opened.details).length > 0 && <pre className="admin-json">{JSON.stringify(opened.details, null, 2)}</pre>}
    </Modal>}
    {hasMore && <div className="admin-pager"><button className="button button-outline button-sm" type="button" disabled={loading} onClick={() => load(items[items.length - 1].id)}>Voir plus</button></div>}
  </>;
}
