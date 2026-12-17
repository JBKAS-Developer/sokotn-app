// Tableau de bord de la console d'administration.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight, faBan, faBoxOpen, faCartShopping, faCircleCheck, faCoins, faComments, faFlag, faIdCard,
  faRotate, faRotateLeft, faStar, faStore, faTruckFast, faUserPlus, faUsers, faWallet
} from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../../app/AppContext.js';
import { formatFc } from './adminConfig.js';
import { Avatar, StateBlock, useRpc } from './adminKit.jsx';

const PERIODS = [
  { id: '24h', label: '24 h', text: 'sur les dernières 24 heures' },
  { id: '7d', label: '7 j', text: 'sur les 7 derniers jours' },
  { id: '30d', label: '30 j', text: 'sur les 30 derniers jours' },
  { id: '90d', label: '90 j', text: 'sur les 90 derniers jours' },
  { id: 'all', label: 'Tout', text: 'depuis le lancement' }
];

const METRICS = [
  { id: 'orders', label: 'Commandes', format: value => value.toLocaleString('fr-FR') },
  { id: 'revenue', label: 'Montant commandé', format: value => formatFc(value) },
  { id: 'signups', label: 'Inscriptions', format: value => value.toLocaleString('fr-FR') }
];

const number = value => (Number(value) || 0).toLocaleString('fr-FR');

