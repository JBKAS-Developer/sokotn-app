// Tableau de bord vendeur : ventes, vues, conversion, produits phares,
// commandes en retard, litiges et solde, sur 7, 30 ou 90 jours.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowDown, faArrowRight, faArrowUp, faBoxOpen, faClock, faScaleBalanced, faStar, faWallet } from '@fortawesome/free-solid-svg-icons';
import { supabase } from '../../lib/supabase.js';
import { ORDER_STATUS_LABELS, money, productImageSource } from '../../app/shared.jsx';
import { friendlyDate } from '../../lib/dates.js';

const PERIODS = [{ days: 7, label: '7 jours' }, { days: 30, label: '30 jours' }, { days: 90, label: '3 mois' }];
const WEEKDAYS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const STATUS_ORDER = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
const number = value => new Intl.NumberFormat('fr-FR').format(Math.round(Number(value) || 0));
const compact = value => new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0);

function Delta({ now, before }) {
  const current = Number(now) || 0;
  const previous = Number(before) || 0;
  if (!previous && !current) return <small className="kpi-delta">—</small>;
  if (!previous) return <small className="kpi-delta is-up"><FontAwesomeIcon icon={faArrowUp} /> nouveau</small>;
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return <small className="kpi-delta">= période précédente</small>;
  return <small className={`kpi-delta ${change > 0 ? 'is-up' : 'is-down'}`}>
    <FontAwesomeIcon icon={change > 0 ? faArrowUp : faArrowDown} /> {Math.abs(change)} % <span>vs période précédente</span>
  </small>;
}

function niceMax(value) {
  if (value <= 0) return 1000;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(candidate => candidate * power >= value / 4) * power;
  return Math.ceil(value / step) * step;
}

function bucketLabel(day, weekly) {
  const date = new Date(`${day}T12:00:00`);
  if (weekly) return `sem. du ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
  return date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

function SalesChart({ series, weekly }) {
  const [active, setActive] = useState(null);
  const boxRef = useRef(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const node = boxRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 240)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const max = niceMax(Math.max(...series.map(point => Number(point.sales) || 0), 0));
  const ticks = [0, max / 2, max];
  const height = 200;
  const left = 44;
  const bottom = 24;
  const plotWidth = width - left - 8;
  const plotHeight = height - bottom - 10;
  const slot = plotWidth / Math.max(series.length, 1);
  const barWidth = Math.min(24, Math.max(slot - 2, 2));
  const labelEvery = Math.ceil(series.length / Math.max(Math.floor(width / 90), 3));
  const point = active == null ? null : series[active];
  const peak = series.reduce((best, item, index) => (Number(item.sales) > Number(series[best]?.sales || 0) ? index : best), 0);
  return <div className="sales-chart" ref={boxRef} onMouseLeave={() => setActive(null)}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Ventes par période">
      {ticks.map(tick => {
        const y = 10 + plotHeight - (tick / max) * plotHeight;
        return <g key={tick}><line className="sales-chart-grid" x1={left} x2={width - 8} y1={y} y2={y} /><text className="sales-chart-tick" x={left - 6} y={y + 3} textAnchor="end">{compact(tick)}</text></g>;
      })}
      {series.map((item, index) => {
        const value = Number(item.sales) || 0;
        const barHeight = value ? Math.max((value / max) * plotHeight, 3) : 0;
        const x = left + index * slot + (slot - barWidth) / 2;
        const y = 10 + plotHeight - barHeight;
        const r = Math.min(4, barWidth / 2, barHeight);
        return <g key={item.day}>
          {barHeight > 0 && <path className={`sales-chart-bar${active === index ? ' is-active' : ''}`}
            d={`M${x},${y + barHeight} V${y + r} Q${x},${y} ${x + r},${y} H${x + barWidth - r} Q${x + barWidth},${y} ${x + barWidth},${y + r} V${y + barHeight} Z`} />}
          {index % labelEvery === 0 && <text className="sales-chart-tick" x={left + index * slot + slot / 2} y={height - 6} textAnchor="middle">
            {new Date(`${item.day}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: weekly || series.length > 8 ? 'short' : undefined, weekday: !weekly && series.length <= 8 ? 'short' : undefined })}
          </text>}
          <rect className="sales-chart-hit" x={left + index * slot} y={0} width={slot} height={height - bottom}
            onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={() => setActive(index)} tabIndex={0}
            aria-label={`${bucketLabel(item.day, weekly)} : ${money(item.sales)}, ${item.orders} commande(s)`} />
        </g>;
      })}
      {peak >= 0 && Number(series[peak]?.sales) > 0 && active == null && (() => {
        const value = Number(series[peak].sales);
        const x = left + peak * slot + slot / 2;
        const y = 10 + plotHeight - (value / max) * plotHeight - 6;
        return <text className="sales-chart-peak" x={x} y={Math.max(y, 10)} textAnchor="middle">{compact(value)}</text>;
      })()}
    </svg>
    {point && <div className="sales-chart-tooltip" style={{ left: `${((left + active * slot + slot / 2) / width) * 100}%` }}>
      <strong>{bucketLabel(point.day, weekly)}</strong>
      <span>{money(point.sales)}</span>
      <small>{point.orders} commande{point.orders > 1 ? 's' : ''} · {point.views} vue{point.views > 1 ? 's' : ''}</small>
    </div>}
    <table className="visually-hidden"><caption>Ventes par {weekly ? 'semaine' : 'jour'}</caption><thead><tr><th>Période</th><th>Ventes</th><th>Commandes</th><th>Vues</th></tr></thead>
      <tbody>{series.map(item => <tr key={item.day}><td>{bucketLabel(item.day, weekly)}</td><td>{money(item.sales)}</td><td>{item.orders}</td><td>{item.views}</td></tr>)}</tbody></table>
  </div>;
}

