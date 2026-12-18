import { useCallback, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faXmark } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';

// Appel d'une fonction d'administration ; renvoie les données ou lève une erreur lisible.
export async function rpc(name, args = {}) {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (error.code === 'PGRST202') throw new Error('L’espace administrateur sera disponible après la mise à jour du serveur (migration admin).');
    throw new Error(error.message || 'Action impossible.');
  }
  return data;
}

export function useRpc(name, args, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const argsRef = useRef(args);
  argsRef.current = args;
  const reload = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '' }));
    try {
      const data = await rpc(name, argsRef.current);
      setState({ data, loading: false, error: '' });
    } catch (error) {
      setState({ data: null, loading: false, error: error.message });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, ...deps]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...state, reload };
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function Avatar({ src, name, size = 36 }) {
  const [failed, setFailed] = useState(false);
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
  return <span className="admin-avatar" style={{ width: size, height: size, fontSize: Math.round(size * .38) }}>
    {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : initials}
  </span>;
}

export function StateBlock({ loading, error, empty, emptyText = 'Rien à afficher pour le moment.', onRetry }) {
  if (loading) return <div className="admin-state"><span className="admin-spinner" aria-hidden="true" /> Chargement…</div>;
  if (error) return <div className="admin-state is-error" role="alert"><p>{error}</p>{onRetry && <button className="button button-outline button-sm" type="button" onClick={onRetry}>Réessayer</button>}</div>;
  if (empty) return <div className="admin-state"><p>{emptyText}</p></div>;
  return null;
}

export function SectionHeader({ title, description, children }) {
  return <header className="admin-section-head">
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
    {children && <div className="admin-section-actions">{children}</div>}
  </header>;
}

export function FilterChips({ value, onChange, options }) {
  return <div className="admin-chips" role="tablist">
    {options.map(option => <button key={option.id} type="button" role="tab" aria-selected={value === option.id} className={value === option.id ? 'is-active' : ''} onClick={() => onChange(option.id)}>{option.label}{option.count > 0 && <b>{option.count}</b>}</button>)}
  </div>;
}

// Boîte de confirmation (avec motif facultatif ou obligatoire).
export function useConfirm() {
  const [request, setRequest] = useState(null);
  const ask = useCallback(options => new Promise(resolve => setRequest({ ...options, resolve })), []);
  const close = value => { request?.resolve(value); setRequest(null); };
  const element = request ? <ConfirmDialog {...request} onClose={close} /> : null;
  return [element, ask];
}

function ConfirmDialog({ title, message, confirmLabel = 'Confirmer', danger = false, reason = false, reasonLabel = 'Motif', reasonRequired = false, reasonMin = 3, reasonPlaceholder = '', onClose }) {
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const disabled = reasonRequired && text.trim().length < reasonMin;
  return <div className="admin-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(null); }}>
    <form className="admin-dialog" role="dialog" aria-modal="true" aria-label={title} onSubmit={event => { event.preventDefault(); if (!disabled) onClose(text.trim()); }}>
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {reason && <label>{reasonLabel}<textarea ref={inputRef} rows={3} value={text} placeholder={reasonPlaceholder} onChange={event => setText(event.target.value)} maxLength={300} />{reasonRequired && <small className="admin-dialog-count">{text.trim().length < reasonMin ? `${reasonMin} caractères au moins` : 'Motif prêt'}</small>}</label>}
      <div className="admin-dialog-actions">
        <button className="button button-ghost" type="button" onClick={() => onClose(null)}>Annuler</button>
        <button className={`button ${danger ? 'button-danger' : 'button-primary'}`} type="submit" disabled={disabled} ref={reason ? undefined : inputRef}>{confirmLabel}</button>
      </div>
    </form>
  </div>;
}

export function Pager({ page, hasMore, onChange }) {
  if (page === 0 && !hasMore) return null;
  return <div className="admin-pager">
    <button className="button button-outline button-sm" type="button" disabled={page === 0} onClick={() => onChange(page - 1)}>Précédent</button>
    <span>Page {page + 1}</span>
    <button className="button button-outline button-sm" type="button" disabled={!hasMore} onClick={() => onChange(page + 1)}>Suivant</button>
  </div>;
}

// Fenêtre de détails (s'ouvre au-dessus de la liste).
export function Modal({ title, subtitle, media, onClose, children, footer, wide = false }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Escape' || document.querySelector('.admin-dialog-backdrop, .admin-viewer')) return;
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('admin-modal-open');
    return () => { window.removeEventListener('keydown', onKey); document.body.classList.remove('admin-modal-open'); };
  }, []);
  return <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`admin-modal${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="admin-modal-head">
        {media}
        <div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>
        <button className="icon-button" type="button" aria-label="Fermer" onClick={onClose}><FontAwesomeIcon icon={faXmark} /></button>
      </header>
      <div className="admin-modal-body">{children}</div>
      {footer && <footer className="admin-modal-foot">{footer}</footer>}
    </section>
  </div>;
}

export function DetailsButton({ onClick, label = 'Détails' }) {
  return <button className="button button-outline button-sm admin-details-button" type="button" onClick={onClick}><FontAwesomeIcon icon={faEye} /> {label}</button>;
}

// Tableau : une ligne par élément, avec le bouton « Détails » au bout de la même ligne.
// Sur les petits écrans, les colonnes secondaires se masquent (tout reste visible dans « Détails ») :
// la 1re colonne et la dernière (souvent le statut) restent toujours affichées.
function columnPriority(column, index, count) {
  if (Number.isInteger(column.priority)) return column.priority;
  if (index === 0) return 0;
  if (index === count - 1) return 1;
  return index + 1;
}

export function DataTable({ columns, rows, onOpen, rowKey = row => row.id, detailsLabel, rowClassName }) {
  const cells = columns.map((column, index) => ({ ...column, cls: [column.className, `admin-p${columnPriority(column, index, columns.length)}`].filter(Boolean).join(' ') }));
  return <div className="admin-table-wrap"><table className="admin-table is-rows">
    <thead><tr>{cells.map(column => <th key={column.label} className={column.cls}>{column.label}</th>)}<th className="admin-col-action"><span className="visually-hidden">Détails</span></th></tr></thead>
    <tbody>{rows.map(row => <tr key={rowKey(row)} className={rowClassName?.(row) || undefined} onClick={event => { if (!event.target.closest('button, a, input, select, label')) onOpen(row); }}>
      {cells.map(column => <td key={column.label} data-label={column.label} className={column.cls}>{column.render(row)}</td>)}
      <td className="admin-col-action"><DetailsButton label={detailsLabel} onClick={() => onOpen(row)} /></td>
    </tr>)}</tbody>
  </table></div>;
}

export function Facts({ items }) {
  return <dl className="admin-facts">{items.filter(Boolean).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}
