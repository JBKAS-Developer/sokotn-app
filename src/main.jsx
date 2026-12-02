import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars,
  faBasketShopping,
  faBell,
  faBookmark,
  faCarSide,
  faChevronDown,
  faGem,
  faHeadphones,
  faHeartPulse,
  faHouse,
  faMagnifyingGlass,
  faMobileScreenButton,
  faPlug,
  faShirt,
  faStore,
  faTaxi,
  faTruckFast,
  faUtensils,
  faUser,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import '../styles.css';
import '../app.js';

const departments = [
  { id: 'food', label: 'Alimentation', icon: faUtensils, filter: 'food', items: ['Huile de palme', 'Boulangerie', 'Fruits et légumes', 'Riz et céréales'] },
  { id: 'automotive', label: 'Automobile', icon: faCarSide, filter: 'all', items: ['Voitures', 'Motos', 'Vélos', 'Pièces et accessoires'] },
  { id: 'beauty', label: 'Beauté', icon: faGem, filter: 'all', items: ['Soins du visage', 'Parfums', 'Maquillage', 'Bijoux'] },
  { id: 'construction', label: 'Construction', icon: faStore, filter: 'hardware', items: ['Outils', 'Peinture', 'Matériaux', 'Électricité'] },
  { id: 'health', label: 'Santé', icon: faHeartPulse, filter: 'all', items: ['Pharmacie', 'Hygiène', 'Bien-être', 'Matériel médical'] },
  { id: 'clothing', label: 'Vêtements', icon: faShirt, filter: 'clothes', items: ['Vêtements', 'Ceintures', 'Montres', 'Chaussures'] },
  { id: 'home', label: 'Électroménager', icon: faPlug, filter: 'all', items: ['Ventilateurs', 'Réfrigérateurs', 'Cuisine', 'Lave-linge'] },
  { id: 'electronics', label: 'Électronique', icon: faMobileScreenButton, filter: 'phones', items: ['Téléphones', 'Ordinateurs', 'Écouteurs', 'Accessoires'] }
];