export function useSellerDashboard(days) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const load = useCallback(async () => {
    if (!days) return;
    if (!supabase) { setStatus('error'); return; }
    setStatus(current => (current === 'ready' ? 'refreshing' : 'loading'));
    const { data: result, error } = await supabase.rpc('seller_dashboard', { p_days: days });
    if (error) { setStatus('error'); return; }
    setData(result);
    setStatus('ready');
  }, [days]);
  useEffect(() => { void load(); }, [load]);
  return { data, status, reload: load };
}

export default function SellerDashboard({ days, onDaysChange, dashboard, openSellerView }) {
  const { data, status, reload } = dashboard;
  const insights = useMemo(() => {
    if (!data) return [];
    const list = [];
    const weekdays = Object.entries(data.weekdays || {}).sort((a, b) => b[1] - a[1]);
    if (weekdays.length && weekdays[0][1] >= 2) list.push(`Vos clients commandent surtout le ${WEEKDAYS[weekdays[0][0]]} : publiez une story la veille.`);
    const viewedNotSold = (data.topProducts || []).find(item => Number(item.views) >= 10 && Number(item.quantity) === 0);
    if (viewedNotSold) list.push(`« ${viewedNotSold.name} » est beaucoup vu mais pas encore vendu : vérifiez le prix et les photos.`);
    if (data.customers >= 3 && data.returningCustomers / data.customers >= 0.3) list.push(`${Math.round((data.returningCustomers / data.customers) * 100)} % de vos clients sont déjà revenus acheter. Bravo !`);
    if (data.orders >= 5 && data.cancelled / (data.orders + data.cancelled) > 0.15) list.push('Plus de 15 % de commandes annulées : confirmez plus vite et vérifiez votre stock.');
    if (data.rating?.unanswered) list.push(`${data.rating.unanswered} avis attend${data.rating.unanswered > 1 ? 'ent' : ''} votre réponse.`);
    return list;
  }, [data]);

  if (status === 'loading' && !data) return <div className="seller-dash-skeleton" role="status" aria-label="Chargement des statistiques"><span /><span /><span /><span /></div>;
  if (status === 'error' && !data) return <p className="inline-alert" role="alert">Les statistiques ne sont pas disponibles pour le moment. <button className="text-link" type="button" onClick={reload}>Réessayer</button></p>;
  if (!data) return null;

  const basket = data.orders ? data.sales / data.orders : 0;
  const conversion = data.visitors ? Math.min((data.orders / data.visitors) * 100, 100) : 0;
  const statusTotal = STATUS_ORDER.reduce((sum, key) => sum + Number(data.statuses?.[key] || 0), 0);
  const balance = data.balance || {};

  return <div className={`seller-dash${status === 'refreshing' ? ' is-refreshing' : ''}`}>
    <div className="seller-dash-toolbar">
      <div className="segmented" role="tablist" aria-label="Période">
        {PERIODS.map(period => <button key={period.days} type="button" role="tab" aria-selected={days === period.days} className={days === period.days ? 'is-active' : ''} onClick={() => onDaysChange(period.days)}>{period.label}</button>)}
      </div>
    </div>

    <div className="kpi-grid">
      <div className="kpi-card"><span>Ventes</span><strong>{money(data.sales)}</strong><Delta now={data.sales} before={data.salesPrev} /></div>
      <div className="kpi-card"><span>Commandes</span><strong>{number(data.orders)}</strong><Delta now={data.orders} before={data.ordersPrev} /></div>
      <div className="kpi-card"><span>Panier moyen</span><strong>{money(Math.round(basket))}</strong><small>{number(data.customers)} client{data.customers > 1 ? 's' : ''}, dont {number(data.returningCustomers)} fidèle{data.returningCustomers > 1 ? 's' : ''}</small></div>
      <div className="kpi-card"><span>Visiteurs → acheteurs</span><strong>{conversion ? `${conversion.toFixed(conversion < 10 ? 1 : 0).replace('.', ',')} %` : '—'}</strong><small>{number(data.views)} vue{data.views > 1 ? 's' : ''} de produits · <Delta now={data.views} before={data.viewsPrev} /></small></div>
    </div>

    <div className="seller-dash-main">
      <section className="card seller-dash-chart">
        <div className="card-head"><div><h2>Ventes par {data.weekly ? 'semaine' : 'jour'}</h2><p className="muted-text">{money(data.delivered)} déjà livrés sur {money(data.sales)} vendus</p></div></div>
        <SalesChart series={data.series || []} weekly={data.weekly} />
      </section>

      <section className="card seller-dash-balance">
        <h2><FontAwesomeIcon icon={faWallet} /> Mon argent</h2>
        <div className="seller-dash-balance-main"><small>Disponible au retrait</small><strong>{money(balance.available || 0)}</strong></div>
        <dl>
          <div><dt>Ventes payées</dt><dd>{money(balance.paidSales || 0)}</dd></div>
          {Number(balance.held) > 0 && <div className="is-warning"><dt>Bloqué (litige en cours)</dt><dd>{money(balance.held)}</dd></div>}
          {Number(balance.refunded) > 0 && <div><dt>Remboursé aux clients</dt><dd>− {money(balance.refunded)}</dd></div>}
          <div><dt>Retraits demandés</dt><dd>− {money(balance.payouts || 0)}</dd></div>
        </dl>
        <button className="button button-outline button-block" type="button" onClick={() => openSellerView('finance')}>Demander un retrait</button>
      </section>
    </div>

    <div className="seller-dash-grid">
      <section className="card">
        <div className="card-head"><h2>Produits phares</h2><button className="text-link" type="button" onClick={() => openSellerView('inventory')}>Catalogue<FontAwesomeIcon icon={faArrowRight} /></button></div>
        {data.topProducts?.length ? <ol className="top-products">
          {data.topProducts.map((item, index) => <li key={item.id}>
            <b>{index + 1}</b>
            {item.image ? <img src={productImageSource(item.image)} alt="" loading="lazy" /> : <span className="top-products-thumb"><FontAwesomeIcon icon={faBoxOpen} /></span>}
            <div><strong>{item.name}</strong><small>{number(item.quantity)} vendu{item.quantity > 1 ? 's' : ''} · {number(item.views)} vue{item.views > 1 ? 's' : ''}{Number(item.stock) < 5 ? ` · stock ${item.stock}` : ''}</small></div>
            <span>{money(item.revenue)}</span>
          </li>)}
        </ol> : <p className="muted-text">Vos produits les plus vendus apparaîtront ici.</p>}
      </section>

      <section className="card">
        <h2>Suivi des commandes</h2>
        {statusTotal ? <ul className="status-bars">
          {STATUS_ORDER.filter(key => data.statuses?.[key]).map(key => <li key={key}>
            <span>{ORDER_STATUS_LABELS[key] || key}</span>
            <i><b className={`status-bar-${key}`} style={{ width: `${(data.statuses[key] / statusTotal) * 100}%` }} /></i>
            <strong>{data.statuses[key]}</strong>
          </li>)}
        </ul> : <p className="muted-text">Aucune commande sur cette période.</p>}
        {data.late?.length > 0 && <div className="late-orders">
          <h3><FontAwesomeIcon icon={faClock} /> En retard</h3>
          {data.late.slice(0, 4).map(order => <button key={order.id} type="button" className="list-row" onClick={() => openSellerView('orders')}>
            <span><strong>#{order.id.slice(-8).toUpperCase()} · {order.recipient || 'Client'}</strong><small>{ORDER_STATUS_LABELS[order.status] || order.status} depuis {friendlyDate(order.since).toLowerCase()}</small></span>
            <FontAwesomeIcon icon={faArrowRight} />
          </button>)}
        </div>}
      </section>

      <section className="card seller-dash-trust">
        <h2>Confiance</h2>
        <div className="seller-dash-trust-row"><FontAwesomeIcon icon={faStar} /><div><strong>{data.rating?.count ? `${String(data.rating.average).replace('.', ',')} / 5` : 'Pas encore de note'}</strong><small>{data.rating?.count || 0} avis{data.rating?.unanswered ? ` · ${data.rating.unanswered} sans réponse` : ''}</small></div>
          {data.rating?.unanswered > 0 && <button className="text-link" type="button" onClick={() => openSellerView('reviews')}>Répondre</button>}</div>
        <div className="seller-dash-trust-row"><FontAwesomeIcon icon={faScaleBalanced} /><div><strong>{data.disputes?.open ? `${data.disputes.open} litige${data.disputes.open > 1 ? 's' : ''} ouvert${data.disputes.open > 1 ? 's' : ''}` : 'Aucun litige ouvert'}</strong><small>{data.disputes?.toAnswer ? `${data.disputes.toAnswer} à traiter sous 48 h` : data.disputes?.escalated ? `${data.disputes.escalated} chez SokoTN` : `${data.disputes?.period || 0} sur la période`}</small></div>
          {data.disputes?.open > 0 && <button className="text-link" type="button" onClick={() => openSellerView('returns')}>Voir</button>}</div>
        {insights.length > 0 && <ul className="seller-dash-insights">{insights.map(text => <li key={text}>{text}</li>)}</ul>}
      </section>
    </div>
  </div>;
}
