// Généré à partir de main.jsx : AccountPage, OrderHistory.
import { useEffect, useState } from 'react';
import { friendlyDate } from '../lib/dates.js';
import { faMotorcycle, faStarHalfStroke, faArrowLeft, faArrowRight, faBell, faBoxOpen, faCamera, faChartLine, faCheck, faChevronRight, faCircleCheck, faClipboardList, faCommentDots, faEnvelope, faGear, faHeadset, faHeart, faIdCard, faLocationDot, faPen, faPercent, faPhone, faPlus, faRightFromBracket, faRotateLeft, faShieldHalved, faStore, faTrash, faTriangleExclamation, faUser, faWallet } from '@fortawesome/free-solid-svg-icons';
import { disablePush, enablePush, getPushState, isPushSupported } from '../lib/push.js';
import { supabase } from '../lib/supabase.js';
import { MENU_CATEGORIES, ORDER_STATUS_LABELS, PasswordField, fetchUserProfile, imageSource, money, normalizeDrcPhone, productImageSource, submitCertification, unsplash } from '../app/shared.jsx';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { CURRENCY_MODES, DEFAULT_RATE } from '../lib/currency.js';
import { CATEGORIES } from '../../data.js';
import KycUploads from '../components/auth/KycUploads.jsx';
import SellerReviews from '../features/reviews/SellerReviews.jsx';
import SellerDashboard, { useSellerDashboard } from '../features/seller/SellerDashboard.jsx';
import DisputeCenter from '../features/disputes/DisputeCenter.jsx';
import CertificationEligibility from '../features/seller/CertificationEligibility.jsx';
import { InstallButton } from '../components/InstallApp.jsx';
import { isInstalledApp } from '../lib/install.js';
import { AddressBook, CouponWallet, SavedMobileWallets, SellerCouponManager, SellerPayoutCenter } from '../components/marketplace/MarketplaceTools.jsx';
import logo from '../assets/sokotn-logo.png';
import { useApp } from '../app/AppContext.js';
import { SavedPage } from './SavedPage.jsx';