const primaryLinks = [
  { label: 'Accueil', href: '#/', icon: faHouse },
  { label: 'Enregistrés', href: '#/enregistres', icon: faBookmark },
  { label: 'Panier', href: '#/panier', icon: faBasketShopping },
  { label: 'Notifications', href: '#/notifications', icon: faBell },
  { label: 'Comptes', href: '#/compte', icon: faUser }
];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeDepartment, setActiveDepartment] = useState(null);
  const [currentRoute, setCurrentRoute] = useState(window.location.hash || '#/');
  const [account, setAccount] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sokotn_account') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    window.startSokoTN();
    const updateAccount = event => setAccount(event.detail || null);
    const updateRoute = () => setCurrentRoute(window.location.hash || '#/');
    window.addEventListener('sokotn:account', updateAccount);
    window.addEventListener('hashchange', updateRoute);
    return () => {
      window.removeEventListener('sokotn:account', updateAccount);
      window.removeEventListener('hashchange', updateRoute);
    };
  }, []);

  const chooseDepartment = department => {
    setActiveDepartment(department.id);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    setActiveDepartment(null);
  };

  const chooseSubcategory = (department, label) => {
    closeMenu();
    window.location.hash = '#/';
    window.setTimeout(() => {
      const categoryButton = document.querySelector(`[data-action="set-cat"][data-cat="${department.filter}"]`);
      categoryButton?.click();
      const search = document.getElementById('search-input');
      if (search) {
        search.value = label;
        search.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, 0);
  };

  return (
    <>
      <a className="skip-link" href="#app">Aller au contenu</a>
      <header className="site-header">
        <div className="header-inner">
          <div className="header-brand">
            <button
              className="menu-toggle"
              type="button"
              aria-label={menuOpen ? 'Fermer le menu des catégories' : 'Ouvrir le menu des catégories'}
              aria-expanded={menuOpen}
              aria-controls="department-menu"
              onClick={() => setMenuOpen(open => !open)}
            >
              <FontAwesomeIcon icon={menuOpen ? faXmark : faBars} />
            </button>
            <a className="logo" href="#/" aria-label="SokoTN — accueil">
              <span className="logo-mark">S</span>
              <span className="logo-text">Soko<b>TN</b></span>
            </a>
          </div>

          <form className="search" id="search-form" role="search" autoComplete="off">
            <FontAwesomeIcon className="ico" icon={faMagnifyingGlass} aria-hidden="true" />
            <input id="search-input" type="search" placeholder="Rechercher un produit, une boutique…" aria-label="Rechercher" />
            <button className="search-submit" type="submit" aria-label="Lancer la recherche">
              <FontAwesomeIcon icon={faMagnifyingGlass} />
            </button>
          </form>

          <div className="header-actions">
            <a className="hbtn seller-link" href="#/vendeur" id="btn-seller">
              <FontAwesomeIcon icon={faStore} />
              <span className="hbtn-label">Espace vendeur</span>
            </a>
            <a className="hbtn hbtn-cart" href="#/panier" id="btn-cart" aria-label="Panier">
              <FontAwesomeIcon icon={faCartIcon} />
              <span className="cart-count" id="cart-count" aria-live="polite">0</span>
            </a>
          </div>
        </div>

        <nav className="primary-nav" aria-label="Navigation principale">
          {primaryLinks.map(link => (
            <a
              className={`primary-link${(link.href === currentRoute || (link.href === '#/' && (currentRoute.startsWith('#/produit/') || currentRoute === '#/'))) ? ' is-active' : ''}`}
              href={link.href}
              key={link.label}
              aria-current={link.href === currentRoute ? 'page' : undefined}
            >
              <FontAwesomeIcon icon={link.icon} />
              <span>{link.label}</span>
              {link.label === 'Comptes' && account?.name && <span className="nav-account-name">{account.name.split(' ')[0]}</span>}
            </a>
          ))}
        </nav>

        {menuOpen && <button className="menu-backdrop" aria-label="Fermer le menu" onClick={closeMenu} />}
        <aside className={`department-menu${menuOpen ? ' is-open' : ''}`} id="department-menu" aria-label="Rayons">
          <div className="department-menu-heading">
            <div>
              <span className="eyebrow">CATALOGUE</span>
              <h2>Tous les rayons</h2>
            </div>
            <button className="icon-btn menu-close" type="button" aria-label="Fermer" onClick={closeMenu}>
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>
          <div className="department-list">
            {departments.map(department => (
              <section className={`department${activeDepartment === department.id ? ' active' : ''}`} key={department.id}>
                <button
                  type="button"
                  className="department-trigger"
                  aria-expanded={activeDepartment === department.id}
                  onClick={() => chooseDepartment(department)}
                >
                  <span className="department-icon"><FontAwesomeIcon icon={department.icon} /></span>
                  <span>{department.label}</span>
                  <FontAwesomeIcon className="department-chevron" icon={faChevronDown} />
                </button>
                {activeDepartment === department.id && (
                  <div className="department-submenu">
                    {department.items.map(item => (
                      <button type="button" key={item} onClick={() => chooseSubcategory(department, item)}>{item}</button>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
          <a className="department-seller" href="#/vendeur" onClick={closeMenu}>
            <FontAwesomeIcon icon={faStore} />
            <span>Vendre sur SokoTN</span>
          </a>
        </aside>
      </header>

      <main id="app" tabIndex="-1" />

      <footer className="site-footer">
        <div className="container">
          <p><strong>SokoTN</strong> — Le marché local, simplement.</p>
          <p className="muted small">Paiements, géolocalisation et assistants proposés en mode démonstration.</p>
        </div>
      </footer>

      <button className="ai-fab" id="ai-fab" data-action="toggle-ai" aria-controls="ai-panel" aria-expanded="false">
        <span className="ai-fab-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span>
        <span>Besoin d'aide pour choisir ?</span>
      </button>
      <section className="sheet ai-panel" id="ai-panel" hidden aria-label="Assistant SokoTN" />
      <section className="sheet chat-modal" id="chat-modal" hidden aria-label="Discussion avec la boutique" />
      <div className="toasts" id="toasts" aria-live="polite" />

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {primaryLinks.map(link => (
          <a className={(link.href === currentRoute || (link.href === '#/' && currentRoute.startsWith('#/produit/'))) ? 'is-active' : ''} href={link.href} key={link.label} aria-label={link.label}>
            <FontAwesomeIcon icon={link.icon} />
            <span>{link.label}</span>
          </a>
        ))}
      </nav>
    </>
  );
}

const faCartIcon = faBasketShopping;

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Élément racine React introuvable.');
}

const reactRoot = window.sokoTNReactRoot || createRoot(rootElement);
window.sokoTNReactRoot = reactRoot;
reactRoot.render(<App />);
