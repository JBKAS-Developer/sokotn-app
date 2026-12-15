// Généré à partir de main.jsx : ListingPage.
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faChevronRight, faXmark } from '@fortawesome/free-solid-svg-icons';
import { MENU_CATEGORIES } from '../app/shared.jsx';
import { useApp } from '../app/AppContext.js';
import { ProductGrid } from '../components/ui.jsx';

export function ListingPage() {
  const { activeCategory, catalogFiltersOpen, catalogStatus, deliveryFilter, inStockOnly, listedProducts, maximumPrice, minimumPrice, navigate, openCategory, products, query, route, selectedShop, setCatalogFiltersOpen, setDeliveryFilter, setInStockOnly, setMaximumPrice, setMinimumPrice, setSelectedShop, setSort, setSubcategory, sort, subcategory } = useApp();
  const title = route.page === 'categorie' ? `${activeCategory?.label || 'Catégorie'}${subcategory && subcategory !== 'Tout voir' ? ` · ${subcategory}` : ''}` : route.page === 'recherche' ? `Résultats pour « ${query} »` : 'Tout le catalogue';
  const shopOptions = [...new Map(products.filter(product => product.shopId && product.shopName).map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()];
  const activeDetailFilterCount = [minimumPrice, maximumPrice, selectedShop, deliveryFilter, inStockOnly].filter(Boolean).length;
  const clearFilters = () => {
    setMinimumPrice('');
    setMaximumPrice('');
    setSelectedShop('');
    setInStockOnly(false);
    setDeliveryFilter('');
    setSort('popular');
  };
  return <div className="page-container listing-page">
    <nav className="breadcrumbs" aria-label="Fil d’Ariane"><button type="button" onClick={() => navigate('#/')}>Accueil</button><FontAwesomeIcon icon={faChevronRight} /><span>{title}</span></nav>
    <div className="listing-heading">
      <div><h1>{title}</h1><p>{catalogStatus === 'loading' ? 'Chargement du catalogue…' : `${listedProducts.length} produit${listedProducts.length > 1 ? 's' : ''}`}</p></div>
    </div>
    {route.page === 'categorie' && activeCategory && <div className="chip-row">{activeCategory.subcategories.map(child => <button type="button" className={`chip${subcategory === child ? ' is-active' : ''}`} key={child} onClick={() => setSubcategory(child)}>{child}</button>)}</div>}
    <div className="filter-bar" aria-label="Filtres du catalogue">
      <label className="select-control"><span>Catégorie</span><select value={activeCategory?.id || ''} onChange={event => { const category = MENU_CATEGORIES.find(item => item.id === event.target.value); if (category) openCategory(category); else { setSubcategory(''); navigate('#/catalogue'); } }}><option value="">Toutes</option>{MENU_CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
      <label className="select-control"><span>Trier par</span><select value={sort} onChange={event => setSort(event.target.value)}><option value="popular">Pertinence</option><option value="newest">Plus récents</option><option value="cheap">Prix croissant</option><option value="expensive">Prix décroissant</option></select></label>
      <label className="toggle-chip"><input type="checkbox" checked={inStockOnly} onChange={event => setInStockOnly(event.target.checked)} /><span>En stock</span></label>
      <button className={`filter-toggle${catalogFiltersOpen ? ' is-open' : ''}`} type="button" aria-expanded={catalogFiltersOpen} aria-controls="listing-advanced-filters" onClick={() => setCatalogFiltersOpen(open => !open)}><FontAwesomeIcon icon={catalogFiltersOpen ? faXmark : faChevronDown} /><span>Plus de filtres</span>{activeDetailFilterCount > 0 && <b className="count-pill">{activeDetailFilterCount}</b>}</button>
    </div>
    {catalogFiltersOpen && <div className="filter-panel" id="listing-advanced-filters">
      <label>Prix minimum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans minimum" value={minimumPrice} onChange={event => setMinimumPrice(event.target.value)} /></label>
      <label>Prix maximum (FC)<input type="number" min="0" inputMode="numeric" placeholder="Sans maximum" value={maximumPrice} onChange={event => setMaximumPrice(event.target.value)} /></label>
      <label>Boutique<select value={selectedShop} onChange={event => setSelectedShop(event.target.value)}><option value="">Toutes les boutiques</option>{shopOptions.map(shop => <option value={shop.id} key={shop.id}>{shop.name}</option>)}</select></label>
      <label>Livraison<select value={deliveryFilter} onChange={event => setDeliveryFilter(event.target.value)}><option value="">Tous les délais</option><option value="same-day">Le jour même</option><option value="scheduled">Délai planifié</option></select></label>
      <button className="button button-ghost" type="button" onClick={clearFilters}>Effacer les filtres</button>
    </div>}
    {<ProductGrid items={listedProducts} emptyTitle={route.page === 'recherche' && !query.trim() ? 'Que recherchez-vous ?' : 'Aucune offre pour ces critères'} emptyMessage={route.page === 'recherche' && !query.trim() ? 'Saisissez un produit, une boutique ou une catégorie dans la barre de recherche.' : 'Modifiez vos filtres ou essayez une autre recherche.'} emptyAction={activeDetailFilterCount > 0 ? <button className="button button-outline" type="button" onClick={clearFilters}>Effacer les filtres</button> : null} />}
  </div>;
}
