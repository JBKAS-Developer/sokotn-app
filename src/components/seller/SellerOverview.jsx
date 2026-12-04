import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash, faShoppingBag, faStore, faWallet } from '@fortawesome/free-solid-svg-icons';
import KycStatusCard from './KycStatusCard.jsx';

const WEEKLY_SALES = [
  { label: 'Lun', height: 32 },
  { label: 'Mar', height: 52 },
  { label: 'Mer', height: 42 },
  { label: 'Jeu', height: 72 },
  { label: 'Ven', height: 58 },
  { label: 'Sam', height: 88 },
  { label: 'Dim', height: 38 }
];

export default function SellerOverview({ products, stories, orders, kycStatus }) {
  const activeProducts = products.filter(product => product.status !== 'paused' && product.status !== 'draft');
  const lowStock = products.filter(product => Number(product.stock) > 0 && Number(product.stock) <= 5);
  const revenue = orders.filter(order => order.status !== 'En attente').reduce((total, order) => total + order.total, 0);

  return (
    <div className="seller-overview">
      <KycStatusCard status={kycStatus} />
      <div className="seller-kpis">
        <article><span className="seller-kpi-icon"><FontAwesomeIcon icon={faWallet} /></span><small>Chiffre d’affaires</small><strong>{revenue.toLocaleString('fr-FR')} FC</strong><em>Calculé depuis les commandes locales</em></article>
        <article><span className="seller-kpi-icon"><FontAwesomeIcon icon={faShoppingBag} /></span><small>Commandes reçues</small><strong>{orders.length}</strong><em>Synchronisation locale de démonstration</em></article>
        <article><span className="seller-kpi-icon"><FontAwesomeIcon icon={faEye} /></span><small>Vues produits</small><strong>—</strong><em>Statistiques de démonstration</em></article>
        <article><span className="seller-kpi-icon"><FontAwesomeIcon icon={faEyeSlash} /></span><small>Stories actives</small><strong>{stories.length}</strong><em>Expiration après 24 h</em></article>
      </div>
      <div className="seller-overview-grid">
        <section className="seller-panel seller-chart">
          <div className="seller-panel-heading"><div><p className="eyebrow">Activité récente</p><h3>Ventes cette semaine</h3></div><span className="demo-tag">Aperçu</span></div>
          <div className="seller-chart-bars" role="img" aria-label="Graphique d’aperçu des ventes sur sept jours">
            {WEEKLY_SALES.map(day => <div key={day.label}><span style={{ height: `${day.height}%` }} /><small>{day.label}</small></div>)}
          </div>
          <p className="seller-demo-note">Les ventes réelles seront affichées lorsque les commandes seront connectées.</p>
        </section>
        <section className="seller-panel">
          <div className="seller-panel-heading"><div><p className="eyebrow">À surveiller</p><h3>Stock faible</h3></div><span className="seller-count">{lowStock.length}</span></div>
          {lowStock.length
            ? <ul className="seller-low-stock">{lowStock.slice(0, 4).map(product => <li key={product.id}><span>{product.name}</span><strong>{product.stock} restant{Number(product.stock) > 1 ? 's' : ''}</strong></li>)}</ul>
            : <div className="seller-empty-note"><FontAwesomeIcon icon={faStore} /><p>Aucun produit en stock faible.</p></div>}
          <p className="seller-demo-note">{activeProducts.length} produit{activeProducts.length !== 1 ? 's' : ''} actuellement en ligne.</p>
        </section>
      </div>
    </div>
  );
}