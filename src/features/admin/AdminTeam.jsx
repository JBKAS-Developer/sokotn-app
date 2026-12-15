import { useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCrown, faPen, faPlus, faTrash, faUserPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { PERMISSIONS, PERMISSION_GROUPS, formatDateTime } from './adminConfig.js';
import { Avatar, DataTable, Facts, FilterChips, Modal, SectionHeader, StateBlock, rpc, useConfirm, useRpc } from './adminKit.jsx';

export default function AdminTeam() {
  const [tab, setTab] = useState('members');
  const roles = useRpc('admin_list_roles', {});
  return <>
    <SectionHeader title="Équipe et rôles" description="Donnez à chaque personne uniquement les accès dont elle a besoin. Seuls les super administrateurs voient cette page." />
    <FilterChips value={tab} onChange={setTab} options={[{ id: 'members', label: 'Membres' }, { id: 'roles', label: 'Rôles et permissions' }]} />
    {tab === 'members' ? <Members roles={roles.data || []} reloadRoles={roles.reload} /> : <Roles roles={roles} />}
  </>;
}

function Members({ roles, reloadRoles }) {
  const { profile, setNotice, refreshAdminAccess } = useApp();
  const { data, loading, error, reload } = useRpc('admin_list_team', {});
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState('');
  const [dialog, confirm] = useConfirm();
  const roleById = useMemo(() => Object.fromEntries(roles.map(role => [role.id, role])), [roles]);

  async function save(userId, roleId, active, message) {
    setBusy(userId);
    try {
      await rpc('admin_save_member', { p_user: userId, p_role: roleId, p_active: active });
      setNotice(message);
      void reload();
      void reloadRoles();
      if (userId === profile.id) void refreshAdminAccess();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(''); }
  }

  async function changeRole(member, roleId) {
    if (roleId === member.role_id) return;
    const role = roleById[roleId];
    const ok = await confirm({
      title: roleId === 'super_admin' ? `Nommer ${member.full_name} super administrateur ?` : `Donner le rôle « ${role?.label} » à ${member.full_name} ?`,
      message: roleId === 'super_admin' ? 'Cette personne aura exactement les mêmes pouvoirs que vous : équipe, paramètres, toutes les données. Elle recevra aussi toutes les notifications d’activité.' : role?.description,
      confirmLabel: 'Confirmer', danger: roleId === 'super_admin'
    });
    if (ok === null) return;
    await save(member.user_id, roleId, member.active, 'Rôle mis à jour.');
  }

  async function toggleActive(member) {
    const ok = await confirm(member.active
      ? { title: `Suspendre l’accès de ${member.full_name} ?`, message: 'La personne garde son compte client ou vendeur mais n’a plus accès à l’administration.', confirmLabel: 'Suspendre', danger: true }
      : { title: `Rétablir l’accès de ${member.full_name} ?`, confirmLabel: 'Rétablir' });
    if (ok === null) return;
    await save(member.user_id, member.role_id, !member.active, member.active ? 'Accès suspendu.' : 'Accès rétabli.');
  }

  async function remove(member) {
    const ok = await confirm({ title: `Retirer ${member.full_name} de l’équipe ?`, message: 'Son compte client ou vendeur reste intact ; seul l’accès administrateur est supprimé.', confirmLabel: 'Retirer', danger: true });
    if (ok === null) return;
    setBusy(member.user_id);
    try {
      await rpc('admin_remove_member', { p_user: member.user_id });
      setNotice('Membre retiré de l’équipe.');
      void reload();
      void reloadRoles();
    } catch (issue) { setNotice(issue.message); } finally { setBusy(''); }
  }

  const rows = data || [];
  const openMember = rows.find(member => member.user_id === openId);
  return <>
    {dialog}
    <div className="admin-toolbar"><p className="admin-hint">Un administrateur utilise son compte SokoTN habituel (client ou vendeur). Il doit d’abord créer un compte, puis vous l’ajoutez ici avec son adresse e-mail.</p><button className="button button-primary button-sm" type="button" onClick={() => setAdding(true)}><FontAwesomeIcon icon={faUserPlus} /> Ajouter un membre</button></div>
    {adding && <AddMember roles={roles} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); void reload(); void reloadRoles(); }} />}
    <StateBlock loading={loading && !data} error={error} empty={!loading && !error && !rows.length} onRetry={reload} />
    {rows.length > 0 && <DataTable rows={rows} rowKey={member => member.user_id} onOpen={member => setOpenId(member.user_id)} columns={[
      { label: 'Membre', render: member => <div className="admin-who"><Avatar src={member.avatar_url} name={member.full_name} /><div><strong>{member.full_name || member.email}{member.user_id === profile.id && <span className="admin-you"> (vous)</span>}</strong><small>{member.email}</small></div></div> },
      { label: 'Rôle', render: member => <span className="admin-type is-team">{member.role_id === 'super_admin' && <FontAwesomeIcon icon={faCrown} className="admin-crown" />} {roleById[member.role_id]?.label || member.role_id}</span> },
      { label: 'Compte', render: member => member.account_role === 'vendeur' ? 'Boutique' : 'Client' },
      { label: 'Dernière connexion', render: member => formatDateTime(member.last_sign_in_at) },
      { label: 'Accès', render: member => member.active ? <span className="status-pill status-delivered">Actif</span> : <span className="status-pill status-cancelled">Suspendu</span> }
    ]} />}
    {openMember && <Modal title={openMember.full_name || openMember.email} subtitle={openMember.email} onClose={() => setOpenId(null)}
      media={<Avatar src={openMember.avatar_url} name={openMember.full_name} size={52} />}
      footer={openMember.user_id !== profile.id ? <>
        <button className="button button-ghost danger-text" type="button" disabled={busy === openMember.user_id} onClick={() => remove(openMember)}><FontAwesomeIcon icon={faTrash} /> Retirer de l’équipe</button>
        <button className="button button-outline" type="button" disabled={busy === openMember.user_id} onClick={() => toggleActive(openMember)}>{openMember.active ? 'Suspendre l’accès' : 'Rétablir l’accès'}</button>
      </> : null}>
      <label className="admin-field">Rôle<select value={openMember.role_id} disabled={busy === openMember.user_id} onChange={event => changeRole(openMember, event.target.value)}>{roles.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}</select></label>
      {roleById[openMember.role_id] && <RoleSummary role={roleById[openMember.role_id]} />}
      <Facts items={[
        ['Accès', openMember.active ? 'Actif' : 'Suspendu'],
        ['Compte', openMember.account_role === 'vendeur' ? 'Boutique' : 'Client'],
        ['Ajouté le', `${formatDateTime(openMember.created_at)}${openMember.added_by_name ? ` par ${openMember.added_by_name}` : ''}`],
        ['Dernière connexion', formatDateTime(openMember.last_sign_in_at)]
      ]} />
    </Modal>}
  </>;
}