function bucketLabel(at, unit, long = false) {
  const date = new Date(at);
  if (unit === 'hour') return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (unit === 'month') return date.toLocaleDateString('fr-FR', { month: long ? 'long' : 'short', year: 'numeric' });
  if (unit === 'week') return `Semaine du ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
  return date.toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
}

// Arrondit le maximum de l'axe à une valeur « ronde » (1, 2, 5 × 10^n).
function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(item => item * power >= value / 4) * power;
  return Math.ceil(value / step) * step;
}

function compact(value, money) {
  const amount = Number(value) || 0;
  const text = amount >= 1e6 ? `${(amount / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M` : amount >= 1e4 ? `${Math.round(amount / 1e3).toLocaleString('fr-FR')} k` : amount.toLocaleString('fr-FR');
  return money ? `${text} FC` : text;
}

function useWidth(fallback = 640) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(Math.round(entry.contentRect.width), 260)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

// Mini-courbe dans les cartes de chiffres.
function Sparkline({ values }) {
  if (!values?.length || values.every(value => !value)) return <span className="dash-spark is-flat" aria-hidden="true" />;
  const max = Math.max(...values, 1);
  const step = 100 / Math.max(values.length - 1, 1);
  const points = values.map((value, index) => `${(index * step).toFixed(2)},${(28 - (value / max) * 24).toFixed(2)}`);
  return <svg className="dash-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
    <path className="dash-spark-area" d={`M0,30 L${points.join(' L')} L100,30 Z`} />
    <path className="dash-spark-line" d={`M${points.join(' L')}`} vectorEffect="non-scaling-stroke" />
  </svg>;
}

// Grand graphique : une seule courbe à la fois, info-bulle au survol ou au toucher.
function TrendChart({ series, unit, metric }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const height = width > 640 ? 330 : 240;
  const pad = { top: 16, right: 12, bottom: 28, left: 52 };
  const money = metric.id === 'revenue';
  const values = (series || []).map(item => Number(item[metric.id]) || 0);
  const max = niceMax(Math.max(...values, 0));
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = index => pad.left + (values.length > 1 ? (index / (values.length - 1)) * innerW : innerW / 2);
  const y = value => pad.top + innerH - (value / max) * innerH;
  const line = values.map((value, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  const area = values.length ? `${line} L${x(values.length - 1).toFixed(1)},${pad.top + innerH} L${x(0).toFixed(1)},${pad.top + innerH} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(ratio => max * ratio);
  const labelEvery = Math.max(1, Math.ceil(values.length / Math.max(2, Math.floor(innerW / 90))));

  function pick(event) {
    if (!values.length) return;
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    const index = Math.round(((px - pad.left) / innerW) * (values.length - 1));
    setActive(Math.min(values.length - 1, Math.max(0, index)));
  }

  const point = active != null ? series[active] : null;
  return <div className="dash-chart" ref={ref}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${metric.label} par période`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)}>
      <defs>
        <linearGradient id="dash-area-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--brand)" stopOpacity=".22" />
          <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map(tick => <g key={tick} className="dash-grid">
        <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end">{compact(tick, false)}</text>
      </g>)}
      {area && <path className="dash-area" d={area} fill="url(#dash-area-fill)" />}
      {line && <path className="dash-line" d={line} />}
      {series.map((item, index) => (index % labelEvery === 0 && series.length - 1 - index >= labelEvery * 0.6) || index === series.length - 1
        ? <text key={item.at} className="dash-axis" x={x(index)} y={height - 8} textAnchor={index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle'}>{bucketLabel(item.at, unit)}</text>
        : null)}
      {point && <g className="dash-cursor">
        <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + innerH} />
        <circle cx={x(active)} cy={y(values[active])} r="5" />
      </g>}
      <rect x={pad.left} y={pad.top} width={innerW} height={innerH} fill="transparent" />
    </svg>
    {point && <div className={`dash-tooltip${x(active) > width * 0.7 ? ' is-left' : ''}`} style={{ left: `${(x(active) / width) * 100}%`, top: `${(y(values[active]) / height) * 100}%` }}>
      <small>{bucketLabel(point.at, unit, true)}</small>
      <strong>{money ? formatFc(values[active]) : number(values[active])}</strong>
      <span>{metric.label.toLowerCase()}</span>
    </div>}
  </div>;
}

function KpiCard({ icon, tone, label, value, hint, spark, onOpen }) {
  const Tag = onOpen ? 'button' : 'article';
  return <Tag className={`dash-kpi tone-${tone}`} {...(onOpen ? { type: 'button', onClick: onOpen } : {})}>
    <div className="dash-kpi-top"><span className="dash-kpi-icon"><FontAwesomeIcon icon={icon} /></span><span className="dash-kpi-label">{label}</span></div>
    <strong className="dash-kpi-value">{value}</strong>
    <small className="dash-kpi-hint">{hint}</small>
    {spark && <Sparkline values={spark} />}
  </Tag>;
}

function SplitBar({ items, total, label }) {
  const sum = total || items.reduce((acc, item) => acc + item.value, 0);
  return <div className="dash-split">
    <div className="dash-split-bar" role="img" aria-label={`${label} : ${items.map(item => `${item.label} ${item.value}`).join(', ')}`}>
      {sum > 0 ? items.filter(item => item.value > 0).map(item => <span key={item.label} className={`tone-${item.tone}`} style={{ flexGrow: item.value }} title={`${item.label} : ${number(item.value)}`} />) : <span className="is-empty" />}
    </div>
    <ul>{items.map(item => <li key={item.label}><i className={`tone-${item.tone}`} /><span>{item.label}</span><b>{number(item.value)}</b>{sum > 0 && <small>{Math.round((item.value / sum) * 100)} %</small>}</li>)}</ul>
  </div>;
}

export default function AdminDashboard({ go, can }) {
  const { profile } = useApp();
  const [period, setPeriod] = useState(() => { try { return localStorage.getItem('sokotn.admin.period') || '7d'; } catch { return '7d'; } });
  const [metricId, setMetricId] = useState('orders');
  const { data, loading, error, reload } = useRpc('admin_dashboard', { p_period: period }, [period]);
  const periodInfo = PERIODS.find(item => item.id === period) || PERIODS[1];
  const metric = METRICS.find(item => item.id === metricId) || METRICS[0];
  const choose = id => { setPeriod(id); try { localStorage.setItem('sokotn.admin.period', id); } catch { /* ignoré */ } };
  const series = useMemo(() => data?.series || [], [data]);
  const spark = field => series.map(item => Number(item[field]) || 0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const firstName = String(profile?.name || '').trim().split(/\s+/)[0];

  const hero = <section className="dash-hero">
    <div className="dash-hero-text">
      <p>{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h1>{greeting}{firstName ? `, ${firstName}` : ''}</h1>
      <span>{data ? <>Sur la période : <b>{number(data.orders)}</b> commande{data.orders > 1 ? 's' : ''}, <b>{formatFc(data.revenue)}</b> commandés et <b>{number((data.newClients || 0) + (data.newSellers || 0))}</b> nouveaux comptes.</> : 'Chargement de la synthèse…'}</span>
    </div>
    <div className="dash-hero-tools">
      <div className="dash-periods" role="radiogroup" aria-label="Période">{PERIODS.map(item => <button key={item.id} type="button" role="radio" aria-checked={period === item.id} className={period === item.id ? 'is-active' : ''} onClick={() => choose(item.id)}>{item.label}</button>)}</div>
      <button className="dash-refresh" type="button" onClick={reload} disabled={loading} aria-label="Actualiser"><FontAwesomeIcon icon={faRotate} spin={loading} /></button>
    </div>
  </section>;

  if (!data) return <div className="dash">{hero}<StateBlock loading={loading} error={error} onRetry={reload} /></div>;

  const inProgress = Math.max(0, (data.orders || 0) - (data.ordersDelivered || 0) - (data.ordersCancelled || 0));
  const todo = [
    { id: 'kyc', permission: 'shops.certify', count: data.pendingCertifications, label: 'Badges à vérifier', icon: faIdCard },
    { id: 'retours', permission: 'returns.manage', count: data.pendingReturns, label: 'Litiges en attente', icon: faRotateLeft },
    { id: 'retraits', permission: 'payouts.view', count: data.pendingPayouts, label: 'Retraits à payer', icon: faWallet },
    { id: 'stories', permission: 'stories.moderate', count: data.pendingReports, label: 'Stories signalées', icon: faFlag },
    { id: 'commandes', permission: 'orders.view', count: data.ordersPending, label: 'Commandes en cours', icon: faTruckFast },
    { id: 'utilisateurs', permission: 'users.view', count: data.blockedUsers, label: 'Comptes bloqués', icon: faBan },
    { id: 'boutiques', permission: 'shops.view', count: data.shopsSuspended, label: 'Boutiques suspendues', icon: faStore }
  ].filter(item => can(item.permission));
  const urgent = todo.filter(item => item.count > 0 && !['commandes', 'utilisateurs', 'boutiques'].includes(item.id)).reduce((sum, item) => sum + item.count, 0);
  const topMax = Math.max(1, ...(data.topShops || []).map(shop => Number(shop.revenue) || 0));
  const metricTotal = series.reduce((sum, item) => sum + (Number(item[metric.id]) || 0), 0);

  return <div className={`dash${loading ? ' is-loading' : ''}`}>
    {hero}

    <div className="dash-kpis">
      <KpiCard icon={faCartShopping} tone="brand" label="Commandes" value={number(data.orders)} hint={`${number(data.ordersDelivered)} livrées · ${number(data.ordersCancelled)} annulées`} spark={spark('orders')} onOpen={can('orders.view') ? () => go('commandes') : null} />
      <KpiCard icon={faCoins} tone="green" label="Montant commandé" value={formatFc(data.revenue)} hint={`Panier moyen ${formatFc(data.averageBasket)}`} spark={spark('revenue')} />
      <KpiCard icon={faUserPlus} tone="blue" label="Nouveaux comptes" value={number((data.newClients || 0) + (data.newSellers || 0))} hint={`${number(data.newClients)} clients · ${number(data.newSellers)} vendeurs`} spark={spark('signups')} onOpen={can('users.view') ? () => go('utilisateurs') : null} />
      <KpiCard icon={faUsers} tone="violet" label="Utilisateurs actifs" value={number(data.activeUsers)} hint={`${number(data.logins)} connexions`} />
      <KpiCard icon={faBoxOpen} tone="orange" label="Nouveaux produits" value={number(data.newProducts)} hint={`${number(data.products)} produits en ligne`} onOpen={can('products.manage') ? () => go('produits') : null} />
      <KpiCard icon={faComments} tone="slate" label="Messages" value={number(data.messages)} hint={`${number(data.conversations)} nouvelles discussions`} />
      <KpiCard icon={faStar} tone="amber" label="Avis publiés" value={number(data.reviews)} hint="Avis vérifiés des clients" onOpen={can('reviews.moderate') ? () => go('avis') : null} />
      <KpiCard icon={faCircleCheck} tone="green" label="Demandes de badge" value={number(data.kycSubmitted)} hint={`${number(data.shopsCertified)} boutiques certifiées`} onOpen={can('shops.certify') ? () => go('kyc') : null} />
    </div>

    <div className="dash-main">
      <section className="dash-panel dash-trend">
        <header>
          <div><h2>Évolution</h2><p>{metric.label} {periodInfo.text} · <b>{metric.format(metricTotal)}</b></p></div>
          <div className="dash-tabs" role="tablist" aria-label="Indicateur">{METRICS.map(item => <button key={item.id} type="button" role="tab" aria-selected={metricId === item.id} className={metricId === item.id ? 'is-active' : ''} onClick={() => setMetricId(item.id)}>{item.label}</button>)}</div>
        </header>
        {series.length ? <TrendChart series={series} unit={data.unit} metric={metric} /> : <p className="admin-hint">Pas encore de données sur cette période.</p>}
      </section>

      <section className="dash-panel dash-todo">
        <header><div><h2>À traiter</h2><p>{urgent ? `${urgent} demande${urgent > 1 ? 's' : ''} attend${urgent > 1 ? 'ent' : ''} une décision` : 'Rien d’urgent, tout est à jour.'}</p></div>{urgent > 0 && <span className="dash-badge">{urgent}</span>}</header>
        <div className="dash-todo-list">{todo.map(item => <button key={item.id} type="button" onClick={() => go(item.id)} className={item.count > 0 ? 'has-items' : ''}>
          <span className="dash-todo-icon"><FontAwesomeIcon icon={item.icon} /></span>
          <span className="dash-todo-label">{item.label}</span>
          <b>{number(item.count)}</b>
          <FontAwesomeIcon className="dash-todo-arrow" icon={faArrowRight} />
        </button>)}</div>
      </section>
    </div>

    <div className="dash-bottom">
      <section className="dash-panel">
        <header><div><h2>Issue des commandes</h2><p>{number(data.orders)} commande{data.orders > 1 ? 's' : ''} {periodInfo.text}</p></div></header>
        <SplitBar label="Issue des commandes" items={[
          { label: 'Livrées', value: Number(data.ordersDelivered) || 0, tone: 'green' },
          { label: 'En cours', value: inProgress, tone: 'amber' },
          { label: 'Annulées', value: Number(data.ordersCancelled) || 0, tone: 'red' }
        ]} />
        <div className="dash-mini-facts">
          <div><span>Montant livré</span><strong>{formatFc(data.revenueDelivered)}</strong></div>
          <div><span>Panier moyen</span><strong>{formatFc(data.averageBasket)}</strong></div>
        </div>
      </section>

      <section className="dash-panel">
        <header><div><h2>Communauté</h2><p>{number((data.clients || 0) + (data.sellers || 0))} comptes au total</p></div></header>
        <SplitBar label="Comptes" items={[
          { label: 'Clients', value: Number(data.clients) || 0, tone: 'blue' },
          { label: 'Vendeurs', value: Number(data.sellers) || 0, tone: 'brand' }
        ]} />
        <SplitBar label="Boutiques" items={[
          { label: 'Certifiées', value: Number(data.shopsCertified) || 0, tone: 'green' },
          { label: 'Actives sans badge', value: Math.max(0, (Number(data.shopsActive) || 0) - (Number(data.shopsCertified) || 0)), tone: 'slate' },
          { label: 'Suspendues', value: Number(data.shopsSuspended) || 0, tone: 'red' }
        ]} />
      </section>

      <section className="dash-panel dash-top">
        <header><div><h2>Meilleures boutiques</h2><p>Montant commandé {periodInfo.text}</p></div></header>
        {data.topShops?.length ? <ol>{data.topShops.map((shop, index) => <li key={shop.id}>
          <span className="dash-rank">{index + 1}</span>
          <Avatar src={shop.logoUrl} name={shop.name} size={34} />
          <span className="dash-top-text"><strong>{shop.name}</strong><small>{shop.orders} commande{shop.orders > 1 ? 's' : ''}</small><i style={{ width: `${Math.max(4, ((Number(shop.revenue) || 0) / topMax) * 100)}%` }} /></span>
          <b>{compact(shop.revenue, true)}</b>
        </li>)}</ol> : <div className="dash-empty"><FontAwesomeIcon icon={faStore} /><p>Aucune vente sur cette période.</p></div>}
      </section>
    </div>
  </div>;
}
