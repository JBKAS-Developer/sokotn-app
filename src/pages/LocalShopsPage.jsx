// Généré à partir de main.jsx : LocalShopsPage.
import { supabase } from '../lib/supabase.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStore } from '@fortawesome/free-solid-svg-icons';
import { useApp } from '../app/AppContext.js';
import { ShopCard } from '../components/ui.jsx';

export function LocalShopsPage() {
  const { catalogStatus, databaseShops } = useApp();
  return <div className="page-container content-page">
    <div className="page-heading"><p className="eyebrow">Près de chez vous</p><h1>Boutiques locales</h1><p>Découvrez les vendeurs actifs à Goma et leurs offres.</p></div>
    {databaseShops.length
      ? <div className="shop-grid">{databaseShops.map(shop => <ShopCard key={(shop)?.id} shop={shop} />)}</div>
      : supabase && catalogStatus === 'loading'
        ? <div className="empty-state" role="status"><p>Chargement des boutiques…</p></div>
        : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faStore} /></span><h3>Aucune boutique à afficher</h3><p>Les boutiques actives apparaîtront ici dès qu’elles seront disponibles.</p></div>}
  </div>;
}