function AddMember({ roles, onClose, onAdded }) {
  const { setNotice } = useApp();
  const [email, setEmail] = useState('');
  const [found, setFound] = useState(null);
  const [roleId, setRoleId] = useState('moderator');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const role = roles.find(item => item.id === roleId);

  async function search(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setFound(null);
    try {
      const rows = await rpc('admin_find_user', { p_email: email });
      if (!rows?.length) setError('Aucun compte SokoTN avec cette adresse. Demandez à la personne de s’inscrire d’abord (client ou vendeur), puis réessayez.');
      else setFound(rows[0]);
    } catch (issue) { setError(issue.message); } finally { setBusy(false); }
  }

  async function add() {
    setBusy(true);
    try {
      await rpc('admin_save_member', { p_user: found.id, p_role: roleId, p_active: true });
      setNotice(`${found.full_name || found.email} fait maintenant partie de l’équipe.`);
      onAdded();
    } catch (issue) { setError(issue.message); } finally { setBusy(false); }
  }

  return <div className="admin-card admin-add">
    <header><h3>Ajouter un membre à l’équipe</h3><button className="icon-button" type="button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button></header>
    <form className="admin-inline-form" onSubmit={search}><label>Adresse e-mail de son compte SokoTN<input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="nom@exemple.com" /></label><button className="button button-outline" type="submit" disabled={busy}>Rechercher</button></form>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {found && <div className="admin-found">
      <div className="admin-who"><Avatar src={found.avatar_url} name={found.full_name} size={44} /><div><strong>{found.full_name || found.email}</strong><small>{found.email} · compte {found.role === 'vendeur' ? 'boutique' : 'client'}{found.admin_role ? ` · déjà dans l’équipe (${found.admin_role})` : ''}</small></div></div>
      <label>Rôle<select value={roleId} onChange={event => setRoleId(event.target.value)}>{roles.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      {role && <RoleSummary role={role} />}
      <button className={`button ${roleId === 'super_admin' ? 'button-danger' : 'button-primary'}`} type="button" disabled={busy} onClick={add}><FontAwesomeIcon icon={faCheck} /> {roleId === 'super_admin' ? 'Nommer super administrateur' : 'Ajouter à l’équipe'}</button>
    </div>}
  </div>;
}

function RoleSummary({ role }) {
  const granted = new Set(role.permissions || []);
  return <div className="admin-role-summary">
    <p>{role.description}</p>
    <div className="admin-role-columns">
      <div><strong className="is-yes">Peut</strong><ul>{PERMISSIONS.filter(item => granted.has(item.id)).map(item => <li key={item.id}>{item.label}</li>)}</ul></div>
      <div><strong className="is-no">Ne peut pas</strong><ul>{PERMISSIONS.filter(item => !granted.has(item.id)).map(item => <li key={item.id}>{item.label}</li>)}{!PERMISSIONS.some(item => !granted.has(item.id)) && <li>Aucune restriction</li>}</ul></div>
    </div>
  </div>;
}

function Roles({ roles }) {
  const { setNotice } = useApp();
  const [editing, setEditing] = useState(null);
  const [dialog, confirm] = useConfirm();
  const rows = roles.data || [];

  async function remove(role) {
    const ok = await confirm({ title: `Supprimer le rôle « ${role.label} » ?`, confirmLabel: 'Supprimer', danger: true });
    if (ok === null) return;
    try { await rpc('admin_delete_role', { p_id: role.id }); setNotice('Rôle supprimé.'); void roles.reload(); } catch (issue) { setNotice(issue.message); }
  }

  return <>
    {dialog}
    <div className="admin-toolbar"><p className="admin-hint">Les rôles prédéfinis couvrent les besoins courants. Créez un rôle sur mesure pour un cas particulier.</p><button className="button button-primary button-sm" type="button" onClick={() => setEditing({ id: '', label: '', description: '', permissions: ['dashboard.view'], isNew: true })}><FontAwesomeIcon icon={faPlus} /> Nouveau rôle</button></div>
    {editing && <RoleEditor role={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void roles.reload(); }} />}
    <StateBlock loading={roles.loading && !roles.data} error={roles.error} onRetry={roles.reload} />
    <div className="admin-cards">{rows.map(role => <article key={role.id} className="admin-card admin-role">
      <header><div><strong>{role.id === 'super_admin' && <FontAwesomeIcon icon={faCrown} className="admin-crown" />} {role.label}</strong><small>{role.member_count} membre{role.member_count > 1 ? 's' : ''}{role.is_system ? ' · rôle prédéfini' : ' · rôle personnalisé'}</small></div>
        {role.id !== 'super_admin' && <div className="admin-actions"><button className="icon-button" type="button" aria-label={`Modifier ${role.label}`} onClick={() => setEditing(role)}><FontAwesomeIcon icon={faPen} /></button>{!role.is_system && <button className="icon-button is-danger" type="button" aria-label={`Supprimer ${role.label}`} onClick={() => remove(role)}><FontAwesomeIcon icon={faTrash} /></button>}</div>}
      </header>
      <RoleSummary role={role} />
    </article>)}</div>
  </>;
}

