// Généré à partir de main.jsx : SavedPage.
import { useApp } from '../app/AppContext.js';
import { ProductGrid, SectionHeading, ShopCard } from '../components/ui.jsx';

export function SavedPage({ embedded = false } = {}) {
  const { databaseShops, followedShops, navigate, products, profile, saved } = useApp();
  const savedProducts = products.filter(product => saved.includes(product.id));
  return <div className={embedded ? 'saved-page' : 'page-container content-page saved-page'}>
    {!embedded && <div className="page-heading"><p className="eyebrow">Votre sélection</p><h1>Mes favoris</h1><p>Les produits et boutiques que vous gardez de côté.</p></div>}
    {<SectionHeading title="Produits enregistrés" count={savedProducts.length} />}
    {<ProductGrid items={savedProducts} emptyTitle="Aucun favori pour l’instant" emptyMessage="Touchez le cœur d’un produit pour le retrouver ici." emptyAction={<button className="button button-primary" type="button" onClick={() => navigate('#/catalogue')}>Explorer le catalogue</button>} />}
    {profile?.type === 'client' && <section className="home-section">
      {<SectionHeading title="Boutiques suivies" count={followedShops.length} />}
      {followedShops.length
        ? <div className="shop-grid">{followedShops.filter(item => item.shops).map(({ shop_id, shops }) => <ShopCard key={(databaseShops.find(shop => shop.id === shop_id) || { id: shop_id, name: shops.name, logoUrl: shops.logo_url, location: shops.location })?.id} shop={databaseShops.find(shop => shop.id === shop_id) || { id: shop_id, name: shops.name, logoUrl: shops.logo_url, location: shops.location }} />)}</div>
        : <p className="muted-text">Suivez une boutique pour retrouver rapidement ses nouveautés.</p>}
    </section>}
  </div>;
}