export function AccountPage() {
  const { appSettings, route, adminAccess, saveShopCover, setStorefrontEditing, setDiscoverable, accountMode, accountReturns, accountSubmitting, accountType, accountView, activeCoupons, authFormVersion, authProviderLoading, catalogStatus, certification, databaseAddresses, databaseOrders, databaseProducts, displayCurrency, itemBelongsToShop, navigate, openStore, openStoriesFor, passwordRecoveryMode, persistProfile, productSubmitting, profile, profileAvatarFailed, profilePhotoPreview, profileReturnView, profileSyncError, profileSyncStatus, pushPermissionBusy, pushState, readStoryPhoto, resetAuthForm, saveSellerInventory, saved, savedMobileWallets, schemaFeatures, sellerPayoutRequests, sellerProductEditing, sellerView, sendPasswordRecovery, sessionLoading, setAccountReturns, setAccountView, setCertification, setDatabaseAddresses, setDisplayCurrency, setNotice, setProfile, setProfileAvatarFailed, setProfilePhotoPreview, setProfileReturnView, setProfileSyncStatus, setPushPermissionBusy, setPushState, setSavedMobileWallets, setSellerPayoutRequests, setSellerProductEditing, setSellerView, setSettingsSaving, setStoryComposerOpen, settingsSaving, signInWithGoogle, signOutAccount, stories, storyGroups, submitAccount, submitProduct, unreadNotificationCount, updateRecoveredPassword } = useApp();
  const isSeller = profile?.type === 'vendeur';
  const sellerProducts = isSeller ? databaseProducts.filter(item => item.shopId === profile.shopId) : [];
  const ownStoryGroup = isSeller
    ? storyGroups.find(group => group.some(story => story.shopId === profile.shopId)) || []
    : [];
  const sellerOrderItems = isSeller ? databaseOrders.flatMap(order => (order.order_items || [])
    .filter(item => itemBelongsToShop(item, profile.shopId))
    .map(item => ({ ...item, order }))) : [];
  const sellerOrders = [...new Map(sellerOrderItems.map(item => [item.order.id, item.order])).values()];
  const sellerRevenue = sellerOrderItems.filter(item => item.order.status === 'delivered')
    .reduce((sum, item) => sum + Number(item.unit_price_fc || 0) * Number(item.quantity || 0), 0);
  const pendingSellerOrders = sellerOrders.filter(order => ['pending', 'confirmed', 'preparing'].includes(order.status));
  const lowStockProducts = sellerProducts.filter(item => item.stock != null && Number(item.stock) < 5);
  const pendingReturns = accountReturns.filter(item => item.status === 'requested');
  const [dashboardDays, setDashboardDays] = useState(30);
  const dashboard = useSellerDashboard(isSeller && sellerView === 'overview' && accountView === 'seller' ? dashboardDays : null);
  const lateOrders = dashboard.data?.late || [];
  const viewTitles = {
    orders: 'Mes commandes',
    favorites: 'Mes favoris',
    returns: 'Litiges et retours',
    coupons: 'Codes de réduction',
    profile: 'Informations personnelles',
    shop: 'Boutique & livraison',
    addresses: 'Mes adresses',
    wallets: 'Coordonnées Mobile Money',
    settings: 'Paramètres',
    support: 'Aide & service client',
    convert: 'Ouvrir une boutique'
  };
  const sellerNavigation = [
    { id: 'overview', label: 'Tableau de bord', icon: faChartLine },
    { id: 'inventory', label: 'Mes produits', icon: faBoxOpen, count: sellerProducts.length },
    { id: 'products', label: sellerProductEditing ? 'Modifier un produit' : 'Ajouter un produit', icon: faPlus },
    { id: 'orders', label: 'Commandes', icon: faClipboardList, count: pendingSellerOrders.length || null },
    { id: 'stories', label: 'Stories', icon: faCamera },
    { id: 'coupons', label: 'Promotions', icon: faPercent },
    { id: 'returns', label: 'Litiges', icon: faRotateLeft, count: pendingReturns.length || null },
    { id: 'reviews', label: 'Avis clients', icon: faStarHalfStroke },
    { id: 'finance', label: 'Retraits', icon: faWallet },
    { id: 'kyc', label: 'Certification', icon: faIdCard },
    { id: 'shop', label: 'Paramètres boutique', icon: faGear }
  ];
  const setPushNotifications = async enabled => {
    setPushPermissionBusy(true);
    try {
      const state = enabled ? await enablePush(supabase) : await disablePush(supabase);
      setPushState(state);
      setNotice(enabled ? 'Notifications activées sur cet appareil.' : 'Notifications désactivées sur cet appareil.');
    } catch (error) {
      console.error('Notifications push indisponibles.', error);
      setPushState(await getPushState().catch(() => 'disabled'));
      setNotice(/save_push_subscription|PGRST202/.test(error?.message || '') || error?.code === 'PGRST202'
        ? 'Les notifications seront disponibles après la mise à jour du serveur.'
        : error?.message || 'Impossible d’activer les notifications sur cet appareil.');
    } finally {
      setPushPermissionBusy(false);
    }
  };
  const submitPasswordChange = async event => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get('newPassword') || '');
    const confirmation = String(form.get('confirmPassword') || '');
    if (password.length < 8 || password !== confirmation) {
      setNotice(password.length < 8 ? 'Le nouveau mot de passe doit contenir au moins 8 caractères.' : 'Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!supabase) {
      setNotice('Connectez-vous pour modifier votre mot de passe.');
      return;
    }
    setSettingsSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      formElement.reset();
      setNotice('Mot de passe modifié avec succès.');
    } catch (error) {
      console.error('Impossible de modifier le mot de passe.', error);
      setNotice(error.message || 'La modification du mot de passe a échoué.');
    } finally {
      setSettingsSaving(false);
    }
  };
  const submitSellerConversion = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const shopName = String(form.get('shopName') || '').trim();
    const shopPhone = normalizeDrcPhone(form.get('shopPhone') || profile.phone);
    const shopLocation = String(form.get('shopLocation') || '').trim() || 'Goma';
    const shopAddress = String(form.get('shopAddress') || '').trim();
    const shopCategory = String(form.get('shopCategory') || '').trim();
    if (!shopName || !shopPhone || !shopCategory) {
      setNotice(!shopName
        ? 'Saisissez le nom de votre boutique.'
        : !shopPhone
          ? 'Entrez un numéro de téléphone valide pour la boutique.'
          : 'Choisissez la catégorie principale de votre boutique.');
      return;
    }
    if (!supabase) {
      setNotice('Connectez-vous pour ouvrir une boutique.');
      return;
    }
    setProfileSyncStatus('saving');
    setProfileSyncError('');
    try {
      const { data, error } = await supabase.rpc('convert_client_to_seller', {
        p_shop_name: shopName,
        p_shop_phone: shopPhone,
        p_shop_location: shopLocation,
        p_shop_address: shopAddress,
        p_shop_category: shopCategory,
        p_shop_description: String(form.get('shopDescription') || '').trim(),
        p_shop_services: String(form.get('shopServices') || '').trim(),
        p_shop_business_id: String(form.get('shopBusinessId') || '').trim()
      });
      if (error) throw error;
      if (!data?.shop_id) throw new Error('La conversion n’a pas créé de boutique.');
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw userError || new Error('Votre session n’est plus disponible.');
      const converted = await fetchUserProfile(userData.user);
      setProfile(converted);
      setCertification(converted.sellerStatus);
      setAccountView('seller');
      setSellerView('overview');
      setProfileSyncStatus('saved');
      setNotice('Votre compte est maintenant vendeur. Votre boutique est prête.');
    } catch (error) {
      console.error('Impossible de convertir le compte en vendeur.', error);
      const message = error?.code === 'PGRST202' || /convert_client_to_seller.*schema cache|schema cache.*convert_client_to_seller/i.test(error?.message || '')
        ? 'L’ouverture de boutique n’est pas encore activée sur le serveur. La mise à jour de la base doit être appliquée avant de réessayer.'
        : error.message || 'La conversion en compte vendeur a échoué.';
      setProfileSyncStatus('error');
      setProfileSyncError(message);
      setNotice(message);
    }
  };
  const submitProfileForm = async event => {
    event.preventDefault();
    const editingShop = accountView === 'shop';
    const form = new FormData(event.currentTarget);
    const phoneInput = editingShop ? profile.phone || '' : String(form.get('phone') || '').trim();
    const normalizedPhone = normalizeDrcPhone(phoneInput);
    const shopPhoneInput = editingShop ? String(form.get('shopPhone') || '').trim() : profile.shopPhone || '';
    const normalizedShopPhone = normalizeDrcPhone(shopPhoneInput);
    if (!editingShop && phoneInput && !normalizedPhone) {
      setNotice('Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.');
      return;
    }
    if (!editingShop && isSeller && !normalizedPhone) {
      setNotice('Un numéro de téléphone valide est obligatoire pour un compte vendeur.');
      return;
    }
    if (editingShop && !normalizedShopPhone) {
      setNotice('Un numéro de téléphone valide est obligatoire pour la boutique, par exemple +243 812 345 678.');
      return;
    }
    if (!supabase) {
      setNotice('Connectez-vous pour enregistrer les modifications du profil.');
      return;
    }
    try {
      const profilePhoto = await readStoryPhoto(editingShop ? null : form.get('profilePhoto'));
      const nextProfile = {
        ...profile,
        ...(!editingShop ? {
          name: String(form.get('name') || '').trim(),
          phone: normalizedPhone,
          homeAddress: String(form.get('homeAddress') || '').trim(),
          ...(profilePhoto ? { profilePhoto } : {})
        } : {}),
        ...(editingShop && isSeller ? {
          shopName: String(form.get('shopName') || '').trim(),
          shopPhone: normalizedShopPhone,
          shopAddress: String(form.get('shopAddress') || '').trim(),
          shopLocation: profile.shopLocation || 'Goma',
          shopCategory: String(form.get('shopCategory') || '').trim(),
          shopDescription: String(form.get('shopDescription') || '').trim(),
          shopServices: String(form.get('shopServices') || '').trim(),
          shopLogo: profile.profilePhoto || profile.shopLogo || '',
          shopDeliveryPolicy: String(form.get('shopDeliveryPolicy') || '').trim(),
          shopDeliveryZones: [],
          shopPrivacyPolicy: String(form.get('shopPrivacyPolicy') || '').trim(),
          shopAcceptsCash: form.get('shopAcceptsCash') === 'on',
          shopAcceptsMobileMoney: form.get('shopAcceptsMobileMoney') === 'on',
          shopAcceptsCredit: form.get('shopAcceptsCredit') === 'on',
          shopLatitude: String(form.get('shopLatitude') || ''),
          shopLongitude: String(form.get('shopLongitude') || ''),
          shopExchangeRate: profile.shopExchangeRate == null ? null : Number(String(form.get('shopExchangeRate') || '').replace(',', '.')),
          shopAI: {
            ...profile.shopAI,
            enabled: form.get('shopAIEnabled') === 'on',
            instructions: String(form.get('shopAIInstructions') || '').trim(),
            policy: String(form.get('shopAIPrivacy') || '').trim()
          }
        } : {})
      };
      if (!editingShop && !nextProfile.name) {
        setNotice('Saisissez votre nom complet.');
        return;
      }
      if (editingShop && !nextProfile.shopName) {
        setNotice('Saisissez le nom de votre boutique.');
        return;
      }
      if (editingShop && nextProfile.shopExchangeRate != null && (!Number.isFinite(nextProfile.shopExchangeRate) || nextProfile.shopExchangeRate <= 0)) {
        setNotice('Indiquez un taux de change valide, par exemple 2800 (1 $ = 2 800 FC).');
        return;
      }
      const ok = await persistProfile(nextProfile, editingShop ? 'shop' : 'profile');
      if (ok) setAccountView(editingShop ? 'seller' : profileReturnView);
    } catch (error) {
      console.error('Impossible de modifier le profil ou la boutique.', error);
      setNotice(error.message || 'Les modifications du profil ont échoué.');
    }
  };
  const openProfileEditor = returnView => { setProfileSyncStatus('idle'); setProfileReturnView(returnView); setAccountView('profile'); };
  const openSellerView = view => {
    if (view === 'shop') { setAccountView('shop'); return; }
    if (view === 'products' && sellerView !== 'products') setSellerProductEditing(null);
    setSellerView(view);
    setAccountView('seller');
  };
  useEffect(() => {
    if (route?.page !== 'compte' || !profile) return;
    if (route.id === 'retours') {
      if (isSeller) { setSellerView('returns'); setAccountView('seller'); } else setAccountView('returns');
    } else if (route.id === 'commandes') {
      if (isSeller) { setSellerView('orders'); setAccountView('seller'); } else setAccountView('orders');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.page, route?.id, profile?.id]);
  const initials = profile?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr');
  const certificationLabel = certification === 'certified' ? 'Boutique certifiée' : certification === 'review' ? 'Certification en cours d’examen' : certification === 'rejected' ? 'Certification à corriger' : 'Boutique non certifiée';

  if (!profile && sessionLoading) return <div className="page-container content-page" role="status" aria-label="Chargement du profil"><span className="visually-hidden">Chargement de votre profil…</span><div className="card skeleton-card" aria-hidden="true"><i /><b /><span /><span /></div></div>;

  if (profile) {
    const clientShortcuts = [
      { id: 'orders', label: 'Mes commandes', hint: databaseOrders.length ? `${databaseOrders.length} commande${databaseOrders.length > 1 ? 's' : ''}` : 'Suivre mes achats', icon: faClipboardList },
      { id: 'favorites', label: 'Favoris', hint: `${saved.length} produit${saved.length > 1 ? 's' : ''}`, icon: faHeart },
      { id: 'addresses', label: 'Adresses', hint: databaseAddresses.length ? `${databaseAddresses.length} enregistrée${databaseAddresses.length > 1 ? 's' : ''}` : 'Ajouter une adresse', icon: faLocationDot },
      { id: 'returns', label: 'Retours', hint: 'Signaler un problème', icon: faRotateLeft },
      { id: 'coupons', label: 'Codes promo', hint: activeCoupons.length ? `${activeCoupons.length} disponible${activeCoupons.length > 1 ? 's' : ''}` : 'Offres des boutiques', icon: faPercent },
      { id: 'notifications', label: 'Notifications', hint: unreadNotificationCount ? `${unreadNotificationCount} non lue${unreadNotificationCount > 1 ? 's' : ''}` : 'Tout est lu', icon: faBell },
      { id: 'settings', label: 'Paramètres', hint: 'Sécurité et préférences', icon: faGear },
      { id: 'support', label: 'Aide', hint: 'Service client', icon: faHeadset }
    ];
    const backTarget = accountView === 'shop' ? 'seller' : accountView === 'profile' ? profileReturnView : 'home';
    return <div className={`page-container content-page account-page${accountView === 'seller' ? ' is-seller-view' : ''}`}>
      {accountView === 'home' && <>
        <section className="card account-hero">
          <span className="avatar avatar-lg">{(profile.profilePhoto || profile.shopLogo) && !profileAvatarFailed ? <img src={profile.profilePhoto || profile.shopLogo} alt="" onError={() => setProfileAvatarFailed(true)} /> : initials || <FontAwesomeIcon icon={faUser} />}</span>
          <div className="account-hero-copy">
            <h1>Bonjour, {profile.name?.split(/\s+/)[0] || 'à vous'}</h1>
            <p>{[profile.email, profile.phone].filter(Boolean).join(' · ')}</p>
            <span className={`badge ${isSeller ? 'badge-brand' : 'badge-neutral'}`}>{isSeller ? 'Compte vendeur' : 'Compte client'}</span>
          </div>
          <button className="button button-outline" type="button" onClick={() => openProfileEditor('home')}><FontAwesomeIcon icon={faPen} /> Modifier le profil</button>
        </section>
        {adminAccess && <section className="card seller-teaser admin-teaser">
          <span className="seller-teaser-logo"><FontAwesomeIcon icon={faShieldHalved} /></span>
          <div><p className="eyebrow">Équipe SokoTN</p><h2>Administration</h2><p>{adminAccess.roleLabel} · gérez l’application selon vos permissions.</p></div>
          <div className="button-row"><button className="button button-primary" type="button" onClick={() => navigate('#/admin')}>Ouvrir l’administration<FontAwesomeIcon icon={faArrowRight} /></button></div>
        </section>}
        {profile.type === 'client' && profile.authProvider === 'google' && !profile.phone && <div className="inline-alert is-info" role="status"><FontAwesomeIcon icon={faPhone} /><p>Ajoutez votre numéro de téléphone pour faciliter vos livraisons.</p><button className="link-button" type="button" onClick={() => openProfileEditor('home')}>Ajouter</button></div>}
        {profile.type === 'client' && <section className="card seller-teaser">
          <span className="seller-teaser-logo"><FontAwesomeIcon icon={faStore} /></span>
          <div><p className="eyebrow">Devenir vendeur</p><h2>Ouvrez votre boutique sur SokoTN</h2><p>Conservez votre compte, vos commandes et vos favoris, puis commencez à vendre.</p></div>
          <div className="button-row"><button className="button button-primary" type="button" onClick={() => setAccountView('convert')}>Passer en compte vendeur<FontAwesomeIcon icon={faArrowRight} /></button></div>
        </section>}
        {isSeller && <section className="card seller-teaser">
          <span className="seller-teaser-logo">{profile.profilePhoto || profile.shopLogo ? <img src={profile.profilePhoto || profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
          <div><p className="eyebrow">Espace vendeur</p><h2>{profile.shopName || 'Ma boutique'}</h2><p>{sellerProducts.length} produit{sellerProducts.length > 1 ? 's' : ''} · {pendingSellerOrders.length} commande{pendingSellerOrders.length > 1 ? 's' : ''} à traiter · {certificationLabel}</p></div>
          <div className="button-row"><button className="button button-primary" type="button" onClick={() => openSellerView('overview')}>Gérer ma boutique<FontAwesomeIcon icon={faArrowRight} /></button><button className="button button-outline" type="button" onClick={() => openStore(profile.shopId)}>Voir ma vitrine</button></div>
        </section>}
        <nav className="shortcut-grid" aria-label="Mon compte">
          {clientShortcuts.map(item => <button className="shortcut-card" type="button" key={item.id} onClick={() => item.id === 'notifications' ? navigate('#/notifications') : setAccountView(item.id)}>
            <span className="shortcut-icon"><FontAwesomeIcon icon={item.icon} /></span>
            <span><strong>{item.label}</strong><small>{item.hint}</small></span>
            <FontAwesomeIcon className="shortcut-chevron" icon={faChevronRight} />
          </button>)}
        </nav>
        <div className="account-footer"><button className="button button-ghost danger-text" type="button" onClick={signOutAccount}><FontAwesomeIcon icon={faRightFromBracket} /> Se déconnecter</button><small>SokoTN · Version 1.1</small></div>
      </>}

      {accountView !== 'home' && accountView !== 'seller' && <header className="subview-header">
        <button className="icon-button" type="button" aria-label="Retour" onClick={() => setAccountView(backTarget)}><FontAwesomeIcon icon={faArrowLeft} /></button>
        <div><p className="eyebrow">{accountView === 'shop' ? 'Espace vendeur' : 'Mon compte'}</p><h1>{viewTitles[accountView] || 'Mon compte'}</h1></div>
      </header>}

      {accountView === 'settings' && <div className="settings-grid">
        <section className="card">
          <h2>Profil & coordonnées</h2>
          <div className="list-group">
            <button className="list-row" type="button" onClick={() => openProfileEditor('settings')}><span><strong>Informations personnelles</strong><small>Nom, téléphone, adresse et photo</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
            <button className="list-row" type="button" onClick={() => setAccountView('addresses')}><span><strong>Adresses de livraison</strong><small>Gérer vos lieux de livraison</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
            {isSeller && <button className="list-row" type="button" onClick={() => setAccountView('shop')}><span><strong>Boutique & livraison</strong><small>Coordonnées et préférences de la boutique</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
          </div>
        </section>
        <section className="card">
          <h2>Notifications</h2>
          <div className="list-group">
            <label className="list-row switch-row"><FontAwesomeIcon className="list-row-icon" icon={faBell} /><span><strong>Notifications sur cet appareil</strong><small>{pushState === 'unsupported' ? 'Non prises en charge par ce navigateur. Sur iPhone, ajoutez d’abord SokoTN à l’écran d’accueil.' : pushState === 'denied' ? 'Bloquées dans les réglages du navigateur.' : 'Nouveaux messages, commandes et mises à jour, même application fermée.'}</small></span><input type="checkbox" role="switch" aria-label="Notifications sur cet appareil" checked={pushState === 'enabled'} disabled={pushPermissionBusy || pushState === 'unsupported' || pushState === 'denied' || !isPushSupported()} onChange={event => void setPushNotifications(event.target.checked)} /><span className="switch" aria-hidden="true" /></label>
            {profile.type !== 'vendeur' && <label className="list-row switch-row"><FontAwesomeIcon className="list-row-icon" icon={faUser} /><span><strong>Visible par les boutiques</strong><small>Les vendeurs voient votre nom et votre photo et peuvent vous écrire. Votre téléphone et votre adresse restent privés.</small></span><input type="checkbox" role="switch" aria-label="Visible par les boutiques" checked={profile.discoverable !== false} onChange={event => void setDiscoverable(event.target.checked)} /><span className="switch" aria-hidden="true" /></label>}
          </div>
          <small className="muted-text">Activez les notifications sur chaque téléphone ou ordinateur où vous utilisez SokoTN.</small>
        </section>
        <section className="card install-card">
          <h2>Application sur le téléphone</h2>
          {isInstalledApp()
            ? <p className="muted-text">SokoTN est installé sur cet appareil. Vous l’ouvrez depuis son icône, comme une application.</p>
            : <><p className="muted-text">Ajoutez SokoTN à votre écran d’accueil : il s’ouvre en plein écran comme une application, sans magasin d’applications.</p><InstallButton className="button button-primary" /></>}
        </section>
        <section className="card">
          <h2>Devise d’affichage</h2>
          <label>Afficher les prix en<select value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}>{CURRENCY_MODES.map(mode => <option value={mode.id} key={mode.id}>{mode.label}</option>)}</select></label>
          <small className="muted-text">« Devise du vendeur » affiche chaque prix tel que la boutique l’a fixé. Les conversions utilisent le taux de change de chaque vendeur.</small>
        </section>
        <section className="card">
          <h2>Sécurité</h2>
          <form className="stack" onSubmit={submitPasswordChange}>
            <PasswordField id="settings-new-password" label="Nouveau mot de passe" name="newPassword" minLength="8" autoComplete="new-password" placeholder="8 caractères minimum" />
            <PasswordField id="settings-confirm-password" label="Confirmer le mot de passe" name="confirmPassword" minLength="8" autoComplete="new-password" placeholder="Répéter le mot de passe" />
            <button className="button button-primary" type="submit" disabled={settingsSaving}>{settingsSaving ? 'Enregistrement…' : 'Mettre à jour le mot de passe'}</button>
          </form>
        </section>
        <div className="settings-footer"><button className="button button-outline danger-text" type="button" onClick={signOutAccount}><FontAwesomeIcon icon={faRightFromBracket} /> Se déconnecter</button></div>
      </div>}

      {accountView === 'convert' && profile.type === 'client' && <form className="card profile-form" onSubmit={submitSellerConversion}>
        <div className="auth-section-title"><span><FontAwesomeIcon icon={faStore} /></span><div><strong>Informations de la boutique</strong><small>Votre compte client reste actif : commandes, favoris et messages sont conservés.</small></div></div>
        <div className="form-grid">
          <label>Nom de la boutique<input name="shopName" required placeholder="Ex. Boutique du Centre" /></label>
          <label>Téléphone de la boutique<input name="shopPhone" type="tel" required defaultValue={profile.phone || ''} placeholder="+243 812 345 678" /></label>
          <label>Ville<input name="shopLocation" defaultValue="Goma" /></label>
          <label>Adresse de la boutique<input name="shopAddress" defaultValue={profile.homeAddress || ''} placeholder="Avenue, numéro, repère" /></label>
          <label>Catégorie principale<select name="shopCategory" required defaultValue=""><option value="" disabled>Choisir une catégorie</option>{MENU_CATEGORIES.map(category => <option key={category.id} value={category.shopCategoryId}>{category.label}</option>)}</select></label>
          <label>Numéro d’entreprise<input name="shopBusinessId" placeholder="RCCM, patente ou autre identifiant (facultatif)" /></label>
          <label className="form-span">Présentation<textarea name="shopDescription" rows="3" placeholder="Ce que vous vendez, depuis quand, ce qui vous distingue…" /></label>
          <label className="form-span">Services proposés<textarea name="shopServices" rows="2" placeholder="Séparés par des virgules : livraison, réparation, conseil…" /></label>
        </div>
        {profileSyncStatus === 'error' && <p className="inline-alert" role="alert"><FontAwesomeIcon icon={faTriangleExclamation} /> {profileSyncError || 'La conversion n’a pas pu être enregistrée.'}</p>}
        <div className="form-actions">
          <button className="button button-outline" type="button" onClick={() => setAccountView('home')}>Annuler</button>
          <button className="button button-primary" type="submit" disabled={profileSyncStatus === 'saving'}>{profileSyncStatus === 'saving' ? 'Conversion…' : 'Créer ma boutique'}</button>
        </div>
      </form>}

      {(accountView === 'profile' || accountView === 'shop') && <form className="card profile-form" onSubmit={submitProfileForm}>
        {accountView === 'profile' && isSeller && <ProfileCover />}
        {accountView === 'profile' && <div className="profile-photo-row">
          <label className="avatar-picker" aria-label="Changer la photo de profil">
            <span className="avatar avatar-lg">{profilePhotoPreview || ((profile.profilePhoto || profile.shopLogo) && !profileAvatarFailed) ? <img src={profilePhotoPreview || profile.profilePhoto || profile.shopLogo} alt="" /> : initials || <FontAwesomeIcon icon={faUser} />}</span>
            <span className="avatar-picker-icon"><FontAwesomeIcon icon={faCamera} /></span>
            <input name="profilePhoto" type="file" accept="image/*" onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (!file) { setProfilePhotoPreview(''); return; }
              readStoryPhoto(file).then(setProfilePhotoPreview).catch(error => setNotice(error.message));
            }} />
          </label>
          <div><strong>Photo de profil</strong><small className="muted-text">{isSeller ? 'Elle représente aussi votre boutique : vitrine, stories, produits et messagerie. ' : ''}JPEG ou PNG, 8 Mo maximum.</small></div>
        </div>}
        <div className="form-grid">
          {accountView === 'profile' && <>
            <label>Nom complet<input name="name" required defaultValue={profile.name} autoComplete="name" /></label>
            <label>Téléphone<input name="phone" type="tel" defaultValue={profile.phone || ''} autoComplete="tel" required={isSeller} placeholder="+243 812 345 678" /></label>
            <label>Adresse e-mail<input value={profile.email || ''} readOnly /></label>
            <label>Ville<input value={profile.shopLocation || 'Goma'} readOnly /></label>
            <label className="form-span">Adresse de domicile<input name="homeAddress" defaultValue={profile.homeAddress || ''} placeholder="Avenue, numéro, repère · Goma" /></label>
          </>}
          {accountView === 'shop' && isSeller && <>
            <label>Nom de la boutique<input name="shopName" required defaultValue={profile.shopName || ''} /></label>
            <label>Téléphone de la boutique<input name="shopPhone" type="tel" defaultValue={profile.shopPhone || ''} required /></label>
            <label>Adresse de la boutique<input name="shopAddress" defaultValue={profile.shopAddress || ''} placeholder="Adresse et repère à Goma" /></label>
            <label>Catégorie<select name="shopCategory" defaultValue={profile.shopCategory || ''}><option value="">Choisir une catégorie</option>{MENU_CATEGORIES.map(category => <option key={category.id} value={category.shopCategoryId}>{category.label}</option>)}</select></label>
            <label className="form-span">Présentation de la boutique<textarea name="shopDescription" rows="3" defaultValue={profile.shopDescription || ''} placeholder="Ce que vous vendez, depuis quand, ce qui vous distingue…" /></label>
            <label className="form-span">Services proposés<textarea name="shopServices" rows="2" defaultValue={profile.shopServices || ''} placeholder="Séparés par des virgules : livraison, réparation, conseil…" /></label>
            <div className="form-span shop-photo-note"><span className="avatar">{profile.profilePhoto || profile.shopLogo ? <img src={profile.profilePhoto || profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span><span><strong>Photo de la boutique</strong><small>Votre boutique utilise votre photo de profil.</small></span><button className="button button-outline button-sm" type="button" onClick={() => openProfileEditor('seller')}><FontAwesomeIcon icon={faCamera} /> Changer</button></div>
            <div className="form-span shop-photo-note"><span className="avatar"><FontAwesomeIcon icon={faStore} /></span><span><strong>Vitrine</strong><small>Bannière, accroche, couleur et produits vedettes.</small></span><button className="button button-outline button-sm" type="button" onClick={() => { setStorefrontEditing(true); openStore(profile.shopId); }}>Personnaliser</button></div>
            <fieldset className="form-span fieldset">
              <legend>Livraison</legend>
              <label>Politique de livraison<textarea name="shopDeliveryPolicy" rows="3" defaultValue={profile.shopDeliveryPolicy || ''} placeholder="Délais, frais, conditions…" /></label>
              {profile.shopExchangeRate != null && <label>Taux de change de la boutique<span className="input-affix"><span>1 $ =</span><input name="shopExchangeRate" type="number" min="1" step="1" inputMode="numeric" required defaultValue={Math.round(profile.shopExchangeRate)} /><span>FC</span></span><small>Utilisé pour convertir vos prix quand un client affiche une autre devise. Vos prix en dollars sont recalculés en FC pour les commandes.</small></label>}
            </fieldset>
            <fieldset className="form-span fieldset">
              <legend>Paiements acceptés</legend>
              <div className="checkbox-row">
                <label className="checkbox"><input name="shopAcceptsCash" type="checkbox" defaultChecked={profile.shopAcceptsCash !== false} /> Cash à la livraison</label>
                <label className="checkbox"><input name="shopAcceptsMobileMoney" type="checkbox" defaultChecked={profile.shopAcceptsMobileMoney} /> Mobile Money</label>
                <label className="checkbox"><input name="shopAcceptsCredit" type="checkbox" defaultChecked={profile.shopAcceptsCredit} /> Paiement à crédit</label>
              </div>
            </fieldset>
            <fieldset className="form-span fieldset">
              <legend>Localisation sur la carte</legend>
              <div className="form-grid">
                <label>Latitude<input name="shopLatitude" type="number" step="any" defaultValue={profile.shopLatitude ?? ''} placeholder="-1.67…" /></label>
                <label>Longitude<input name="shopLongitude" type="number" step="any" defaultValue={profile.shopLongitude ?? ''} placeholder="29.22…" /></label>
              </div>
              <button className="link-button" type="button" onClick={event => { const form = event.currentTarget.closest('form'); if (!navigator.geolocation) { setNotice('La géolocalisation n’est pas disponible sur cet appareil.'); return; } navigator.geolocation.getCurrentPosition(position => { form.elements.shopLatitude.value = position.coords.latitude.toFixed(6); form.elements.shopLongitude.value = position.coords.longitude.toFixed(6); setNotice('Position de la boutique renseignée.'); }, () => setNotice('Position indisponible. Saisissez les coordonnées de votre boutique.'), { enableHighAccuracy: true, timeout: 10000 }); }}><FontAwesomeIcon icon={faLocationDot} /> Utiliser ma position actuelle</button>
            </fieldset>
            <fieldset className="form-span fieldset">
              <legend>Assistant automatique & confidentialité</legend>
              <label className="checkbox"><input name="shopAIEnabled" type="checkbox" defaultChecked={profile.shopAI?.enabled} /> Répondre automatiquement aux clients</label>
              <label>Informations pour l’assistant<textarea name="shopAIInstructions" rows="3" defaultValue={profile.shopAI?.instructions || ''} placeholder="Horaires, prix, services et conditions de vente…" /></label>
              <label>Politique de confidentialité<textarea name="shopPrivacyPolicy" rows="2" defaultValue={profile.shopPrivacyPolicy || ''} placeholder="Comment vous utilisez les coordonnées des clients…" /></label>
              <input type="hidden" name="shopAIPrivacy" value={profile.shopAI?.policy || ''} />
            </fieldset>
          </>}
        </div>
        {profileSyncStatus === 'error' && <p className="inline-alert" role="alert"><FontAwesomeIcon icon={faTriangleExclamation} /> {profileSyncError || 'L’enregistrement a échoué. Vérifiez les champs puis réessayez.'}</p>}
        <div className="form-actions">
          <button className="button button-outline" type="button" onClick={() => setAccountView(backTarget)}>Annuler</button>
          <button className="button button-primary" type="submit" disabled={profileSyncStatus === 'saving'}>{profileSyncStatus === 'saving' ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>}

      {isSeller && accountView === 'seller' && <div className="seller-layout">
        <aside className="seller-sidebar">
          <div className="seller-sidebar-head">
            <span className="seller-teaser-logo">{profile.profilePhoto || profile.shopLogo ? <img src={profile.profilePhoto || profile.shopLogo} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
            <div><strong>{profile.shopName || 'Ma boutique'}</strong><small>{certificationLabel}</small></div>
          </div>
          <nav className="seller-nav" aria-label="Gestion de la boutique">
            {sellerNavigation.map(item => <button key={item.id} type="button" className={sellerView === item.id ? 'is-active' : ''} aria-current={sellerView === item.id ? 'page' : undefined} onClick={() => openSellerView(item.id)}>
              <FontAwesomeIcon icon={item.icon} /><span>{item.label}</span>{item.count ? <b className="count-pill">{item.count}</b> : null}
            </button>)}
          </nav>
          <button className="button button-primary button-block seller-sidebar-store" type="button" onClick={() => { setStorefrontEditing(true); openStore(profile.shopId); }}><FontAwesomeIcon icon={faPen} /> Personnaliser ma vitrine</button>
          <button className="button button-outline button-block" type="button" onClick={() => openStore(profile.shopId)}><FontAwesomeIcon icon={faStore} /> Voir ma vitrine</button>
        </aside>

        <section className="seller-content">
          {sellerView === 'overview' && <>
            <div className="seller-content-head"><div><p className="eyebrow">Tableau de bord</p><h1>Bonjour, {profile.name?.split(/\s+/)[0]}</h1></div><div className="button-row"><button className="button button-primary" type="button" onClick={() => openSellerView('products')}><FontAwesomeIcon icon={faPlus} /> Ajouter un produit</button><button className="button button-outline" type="button" onClick={() => setStoryComposerOpen(true)}><FontAwesomeIcon icon={faCamera} /> Story</button></div></div>
            <SellerDashboard days={dashboardDays} onDaysChange={setDashboardDays} dashboard={dashboard} openSellerView={openSellerView} />
            <div className="seller-overview-grid">
              <section className="card">
                <h2>À faire</h2>
                <div className="list-group">
                  <button className="list-row" type="button" onClick={() => openSellerView('orders')}><FontAwesomeIcon className="list-row-icon" icon={faClipboardList} /><span><strong>{pendingSellerOrders.length ? `${pendingSellerOrders.length} commande(s) à traiter` : 'Aucune commande en attente'}</strong><small>Confirmer, préparer et expédier</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                  {lateOrders.length > 0 && <button className="list-row is-urgent" type="button" onClick={() => openSellerView('orders')}><FontAwesomeIcon className="list-row-icon" icon={faTriangleExclamation} /><span><strong>{lateOrders.length} commande(s) en retard</strong><small>Le client attend : mettez à jour le statut</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                  <button className="list-row" type="button" onClick={() => openSellerView('inventory')}><FontAwesomeIcon className="list-row-icon" icon={faBoxOpen} /><span><strong>{lowStockProducts.length ? `${lowStockProducts.length} produit(s) en stock faible` : 'Stock suffisant'}</strong><small>Moins de 5 unités disponibles</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                  {pendingReturns.length > 0 && <button className="list-row" type="button" onClick={() => openSellerView('returns')}><FontAwesomeIcon className="list-row-icon" icon={faRotateLeft} /><span><strong>{pendingReturns.length} litige(s) à traiter</strong><small>Répondez sous 48 h, sinon le client peut saisir SokoTN</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                  {certification !== 'certified' && <button className="list-row" type="button" onClick={() => openSellerView('kyc')}><FontAwesomeIcon className="list-row-icon" icon={faIdCard} /><span><strong>{certification === 'review' ? 'Certification en cours d’examen' : 'Faire certifier ma boutique'}</strong><small>Le badge « Certifiée » rassure les clients</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                  {!(profile.profilePhoto || profile.shopLogo) && <button className="list-row" type="button" onClick={() => openProfileEditor('seller')}><FontAwesomeIcon className="list-row-icon" icon={faCamera} /><span><strong>Ajouter une photo de profil</strong><small>Elle s’affiche sur votre vitrine, vos produits et vos stories</small></span><FontAwesomeIcon icon={faChevronRight} /></button>}
                  <button className="list-row" type="button" onClick={() => { setStorefrontEditing(true); openStore(profile.shopId); }}><FontAwesomeIcon className="list-row-icon" icon={faStore} /><span><strong>Personnaliser ma vitrine</strong><small>Bannière, accroche, couleur et produits vedettes, en quelques clics</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
                </div>
              </section>
              <section className="card">
                <div className="card-head"><h2>Commandes récentes</h2><button className="text-link" type="button" onClick={() => openSellerView('orders')}>Tout voir<FontAwesomeIcon icon={faArrowRight} /></button></div>
                {sellerOrders.length ? <div className="list-group">{sellerOrders.slice(0, 5).map(order => <button className="list-row" type="button" key={order.id} onClick={() => openSellerView('orders')}><span><strong>#{order.id.slice(-8).toUpperCase()} · {order.recipient_name || 'Client'}</strong><small>{new Date(order.created_at).toLocaleDateString('fr-FR')} · {money(order.total_fc)}</small></span><span className={`status-pill status-${order.status}`}>{ORDER_STATUS_LABELS[order.status] || order.status}</span></button>)}</div> : <p className="muted-text">Les commandes de votre boutique apparaîtront ici.</p>}
              </section>
            </div>
          </>}

          {sellerView === 'inventory' && <>
            <div className="seller-content-head"><div><p className="eyebrow">Catalogue</p><h1>Mes produits <span className="title-count">{sellerProducts.length}</span></h1></div><button className="button button-primary" type="button" onClick={() => openSellerView('products')}><FontAwesomeIcon icon={faPlus} /> Ajouter un produit</button></div>
            {catalogStatus === 'loading' ? <p className="muted-text" role="status">Chargement de l’inventaire…</p>
              : catalogStatus === 'error' ? <p className="inline-alert" role="alert">Impossible de charger l’inventaire. Vérifiez votre connexion et réessayez.</p>
                : sellerProducts.length ? <div className="card inventory-list">{sellerProducts.map(item => <form className="inventory-row" key={item.id} onSubmit={event => saveSellerInventory(event, item)}>
                  <span className="inventory-thumb">{item.image ? <img src={productImageSource(item.image, 160)} alt="" /> : <FontAwesomeIcon icon={faStore} />}</span>
                  <div className="inventory-info"><strong>{item.name}</strong><small>{Number(item.views || 0)} vue(s) · {item.stock != null && Number(item.stock) <= 0 ? <b className="danger-text">Épuisé</b> : item.stock != null && Number(item.stock) < 5 ? <b className="warning-text">Stock faible</b> : 'En stock'}</small></div>
                  <label className="inventory-field">Prix ({schemaFeatures.productCurrency && item.currency === 'USD' ? '$' : 'FC'})<input name="price" type="number" min="0.01" step="0.01" required defaultValue={schemaFeatures.productCurrency ? item.priceAmount : item.price} /></label>
                  <label className="inventory-field">Stock<input name="stock" type="number" min="0" step="1" required defaultValue={item.stock ?? 0} /></label>
                  <div className="inventory-actions">
                    <button className="button button-primary button-sm" name="action" value="save" type="submit">Enregistrer</button>
                    <button className="button button-outline button-sm" type="button" onClick={() => { setSellerProductEditing(item); setSellerView('products'); }}><FontAwesomeIcon icon={faPen} /> Modifier</button>
                    <button className="button button-ghost button-sm" name="action" value="archive" type="submit">Archiver</button>
                    <button className="icon-button is-danger" name="action" value="delete" type="submit" aria-label={`Supprimer ${item.name}`} title="Supprimer"><FontAwesomeIcon icon={faTrash} /></button>
                  </div>
                </form>)}</div>
                  : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faBoxOpen} /></span><h3>Aucun produit publié</h3><p>Ajoutez votre premier produit pour l’afficher dans le catalogue.</p><button className="button button-primary" type="button" onClick={() => openSellerView('products')}>Ajouter un produit</button></div>}
          </>}

          {sellerView === 'products' && <>
            <div className="seller-content-head"><div><p className="eyebrow">Catalogue</p><h1>{sellerProductEditing ? 'Modifier le produit' : 'Ajouter un produit'}</h1></div></div>
            <form className="card seller-product-form" key={sellerProductEditing?.id || 'seller-product-new'} onSubmit={submitProduct}>
              <div className="form-grid">
                <label className="form-span">Nom du produit<input name="name" required maxLength="120" defaultValue={sellerProductEditing?.name || ''} placeholder="Ex. Huile de palme 5 L" /></label>
                <label>Catégorie<select name="cat" defaultValue={sellerProductEditing?.cat || CATEGORIES[0].id}>{CATEGORIES.map(category => <option value={category.id} key={category.id}>{category.label}</option>)}</select></label>
                <label>Stock disponible<input name="stock" type="number" min="0" required defaultValue={sellerProductEditing?.stock ?? 1} /></label>
                <label>Prix de vente<span className="price-currency-field"><input name="price" type="number" min="0.01" step="0.01" required defaultValue={sellerProductEditing ? (schemaFeatures.productCurrency ? sellerProductEditing.priceAmount : sellerProductEditing.price) : ''} placeholder="Ex. 25000" /><select name="currency" aria-label="Devise du prix" defaultValue={schemaFeatures.productCurrency ? sellerProductEditing?.currency || 'FC' : 'FC'}><option value="FC">FC</option><option value="USD" disabled={!schemaFeatures.productCurrency}>$ USD</option></select></span><small>{schemaFeatures.productCurrency ? `Le prix s’affiche dans cette devise. Conversion au taux de votre boutique (1 $ = ${Math.round(profile?.shopExchangeRate || DEFAULT_RATE).toLocaleString('fr-FR')} FC).` : 'Les prix en dollars seront disponibles après la mise à jour du serveur.'}</small></label>
                <label>Prix avant promotion<input name="originalPrice" type="number" min="0.01" step="0.01" defaultValue={sellerProductEditing ? ((schemaFeatures.productCurrency ? sellerProductEditing.originalPriceAmount : sellerProductEditing.originalPrice) || '') : ''} placeholder="Facultatif, même devise" /></label>
                <label>Fin de la promotion<input name="promotionEndsAt" type="datetime-local" defaultValue={sellerProductEditing?.promotionEndsAt ? new Date(sellerProductEditing.promotionEndsAt).toISOString().slice(0, 16) : ''} /></label>
                <label className="form-span">Description<textarea name="description" rows="4" defaultValue={sellerProductEditing?.desc || ''} placeholder="Caractéristiques, état, taille, garantie…" /></label>
                <label className="form-span file-field">Photos (2 maximum)<input name="images" type="file" accept="image/*" multiple /><small>{sellerProductEditing?.images?.length ? `${sellerProductEditing.images.length} photo(s) actuelle(s). Choisissez de nouveaux fichiers pour les remplacer.` : 'JPEG ou PNG, 8 Mo maximum par photo. La première sera la photo principale.'}</small></label>
                <fieldset className="form-span fieldset">
                  <legend>Délai de livraison</legend>
                  <div className="checkbox-row">
                    <label className="checkbox"><input type="radio" name="delivery" value="same" defaultChecked={sellerProductEditing?.delivery?.sameDay !== false} /> Le jour même</label>
                    <label className="checkbox"><input type="radio" name="delivery" value="custom" defaultChecked={sellerProductEditing?.delivery?.sameDay === false} /> Délai estimé :</label>
                    <span className="inline-range"><input aria-label="Délai minimum en jours" name="min" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.min || 2} /> à <input aria-label="Délai maximum en jours" name="max" type="number" min="1" defaultValue={sellerProductEditing?.delivery?.max || 3} /> jours</span>
                  </div>
                </fieldset>
              </div>
              <div className="form-actions">
                <button className="button button-outline" type="button" onClick={() => { setSellerProductEditing(null); setSellerView('inventory'); }}>Annuler</button>
                <button className="button button-primary" type="submit" disabled={productSubmitting}>{productSubmitting ? 'Publication…' : sellerProductEditing ? 'Enregistrer les modifications' : 'Publier le produit'}</button>
              </div>
            </form>
          </>}

          {sellerView === 'orders' && <OrderHistory sellerOnly={true} />}

          {sellerView === 'stories' && <>
            <div className="seller-content-head"><div><p className="eyebrow">Marketing</p><h1>Stories</h1><p className="muted-text">Partagez vos nouveautés en photo ou vidéo. Elles restent visibles 24 heures.</p></div><button className="button button-primary" type="button" onClick={() => setStoryComposerOpen(true)}><FontAwesomeIcon icon={faPlus} /> Créer une story</button></div>
            {ownStoryGroup.length
              ? <button className="card list-row story-summary" type="button" onClick={() => openStoriesFor(ownStoryGroup[0])}><span className="inventory-thumb">{ownStoryGroup.at(-1).mediaType === 'video' ? <video src={ownStoryGroup.at(-1).image} muted playsInline /> : <img src={imageSource(ownStoryGroup.at(-1).image, 160)} alt="" />}</span><span><strong>{ownStoryGroup.length} story{ownStoryGroup.length > 1 ? 's' : ''} en ligne</strong><small>Voir les vues, j’aime et favoris</small></span><FontAwesomeIcon icon={faChevronRight} /></button>
              : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faCamera} /></span><h3>Aucune story active</h3><p>Votre prochaine story apparaîtra en haut de la page d’accueil.</p></div>}
          </>}

          {sellerView === 'kyc' && <>
            <div className="seller-content-head"><div><p className="eyebrow">Confiance</p><h1>Certification de la boutique</h1></div></div>
            <section className="card certification-card">
              <div className={`certification-status is-${certification}`}><FontAwesomeIcon icon={certification === 'certified' ? faCircleCheck : faIdCard} /><div><strong>{certificationLabel}</strong><small>Les justificatifs sont transmis dans un espace privé et examinés par l’équipe SokoTN.</small></div></div>
              {certification !== 'certified' && <CertificationEligibility status={certification}>{() => <form className="stack" onSubmit={event => submitCertification(event, { supabase, profile, setNotice, setCertification, setProfile })}>
                <div className="kyc-intro">
                  <strong>Pourquoi se faire certifier ?</strong>
                  <p>Le badge « Certifiée » montre aux clients que SokoTN a vérifié votre identité, votre activité et votre sérieux. Pas besoin de RCCM ni de patente : une pièce d’identité courante suffit. L’équipe vous appellera avant de décider.</p>
                </div>
                <KycUploads defaults={{ phone: profile.phone, name: profile.name }} />
                <label>N° RCCM ou Id. Nat. <small className="muted-text">(facultatif)</small><input name="businessId" defaultValue={profile.shopBusinessId || ''} placeholder="Seulement si votre activité est enregistrée" /></label>
                <button className="button button-primary" type="submit" disabled={certification === 'review'}>{certification === 'review' ? 'Examen en cours' : certification === 'rejected' ? 'Renvoyer les justificatifs' : 'Envoyer le dossier'}</button>
              </form>}</CertificationEligibility>}
            </section>
          </>}

          {sellerView === 'reviews' && <SellerReviews onNotice={setNotice} />}
          {sellerView === 'finance' && <SellerPayoutCenter supabase={supabase} requests={sellerPayoutRequests} onChange={setSellerPayoutRequests} onNotice={setNotice} />}
          {sellerView === 'coupons' && <SellerCouponManager supabase={supabase} shopId={profile.shopId} onNotice={setNotice} />}
          {sellerView === 'returns' && <DisputeCenter mode="seller" orders={sellerOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} />}
        </section>
      </div>}

      {accountView === 'orders' && <OrderHistory />}
      {accountView === 'favorites' && <SavedPage embedded={true} />}
      {accountView === 'returns' && <DisputeCenter mode="buyer" orders={databaseOrders} requests={accountReturns} onChange={setAccountReturns} onNotice={setNotice} />}
      {accountView === 'addresses' && <AddressBook supabase={supabase} userId={profile.id} addresses={databaseAddresses} onChange={setDatabaseAddresses} onNotice={setNotice} />}
      {accountView === 'wallets' && <SavedMobileWallets supabase={supabase} userId={profile.id} wallets={savedMobileWallets} onChange={setSavedMobileWallets} onNotice={setNotice} />}
      {accountView === 'coupons' && <CouponWallet coupons={activeCoupons} />}
      {accountView === 'support' && <section className="card support-card">
        <span className="empty-state-icon"><FontAwesomeIcon icon={faHeadset} /></span>
        <h2>Besoin d’aide ?</h2>
        <p>Pour une question sur une commande, contactez d’abord la boutique concernée depuis la messagerie. Pour tout autre problème, l’équipe SokoTN vous accueille :</p>
        <address>Mabanga Nord, Osso 2, n° 226 — Rue Maman Gouverneur, Goma (RDC)</address>
        {(appSettings?.support?.email || appSettings?.support?.whatsapp || appSettings?.support?.phone) && <div className="support-contacts">
          {appSettings.support.whatsapp && <a className="support-contact" href={`https://wa.me/${appSettings.support.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer"><FontAwesomeIcon icon={faCommentDots} /><span><strong>WhatsApp</strong><small>{appSettings.support.whatsapp}</small></span></a>}
          {appSettings.support.phone && <a className="support-contact" href={`tel:${appSettings.support.phone.replace(/\s+/g, '')}`}><FontAwesomeIcon icon={faHeadset} /><span><strong>Téléphone</strong><small>{appSettings.support.phone}</small></span></a>}
          {appSettings.support.email && <a className="support-contact" href={`mailto:${appSettings.support.email}`}><FontAwesomeIcon icon={faEnvelope} /><span><strong>E-mail</strong><small>{appSettings.support.email}</small></span></a>}
        </div>}
        <div className="button-row"><button className="button button-primary" type="button" onClick={() => navigate('#/messages')}><FontAwesomeIcon icon={faCommentDots} /> Ouvrir la messagerie</button><button className="button button-outline" type="button" onClick={() => setAccountView('orders')}>Mes commandes</button></div>
      </section>}
    </div>;
  }

  return <div className="auth-page">
    <div className="auth-layout">
      <aside className="auth-hero" style={{ backgroundImage: `url("${unsplash('photo-1556742049-0cfed4f6a45d', 1400)}")` }}>
        <a className="auth-brand" href="#/" aria-label="SokoTN, accueil"><img src={logo} alt="SokoTN" /></a>
        <div className="auth-hero-copy">
          <span className="auth-location"><FontAwesomeIcon icon={faLocationDot} /> Goma, RDC <i /> Le marché local</span>
          <p className="auth-kicker">ACHETEZ LOCAL. AVANCEZ ENSEMBLE.</p>
          <h1>Le commerce local,<br /><em>autrement.</em></h1>
          <p className="auth-hero-description">Découvrez les boutiques près de chez vous, échangez avec les vendeurs et trouvez ce qu’il vous faut, simplement.</p>
        </div>
        <div className="auth-hero-footer">
          <span className="auth-trust-mark"><FontAwesomeIcon icon={faCircleCheck} /></span>
          <span><strong>Le marché de Goma à portée de main</strong><small>Une expérience pensée pour les achats du quotidien.</small></span>
        </div>
      </aside>

      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-panel-top">
          <a className="auth-mobile-brand" href="#/" aria-label="Retour à l’accueil SokoTN" onClick={event => { event.preventDefault(); resetAuthForm(); navigate('#/'); }}><img src={logo} alt="SokoTN" /></a>
          <a className="auth-back-link" href="#/" onClick={event => { event.preventDefault(); resetAuthForm(); navigate('#/'); }}><FontAwesomeIcon icon={faArrowRight} /> Retour au marché</a>
        </div>
        <div className="auth-panel-body">
          <div className="auth-heading">
            <p className="auth-eyebrow">{passwordRecoveryMode ? 'SÉCURITÉ DU COMPTE' : accountMode === 'register' ? (accountType === 'vendeur' ? 'ESPACE PROFESSIONNEL' : 'VOTRE ESPACE SOKOTN') : 'VOTRE ESPACE SOKOTN'}</p>
            <h2 id="auth-title">{passwordRecoveryMode === 'request' ? 'Mot de passe oublié ?' : passwordRecoveryMode === 'update' ? 'Choisissez un nouveau mot de passe' : passwordRecoveryMode === 'sent' ? 'Consultez votre boîte mail' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Ouvrez votre boutique' : 'Créez votre compte') : 'Heureux de vous revoir'}</h2>
            <p>{passwordRecoveryMode ? 'Nous vous accompagnons pour retrouver l’accès à votre compte SokoTN.' : accountMode === 'register' ? (accountType === 'vendeur' ? 'Présentez votre activité aux clients de votre région.' : 'Quelques informations et vous êtes prêt à découvrir le marché.') : 'Connectez-vous pour retrouver vos achats, favoris et messages.'}</p>
          </div>

          {!passwordRecoveryMode && <>
          <div className="auth-tabs" aria-label="Choisir une action">
            <button type="button" aria-pressed={accountMode === 'login'} className={accountMode === 'login' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'login' })}>Se connecter</button>
            <button type="button" aria-pressed={accountMode === 'register'} className={accountMode === 'register' ? 'active' : ''} onClick={() => resetAuthForm({ mode: 'register' })}>Créer un compte</button>
          </div>

          <form key={`${accountMode}-${accountType}-${authFormVersion}`} className="account-form auth-form" onSubmit={submitAccount}>
            {accountMode === 'register' && <label className="account-field-full">Nom complet<input name="name" autoComplete="name" required placeholder="Votre nom" /></label>}

            {accountMode === 'register' && accountType === 'vendeur' && <div className="auth-seller-fields account-field-full">
              <div className="auth-section-title"><span><FontAwesomeIcon icon={faStore} /></span><div><strong>Votre boutique</strong><small>Les autres informations se complètent plus tard.</small></div></div>
              <label>Nom de la boutique<input name="shopName" autoComplete="organization" required placeholder="Ex. Boutique du Centre" /></label>
              <label>Catégorie principale<select name="shopCategory" required defaultValue=""><option value="" disabled>Choisir une catégorie</option>{MENU_CATEGORIES.map(category => <option value={category.shopCategoryId} key={category.id}>{category.label}</option>)}</select></label>
            </div>}

            <label className="account-field-full"><span className="auth-field-label"><FontAwesomeIcon icon={faEnvelope} aria-hidden="true" />Adresse e-mail</span><input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label>
            {accountMode === 'register' && <label className="account-field-full">Numéro de téléphone<input name="phone" type="tel" autoComplete="tel" inputMode="tel" required placeholder="+243 812 345 678" aria-describedby="signup-phone-hint" /><small id="signup-phone-hint">Ex. +243 812 345 678 ou 0812 345 678.</small></label>}
            <PasswordField id="account-password" className="account-field-full" label="Mot de passe" name="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} minLength={accountMode === 'register' ? 8 : undefined} required placeholder={accountMode === 'register' ? '8 caractères minimum' : 'Votre mot de passe'} />
            {accountMode === 'register' && <label className="auth-consent account-field-full"><input type="checkbox" name="acceptTerms" required /><span>J’accepte les <a href="#/legal/conditions" target="_blank" rel="noopener">conditions d’utilisation</a> et la <a href="#/legal/confidentialite" target="_blank" rel="noopener">politique de confidentialité</a>{accountType === 'vendeur' ? ', y compris les engagements des boutiques' : ''}.</span></label>}
            <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? (accountMode === 'register' ? 'Création du compte…' : 'Connexion…') : accountMode === 'register' ? 'Créer mon compte' : 'Se connecter'}{!accountSubmitting && <FontAwesomeIcon icon={faArrowRight} />}</button>
          </form>

          {accountMode === 'login' && <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login', recoveryMode: 'request' })}>Mot de passe oublié ?</button>}
          {!(accountMode === 'register' && accountType === 'vendeur') && <>
            <div className="oauth-divider"><span>ou continuer avec</span></div>
            <button className="google-signin account-field-full" type="button" onClick={signInWithGoogle} disabled={authProviderLoading} aria-busy={authProviderLoading}>
              <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#4285F4" d="M43.6 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11c-.5 2.7-2 5-4.3 6.5v5.3h7c4.1-3.8 6.4-9.4 6.4-15.8z" />
                <path fill="#34A853" d="M24 44c5.9 0 10.8-2 14.4-5.3l-7-5.3c-1.9 1.3-4.3 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.6v5.5C8.2 39.2 15.5 44 24 44z" />
                <path fill="#FBBC05" d="M11.8 26.5c-.4-1.3-.7-2.7-.7-4.5s.3-3.2.7-4.5v-5.5H4.6C3.3 14.7 2.5 18.2 2.5 22s.8 7.3 2.1 10.5l7.2-5.5z" />
                <path fill="#EA4335" d="M24 8c3.2 0 6 1.1 8.3 3.3l6.2-6.2C34.8 1.9 29.9 0 24 0 15.5 0 8.2 4.8 4.6 11.7l7.2 5.5C13.5 11.8 18.3 8 24 8z" />
              </svg>
              <span>{authProviderLoading ? 'Connexion à Google…' : accountMode === 'login' ? 'Se connecter avec Google' : 'Continuer avec Google'}</span>
              {!authProviderLoading && <FontAwesomeIcon className="google-button-arrow" icon={faArrowRight} />}
            </button>
          </>}
          {accountMode === 'register' && accountType === 'client' && <aside className="auth-vendor-promo">
            <span className="auth-vendor-promo-icon" aria-hidden="true"><FontAwesomeIcon icon={faStore} /></span>
            <div className="auth-vendor-promo-copy">
              <p className="auth-vendor-promo-eyebrow">Vous êtes commerçant ?</p>
              <h3>Présentez votre boutique</h3>
              <p>Rejoignez SokoTN et faites découvrir vos produits aux clients de votre région.</p>
            </div>
            <button type="button" className="auth-vendor-promo-action" onClick={() => {
              resetAuthForm({ mode: 'register', type: 'vendeur' });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}>Créer un compte vendeur<FontAwesomeIcon icon={faArrowRight} /></button>
          </aside>}
          </>}

          {passwordRecoveryMode === 'request' && <form className="account-form auth-form" onSubmit={sendPasswordRecovery}>
            <label className="account-field-full">Adresse e-mail<input name="email" type="email" autoComplete="email" required placeholder="vous@exemple.com" /></label>
            <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? 'Envoi en cours…' : 'Envoyer le lien de réinitialisation'}</button>
            <button className="auth-vendor-link" type="button" onClick={() => resetAuthForm({ mode: 'login' })}>Retour à la connexion</button>
          </form>}

          {passwordRecoveryMode === 'sent' && <div className="auth-confirmation account-field-full" role="status">
            <p>Si un compte correspond à cette adresse, un lien de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.</p>
            <button type="button" onClick={() => resetAuthForm({ mode: 'login' })}>Retour à la connexion</button>
          </div>}

          {passwordRecoveryMode === 'update' && <form className="account-form auth-form" onSubmit={updateRecoveredPassword}>
            <PasswordField id="recovery-new-password" className="account-field-full" label="Nouveau mot de passe" name="password" autoComplete="new-password" minLength={8} required placeholder="8 caractères minimum" />
            <PasswordField id="recovery-confirm-password" className="account-field-full" label="Confirmer le mot de passe" name="passwordConfirmation" autoComplete="new-password" minLength={8} required placeholder="Répéter le nouveau mot de passe" />
            <button className="button button-primary auth-submit account-field-full" type="submit" disabled={accountSubmitting}>{accountSubmitting ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'}</button>
          </form>}
        </div>
        <p className="auth-panel-footer">En continuant, vous acceptez les <a href="#/legal/conditions" target="_blank" rel="noopener">conditions d’utilisation</a> et la <a href="#/legal/confidentialite" target="_blank" rel="noopener">politique de confidentialité</a> de SokoTN.</p>
      </section>
    </div>
  </div>;
}

const ORDER_STEPS = [
  ['pending', 'Reçue'],
  ['confirmed', 'Confirmée'],
  ['preparing', 'En préparation'],
  ['shipped', 'En route'],
  ['delivered', 'Livrée']
];

// Étapes horodatées et codes de réception des commandes affichées.
function useOrderTracking(orderIds, isBuyer) {
  const [events, setEvents] = useState({});
  const [codes, setCodes] = useState({});
  const key = orderIds.join(',');
  useEffect(() => {
    if (!supabase || !key) return undefined;
    let active = true;
    const ids = key.split(',');
    supabase.from('order_events').select('order_id, status, note, created_at').in('order_id', ids).order('id').then(({ data, error }) => {
      if (!active || error) return;
      const grouped = {};
      for (const event of data || []) (grouped[event.order_id] ||= []).push(event);
      setEvents(grouped);
    });
    if (isBuyer) {
      supabase.from('order_delivery_codes').select('order_id, code').in('order_id', ids).then(({ data, error }) => {
        if (active && !error) setCodes(Object.fromEntries((data || []).map(row => [row.order_id, row.code])));
      });
    }
    return () => { active = false; };
  }, [key, isBuyer]);
  return { events, codes };
}

export function OrderHistory({ sellerOnly = false } = {}) {
  const { databaseOrders, databaseProducts, databaseShops, itemBelongsToShop, navigate, openConversation, openProduct, orderUpdatingId, ordersRefreshing, profile, refreshOrders, setNotice, updateSellerOrderStatus } = useApp();
  const visibleOrders = sellerOnly
    ? databaseOrders.filter(order => order.order_items?.some(item => itemBelongsToShop(item, profile?.shopId)))
    : databaseOrders;
  const { events, codes } = useOrderTracking(visibleOrders.map(order => order.id), !sellerOnly);
  const [panel, setPanel] = useState(null);
  const [courier, setCourier] = useState({ name: '', phone: '' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');

  const paymentLabel = order => order.payment_method === 'cash'
    ? order.payment_status === 'paid' ? 'Payé en espèces' : 'Paiement cash à la livraison'
    : order.payment_status === 'paid' ? 'Payé par Mobile Money' : 'Mobile Money en attente';

  async function run(orderId, action, success) {
    setBusy(orderId);
    try {
      await action();
      setPanel(null);
      setCode('');
      if (await refreshOrders() && success) setNotice(success);
    } catch (error) {
      setNotice(error.message || 'Action impossible pour le moment.');
    } finally {
      setBusy('');
    }
  }

  const ship = order => run(order.id, async () => {
    const { error } = await supabase.rpc('update_seller_order_status', { p_order_id: order.id, p_status: 'shipped', p_courier_name: courier.name.trim(), p_courier_phone: courier.phone.trim() });
    if (error) throw error;
  }, 'Commande remise au livreur : le client est prévenu.');

  const confirmWithCode = order => run(order.id, async () => {
    const { data, error } = await supabase.rpc('confirm_delivery_with_code', { p_order_id: order.id, p_code: code.trim() });
    if (error) throw error;
    if (!data) throw new Error('Code incorrect. Demandez au client le code à 4 chiffres affiché dans sa commande.');
  }, 'Livraison confirmée. Merci !');

  const buyerConfirm = order => {
    if (!window.confirm('Confirmez-vous avoir reçu cette commande en bon état ?')) return;
    void run(order.id, async () => {
      const { error } = await supabase.rpc('buyer_confirm_delivery', { p_order_id: order.id });
      if (error) throw error;
    }, 'Réception confirmée. Vous pouvez laisser un avis.');
  };

  return <section className="order-history">
    <div className="seller-content-head">
      <div>{sellerOnly && <p className="eyebrow">Ventes</p>}<h2>{sellerOnly ? 'Commandes de la boutique' : 'Historique des commandes'} <span className="title-count">{visibleOrders.length}</span></h2></div>
      <button className="button button-outline button-sm" type="button" disabled={ordersRefreshing} onClick={refreshOrders}><FontAwesomeIcon icon={faRotateLeft} /> {ordersRefreshing ? 'Mise à jour…' : 'Actualiser'}</button>
    </div>
    {visibleOrders.length ? visibleOrders.map(order => {
      const statusIndex = ORDER_STEPS.findIndex(([status]) => status === order.status);
      const items = order.order_items || [];
      const isSellerView = profile?.type === 'vendeur' && sellerOnly;
      const sellerOwnsEveryItem = profile?.type === 'vendeur' && items.length > 0 && items.every(item => itemBelongsToShop(item, profile.shopId));
      const canAct = isSellerView && sellerOwnsEveryItem;
      const shopIds = [...new Set(items.map(item => item.products?.shop_id || databaseProducts.find(product => product.id === item.product_id)?.shopId).filter(Boolean))]
        .filter(shopId => profile?.type !== 'vendeur' || shopId !== profile.shopId);
      const orderEvents = events[order.id] || [];
      const stepDate = status => orderEvents.filter(event => event.status === status).at(-1)?.created_at;
      const deliveryCode = codes[order.id];
      const isBusy = busy === order.id || orderUpdatingId === order.id;
      const reviewable = !isSellerView && order.status === 'delivered' ? items.map(item => databaseProducts.find(product => product.id === item.product_id)).filter(Boolean) : [];
      return <article className="card order-card" key={order.id}>
        <header className="order-card-head">
          <div><strong>Commande #{order.id.slice(-8).toUpperCase()}</strong><small>{friendlyDate(order.created_at, { withTime: true })}</small></div>
          <span className={`status-pill status-${order.status}`}>{ORDER_STATUS_LABELS[order.status] || order.status}</span>
        </header>
        <ul className="order-items">{items.map(item => <li key={item.id || `${item.product_id}-${item.product_name}`}><span>{item.product_name} <small>× {item.quantity}</small></span><span>{money(Number(item.unit_price_fc || 0) * Number(item.quantity || 0))}</span></li>)}</ul>
        {order.status === 'cancelled'
          ? <p className="inline-alert">Cette commande a été annulée{stepDate('cancelled') ? ` (${friendlyDate(stepDate('cancelled'), { withTime: true })})` : ''}.</p>
          : <ol className="order-timeline" aria-label="Progression de la commande">{ORDER_STEPS.map(([status, label], index) => <li className={index < statusIndex ? 'is-done' : index === statusIndex ? 'is-current' : ''} key={status} aria-current={order.status === status ? 'step' : undefined}><span>{index < statusIndex || order.status === 'delivered' ? <FontAwesomeIcon icon={faCheck} /> : index + 1}</span><small>{label}</small>{index <= statusIndex && stepDate(status) && <time dateTime={stepDate(status)}>{friendlyDate(stepDate(status), { withTime: true })}</time>}</li>)}</ol>}

        {!isSellerView && deliveryCode && ['confirmed', 'preparing', 'shipped'].includes(order.status) && <div className={`delivery-code${order.status === 'shipped' ? ' is-active' : ''}`}>
          <div><small>Code de réception</small><strong aria-label={`Code ${deliveryCode.split('').join(' ')}`}>{deliveryCode}</strong></div>
          <p>Donnez ce code au livreur <b>seulement quand vous avez reçu votre colis</b> et vérifié son contenu.</p>
        </div>}

        {(order.courier_name || order.courier_phone) && order.status !== 'cancelled' && <div className="courier-card">
          <span className="list-row-icon"><FontAwesomeIcon icon={faMotorcycle} /></span>
          <div><small>Livreur</small><strong>{order.courier_name || 'Livreur de la boutique'}</strong>{order.courier_phone && <span>{order.courier_phone}</span>}</div>
          {order.courier_phone && order.status === 'shipped' && <a className="button button-outline button-sm" href={`tel:${order.courier_phone.replace(/\s/g, '')}`}><FontAwesomeIcon icon={faPhone} /> Appeler</a>}
        </div>}

        <dl className="order-meta">
          <div><dt>Livraison</dt><dd>{[order.recipient_name, order.neighborhood, order.street_address].filter(Boolean).join(' · ') || '—'}{order.landmark ? ` (${order.landmark})` : ''}</dd></div>
          {isSellerView && <div><dt>Téléphone du client</dt><dd>{order.recipient_phone ? <a href={`tel:${order.recipient_phone.replace(/\s/g, '')}`}>{order.recipient_phone}</a> : '—'}</dd></div>}
          <div><dt>Paiement</dt><dd>{paymentLabel(order)}</dd></div>
          <div><dt>Total</dt><dd><strong>{money(order.total_fc)}</strong> <small>(dont livraison {money(order.shipping_fee_fc || 0)})</small></dd></div>
          {order.status === 'delivered' && order.delivered_at && <div><dt>Livrée</dt><dd>{friendlyDate(order.delivered_at, { withTime: true })}{order.delivery_confirmed_by === 'code' ? ' · code vérifié' : order.delivery_confirmed_by === 'buyer' ? ' · confirmée par le client' : ''}</dd></div>}
        </dl>

        {canAct && panel?.id === order.id && panel.type === 'ship' && <form className="order-panel" onSubmit={event => { event.preventDefault(); void ship(order); }}>
          <strong>Qui livre cette commande ?</strong>
          <div className="form-grid">
            <label>Nom du livreur<input value={courier.name} maxLength={80} onChange={event => setCourier(current => ({ ...current, name: event.target.value }))} placeholder="Ex. : Patrick (moto)" /></label>
            <label>Téléphone du livreur<input type="tel" value={courier.phone} maxLength={30} onChange={event => setCourier(current => ({ ...current, phone: event.target.value }))} placeholder="+243 …" /></label>
          </div>
          <small className="muted-text">Le client reçoit ces informations pour suivre son colis. Facultatif si vous livrez vous-même.</small>
          <div className="button-row"><button className="button button-primary button-sm" type="submit" disabled={isBusy}>{isBusy ? 'Envoi…' : 'Remettre au livreur'}</button><button className="button button-ghost button-sm" type="button" onClick={() => setPanel(null)}>Annuler</button></div>
        </form>}

        {canAct && panel?.id === order.id && panel.type === 'deliver' && <form className="order-panel" onSubmit={event => { event.preventDefault(); void confirmWithCode(order); }}>
          <strong>Code de réception du client</strong>
          <p className="muted-text">À la remise du colis, le client vous donne le code à 4 chiffres affiché dans sa commande.</p>
          <input className="delivery-code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}" maxLength={4} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" aria-label="Code à 4 chiffres" autoFocus />
          <div className="button-row"><button className="button button-primary button-sm" type="submit" disabled={isBusy || code.length !== 4}>{isBusy ? 'Vérification…' : 'Confirmer la livraison'}</button><button className="button button-ghost button-sm" type="button" onClick={() => setPanel(null)}>Annuler</button></div>
        </form>}

        <footer className="order-card-actions">
          {shopIds.map(shopId => <button className="button button-outline button-sm" type="button" key={shopId} onClick={() => openConversation(shopId)}><FontAwesomeIcon icon={faCommentDots} /> Contacter {databaseShops.find(shop => shop.id === shopId)?.name || 'la boutique'}</button>)}
          {canAct && order.status === 'pending' && <button className="button button-primary button-sm" type="button" disabled={isBusy} onClick={() => updateSellerOrderStatus(order.id, 'confirmed')}>Confirmer la commande</button>}
          {canAct && order.status === 'confirmed' && <button className="button button-primary button-sm" type="button" disabled={isBusy} onClick={() => updateSellerOrderStatus(order.id, 'preparing')}>Démarrer la préparation</button>}
          {canAct && order.status === 'preparing' && panel?.id !== order.id && <button className="button button-primary button-sm" type="button" disabled={isBusy} onClick={() => { setCourier({ name: order.courier_name || '', phone: order.courier_phone || '' }); setPanel({ id: order.id, type: 'ship' }); }}><FontAwesomeIcon icon={faMotorcycle} /> Remettre au livreur</button>}
          {canAct && order.status === 'shipped' && panel?.id !== order.id && <button className="button button-primary button-sm" type="button" disabled={isBusy} onClick={() => { setCode(''); setPanel({ id: order.id, type: 'deliver' }); }}><FontAwesomeIcon icon={faCheck} /> Confirmer la livraison</button>}
          {isSellerView && !sellerOwnsEveryItem && !['delivered', 'cancelled'].includes(order.status) && <small className="muted-text">Cette commande contient des articles d’autres boutiques : son statut ne peut pas être modifié ici.</small>}
          {!isSellerView && order.status === 'shipped' && <button className="button button-primary button-sm" type="button" disabled={isBusy} onClick={() => buyerConfirm(order)}><FontAwesomeIcon icon={faCheck} /> J’ai reçu ma commande</button>}
          {!isSellerView && (order.status === 'shipped' || (order.status === 'delivered' && Date.now() - new Date(order.delivered_at || order.updated_at || order.created_at).getTime() < 7 * 864e5)) && <button className="text-link" type="button" onClick={() => { sessionStorage.setItem('sokotn.disputeOrder', order.id); navigate('#/compte/retours'); }}><FontAwesomeIcon icon={faTriangleExclamation} /> Signaler un problème</button>}
          {reviewable.map(product => <button className="button button-outline button-sm" type="button" key={product.id} onClick={() => openProduct(product)}><FontAwesomeIcon icon={faStarHalfStroke} /> Noter « {product.name} »</button>)}
        </footer>
      </article>;
    }) : <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faClipboardList} /></span><h3>Aucune commande</h3><p>{sellerOnly ? 'Les commandes de votre boutique apparaîtront ici.' : 'Vos commandes apparaîtront ici après votre premier achat.'}</p>{!sellerOnly && <button className="button button-primary" type="button" onClick={() => navigate('#/catalogue')}>Découvrir le catalogue</button>}</div>}
  </section>;
}

// Photo de couverture du vendeur, affichée derrière la photo de profil (comme sur Facebook ou WhatsApp).
// Elle sert aussi d'arrière-plan à la bannière de la vitrine.
function ProfileCover() {
  const { profile, saveShopCover } = useApp();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const coverUrl = preview || profile.shopStorefront?.coverUrl || '';

  async function change(file) {
    if (!file) return;
    const local = URL.createObjectURL(file);
    setPreview(local);
    setBusy(true);
    const ok = await saveShopCover(file);
    setBusy(false);
    setPreview('');
    URL.revokeObjectURL(local);
    return ok;
  }

  async function remove() {
    setBusy(true);
    await saveShopCover(null);
    setBusy(false);
  }

  return <div className={`profile-cover${coverUrl ? ' has-cover' : ''}`} style={coverUrl ? { backgroundImage: `url("${coverUrl}")`, backgroundPosition: `center ${profile.shopStorefront?.coverPosition ?? 50}%` } : undefined}>
    {!coverUrl && <span className="profile-cover-empty">Ajoutez une photo de couverture : elle s’affiche en grand en haut de votre vitrine.</span>}
    <div className="profile-cover-actions">
      <label className={`button button-white button-sm${busy ? ' is-busy' : ''}`}><FontAwesomeIcon icon={faCamera} /> {busy ? 'Envoi…' : coverUrl ? 'Changer la couverture' : 'Ajouter une couverture'}<input type="file" accept="image/*" disabled={busy} onChange={event => { void change(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /></label>
      {coverUrl && !busy && <button className="button button-white button-sm" type="button" onClick={remove}><FontAwesomeIcon icon={faTrash} /> Retirer</button>}
    </div>
  </div>;
}