function RoleEditor({ role, onClose, onSaved }) {
  const [label, setLabel] = useState(role.label);
  const [description, setDescription] = useState(role.description);
  const [granted, setGranted] = useState(() => new Set(role.permissions || []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { setNotice } = useApp();

  async function save(event) {
    event.preventDefault();
    const id = role.isNew
      ? label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)
      : role.id;
    if (id.length < 2) { setError('Donnez un nom plus long au rôle.'); return; }
    setBusy(true);
    try {
      await rpc('admin_save_role', { p_id: id, p_label: label.trim(), p_description: description.trim(), p_permissions: [...granted] });
      setNotice('Rôle enregistré.');
      onSaved();
    } catch (issue) { setError(issue.message); } finally { setBusy(false); }
  }

  return <form className="admin-card admin-role-editor" onSubmit={save}>
    <header><h3>{role.isNew ? 'Nouveau rôle' : `Modifier « ${role.label} »`}</h3><button className="icon-button" type="button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button></header>
    <div className="admin-form-grid">
      <label>Nom du rôle<input required minLength={2} maxLength={60} value={label} onChange={event => setLabel(event.target.value)} placeholder="Ex. : Service livraison" /></label>
      <label>Description<input maxLength={300} value={description} onChange={event => setDescription(event.target.value)} placeholder="Ce que fait cette personne" /></label>
    </div>
    {PERMISSION_GROUPS.map(group => <fieldset key={group} className="admin-perm-group"><legend>{group}</legend>
      {PERMISSIONS.filter(item => item.group === group).map(item => {
        const locked = item.id === 'team.manage';
        return <label key={item.id} className={`admin-perm${locked ? ' is-locked' : ''}`}>
          <input type="checkbox" disabled={locked} checked={!locked && granted.has(item.id)} onChange={event => setGranted(current => { const next = new Set(current); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next; })} />
          <span><strong>{item.label}</strong><small><b className="is-yes">Peut :</b> {item.can}</small><small><b className="is-no">Ne peut pas :</b> {item.cannot}</small></span>
        </label>;
      })}
    </fieldset>)}
    {error && <p className="admin-error" role="alert">{error}</p>}
    <div className="button-row"><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer le rôle'}</button><button className="button button-ghost" type="button" onClick={onClose}>Annuler</button></div>
  </form>;
}
