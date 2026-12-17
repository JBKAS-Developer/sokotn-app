import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faBell, faShieldHalved, faShoppingCart, faStore, faUser } from '@fortawesome/free-solid-svg-icons';
import { CATEGORIES, CONFIG, QUARTIERS } from '../data.js';
import { fetchProducts, fetchShops, isSupabaseConfigured, mapProduct, PRODUCT_SELECT, supabase } from './lib/supabase.js';
import { useChatRealtime } from './features/messages/useChatRealtime.js';
import { compressImage, getAttachmentUrl, mapMessage, uploadAttachment } from './features/messages/chatUtils.js';
import { normalizeStorefront } from './features/storefront/storefront.js';
import { getPushState, refreshPushSubscription } from './lib/push.js';
import { CURRENCY_MODES, DEFAULT_RATE, formatProductEquivalent, formatProductPrice } from './lib/currency.js';
import logo from './assets/sokotn-logo.png';
import splashLogo from './assets/sokotn-logo-light.png';
import './styles/app.css';
import './styles/app-features.css';
import { brandPalette, mergeSettings } from './features/admin/adminConfig.js';
import {
  MENU_CATEGORIES,
  STORAGE,
  fetchUserProfile,
  getAuthCallbackNotice,
  getRoute,
  imageSource,
  isDatabaseId,
  money,
  navItems,
  normalizeDrcPhone,
  normalizeSearchText,
  prepareProductImage,
  publishStory,
  readStorage
} from './app/shared.jsx';
import { AppContext } from './app/AppContext.js';

// Parties lourdes chargées seulement quand on en a besoin.
const AccountPage = lazy(() => import('./pages/AccountPage.jsx').then(module => ({ default: module.AccountPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage.jsx').then(module => ({ default: module.MessagesPage })));
const CartPage = lazy(() => import('./pages/CartPage.jsx').then(module => ({ default: module.CartPage })));
const LegalPage = lazy(() => import('./pages/LegalPage.jsx').then(module => ({ default: module.LegalPage })));
const AdminPage = lazy(() => import('./features/admin/AdminPage.jsx').then(module => ({ default: module.AdminPage })));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx').then(module => ({ default: module.NotificationsPage })));
const StoryComposer = lazy(() => import('./components/stories/StoryComposer.jsx'));
const StoryViewer = lazy(() => import('./components/stories/StoryViewer.jsx'));

function PageLoader() {
  return <div className="page-container content-page page-loader" role="status"><span className="page-loader-spinner" aria-hidden="true" />Chargement…</div>;
}
import { BuyerAssistant, CategoryDrawer, SearchBox, SelectedProductDialog } from './components/ui.jsx';
import { MfaChallengeScreen, sessionAal, sessionNeedsMfa } from './features/auth/AccountSecurity.jsx';
import { SellerAvatarMark } from './components/SellerMark.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { ListingPage } from './pages/ListingPage.jsx';
import { LocalShopsPage } from './pages/LocalShopsPage.jsx';
import { SavedPage } from './pages/SavedPage.jsx';
import { StorefrontPage } from './pages/StorefrontPage.jsx';

function App() {
  const [route, setRoute] = useState(getRoute);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchBox, setActiveSearchBox] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [sort, setSort] = useState('popular');
  const [cart, setCart] = useState(() => {
    const stored = readStorage(STORAGE.cart, []);
    return Array.isArray(stored) ? stored.filter(item => item && typeof item.id === 'string' && Number(item.qty) > 0) : [];
  });
  const [saved, setSaved] = useState([]);
  const [profile, setProfile] = useState(null);
  const [accountView, setAccountView] = useState('home');
  const [profileReturnView, setProfileReturnView] = useState('home');
  const [sellerView, setSellerView] = useState('overview');
  const [sellerMenuOpen, setSellerMenuOpen] = useState(false);
  const [pushPermissionBusy, setPushPermissionBusy] = useState(false);
  const [pushState, setPushState] = useState('disabled');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState('');
  const [sessionLoading, setSessionLoading] = useState(Boolean(supabase));
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState('');
  const [databaseProducts, setDatabaseProducts] = useState([]);
  const [databaseShops, setDatabaseShops] = useState([]);
  const [databaseAddresses, setDatabaseAddresses] = useState([]);
  const [followedShops, setFollowedShops] = useState([]);
  const [savedMobileWallets, setSavedMobileWallets] = useState([]);
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [accountReturns, setAccountReturns] = useState([]);
  const [sellerPayoutRequests, setSellerPayoutRequests] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState(supabase ? 'loading' : 'unconfigured');
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [selectedShop, setSelectedShop] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [catalogFiltersOpen, setCatalogFiltersOpen] = useState(false);
  const [databaseConversations, setDatabaseConversations] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(Boolean(supabase));
  const databaseConversationsRef = useRef(databaseConversations);
  databaseConversationsRef.current = databaseConversations;
  const [databaseOrders, setDatabaseOrders] = useState([]);
  const [ordersRefreshing, setOrdersRefreshing] = useState(false);
  const [orderUpdatingId, setOrderUpdatingId] = useState('');
  const [databaseNotifications, setDatabaseNotifications] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productReviews, setProductReviews] = useState([]);
  const [reviewStatus, setReviewStatus] = useState('idle');
  const [reviewEligibility, setReviewEligibility] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewPhotos, setReviewPhotos] = useState([]);
  const [productRatings, setProductRatings] = useState({});
  const [reviewRefresh, setReviewRefresh] = useState(0);
  const [sellerProductEditing, setSellerProductEditing] = useState(null);
  const [productSubmitting, setProductSubmitting] = useState(false);
  const [accountMode, setAccountMode] = useState('login');
  const [accountType, setAccountType] = useState('client');
  const [authFormVersion, setAuthFormVersion] = useState(0);
  const authRequestEpoch = useRef(0);
  const [authProviderLoading, setAuthProviderLoading] = useState(false);
  const [notice, setNotice] = useState(getAuthCallbackNotice);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [checkout, setCheckout] = useState(() => readStorage(STORAGE.checkout, { address: '', landmark: '', quartier: '', name: '', phone: '', operator: 'airtel', paymentStage: 'form' }));
  const [certification, setCertification] = useState(() => readStorage(STORAGE.certification, 'none'));
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState('');
  const [assistantReply, setAssistantReply] = useState('Bonjour, décrivez ce que vous cherchez et votre budget. Je peux comparer les produits et leurs délais de livraison.');
  const [assistantResults, setAssistantResults] = useState([]);
  const [sellerChat, setSellerChat] = useState(false);
  const [sellerQuestion, setSellerQuestion] = useState('');
  const [sellerReply, setSellerReply] = useState('Bonjour, je suis l’assistant de la boutique. Posez une question sur le prix, le stock ou la livraison.');
  const [splashPhase, setSplashPhase] = useState('visible');
  const [slideIndex, setSlideIndex] = useState(0);
  const [storyViewer, setStoryViewer] = useState(null);
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyPublishing, setStoryPublishing] = useState(false);
  const [stories, setStories] = useState([]);
  const [storiesLoading, setStoriesLoading] = useState(Boolean(supabase));
  const [seenStoryIds, setSeenStoryIds] = useState(() => {
    const stored = readStorage('sokotn_seen_stories', []);
    return Array.isArray(stored) ? stored : [];
  });
  const [displayCurrency, setDisplayCurrency] = useState(() => {
    const stored = readStorage(STORAGE.currency, 'auto');
    return ['auto', 'FC', 'USD'].includes(stored) ? stored : 'auto';
  });
  const [messageSearch, setMessageSearch] = useState('');
  const [activeConversation, setActiveConversation] = useState(() => getRoute().page === 'messages' ? getRoute().id : '');
  const [conversationMessages, setConversationMessages] = useState({});
  const [messageLabels, setMessageLabels] = useState([]);
  const [conversationLabelMembers, setConversationLabelMembers] = useState({});
  const [customMessageFiltersByUser, setCustomMessageFiltersByUser] = useState(() => {
    const stored = readStorage(STORAGE.messageFilters, {});
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  });
  const [filterComposerOpen, setFilterComposerOpen] = useState(false);
  const [filterNameDraft, setFilterNameDraft] = useState('');
  const [filterDiscussionDraft, setFilterDiscussionDraft] = useState([]);
  const [filterEditingId, setFilterEditingId] = useState('');
  const [hiddenConversationIds, setHiddenConversationIds] = useState([]);
  const [selectedConversations, setSelectedConversations] = useState([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [bulkSubmenu, setBulkSubmenu] = useState('');
  const [selectionDeleteConfirm, setSelectionDeleteConfirm] = useState(false);
  const [filterManagerOpen, setFilterManagerOpen] = useState(false);
  const messageBulkAnchorRef = useRef(null);
  const [pendingStoryContext, setPendingStoryContext] = useState(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFilter, setMessageFilter] = useState('all');
  const [profileSyncStatus, setProfileSyncStatus] = useState('idle');
  const [profileAvatarFailed, setProfileAvatarFailed] = useState(false);
  const [profileSyncError, setProfileSyncError] = useState('');
  const [schemaFeatures, setSchemaFeatures] = useState({ productCurrency: false, messageExtras: false, contacts: false, messageActions: false });
  const [conversationContacts, setConversationContacts] = useState({});
  const [messageStates, setMessageStates] = useState({});
  const [storefrontEditing, setStorefrontEditing] = useState(false);
  // Paramètres publics de l'application (nom, logo, couleur, annonce, maintenance…).
  const [appSettings, setAppSettings] = useState(() => mergeSettings(readStorage('sokotn.appSettings', [])));
  // Accès administrateur du compte connecté (null si la personne ne fait pas partie de l'équipe).
  const [adminAccess, setAdminAccess] = useState(null);
  // Sécurité : code e-mail en attente ({ email, purpose }) et 2FA à valider.
  const [authCode, setAuthCode] = useState(null);
  const [mfaChallenge, setMfaChallenge] = useState(false);
  const [authLevel, setAuthLevel] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const { onlineIds, activity: chatActivity, sendActivity } = useChatRealtime(supabase, profile?.id);
  const schemaFeaturesRef = useRef(schemaFeatures);
  schemaFeaturesRef.current = schemaFeatures;
  const fetchAttachmentUrl = useCallback(path => getAttachmentUrl(supabase, path), []);
  const longPressTimer = useRef(null);
  const longPressTriggered = useRef(false);
  const [storyQueue, setStoryQueue] = useState([]);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [storyPaused, setStoryPaused] = useState(false);
  const storyTouchStartX = useRef(null);
  const threadScrollRef = useRef(null);
  const [messageSending, setMessageSending] = useState(false);
  const [cashOnDelivery, setCashOnDelivery] = useState(true);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  useEffect(() => () => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
  }, []);

  useEffect(() => {
    const closeTimer = window.setTimeout(() => setSplashPhase('closing'), 650);
    const removeTimer = window.setTimeout(() => setSplashPhase('hidden'), 1050);
    return () => { window.clearTimeout(closeTimer); window.clearTimeout(removeTimer); };
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    const loadSettings = () => supabase.from('app_settings').select('key, value').then(({ data, error }) => {
      if (!active || error) return;
      setAppSettings(mergeSettings(data));
      try { localStorage.setItem('sokotn.appSettings', JSON.stringify(data)); } catch { /* stockage indisponible */ }
    });
    void loadSettings();
    const onVisible = () => { if (document.visibilityState === 'visible') void loadSettings(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  // Applique l'identité visuelle choisie par l'administration.
  useEffect(() => {
    const { branding, seo } = appSettings;
    const name = branding.appName?.trim() || 'SokoTN';
    document.title = branding.tagline ? `${name} · ${branding.tagline}` : name;
    const palette = brandPalette(branding.brandColor);
    const rootStyle = document.documentElement.style;
    if (palette) {
      rootStyle.setProperty('--brand', palette.brand);
      rootStyle.setProperty('--brand-strong', palette.strong);
      rootStyle.setProperty('--brand-soft', palette.soft);
      rootStyle.setProperty('--brand-tint', palette.tint);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.brand);
    }
    if (seo?.description) document.querySelector('meta[name="description"]')?.setAttribute('content', seo.description);
  }, [appSettings]);

  const refreshAdminAccess = useCallback(async () => {
    if (!supabase || !profile?.id) { setAdminAccess(null); return null; }
    setAdminLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_me');
      const access = error ? null : data || null;
      setAdminAccess(access);
      return access;
    } finally {
      setAdminLoading(false);
    }
  }, [profile?.id, authLevel]);

  useEffect(() => { void refreshAdminAccess(); }, [refreshAdminAccess]);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = getRoute();
      setRoute(nextRoute);
      if (nextRoute.page === 'messages') setActiveConversation(nextRoute.id);
      setMenuOpen(false);
      setSearchOpen(false);
      setSelectedProduct(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCatalogStatus('unconfigured');
      return undefined;
    }

    let active = true;
    setCatalogStatus('loading');
    void supabase.from('products').select('price_currency').limit(1).then(({ error }) => {
      if (active) setSchemaFeatures(current => ({ ...current, productCurrency: !error }));
    });
    Promise.all([fetchProducts(), fetchShops()])
      .then(([items, shops]) => {
        if (!active) return;
        setDatabaseProducts(items);
        setDatabaseShops(shops);
        setCatalogStatus('ready');
      })
      .catch(error => {
        console.error('Impossible de charger le catalogue Supabase.', error);
        if (active) setCatalogStatus('error');
      });

    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.from('coupons')
      .select('id, shop_id, code, discount_type, discount_value, minimum_subtotal_fc, maximum_discount_fc, max_uses, usage_count, starts_at, expires_at, shops!coupons_shop_id_fkey(name)')
      .then(({ data, error }) => {
        if (error) throw error;
        if (active) setActiveCoupons(data || []);
      })
      .catch(error => console.info('Les offres promotionnelles seront disponibles après la migration marketplace.', error));
    return () => { active = false; };
  }, [catalogRetry]);

  useEffect(() => {
    if (!supabase || !profile?.id) {
      setDatabaseAddresses([]);
      setFollowedShops([]);
      setSavedMobileWallets([]);
      setAccountReturns([]);
      setSellerPayoutRequests([]);
      return undefined;
    }
    let active = true;
    const loadAccountTools = async () => {
      const requests = [
        supabase.from('addresses').select('*').eq('user_id', profile.id).order('is_default', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('shop_follows').select('shop_id, shops!shop_follows_shop_id_fkey(id, name, logo_url, location, description)').eq('follower_id', profile.id).order('created_at', { ascending: false }),
        supabase.from('saved_mobile_wallets').select('*').eq('user_id', profile.id).order('is_default', { ascending: false }),
        profile.type === 'vendeur'
          ? supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').eq('shop_id', profile.shopId).order('created_at', { ascending: false })
          : supabase.from('order_returns').select('*, orders!order_returns_order_id_fkey(id, created_at)').eq('buyer_id', profile.id).order('created_at', { ascending: false })
      ];
      if (profile.type === 'vendeur') requests.push(supabase.from('seller_payout_requests').select('*').eq('seller_id', profile.id).order('created_at', { ascending: false }));
      const results = await Promise.allSettled(requests);
      if (!active) return;
      const dataAt = index => results[index]?.status === 'fulfilled' && !results[index].value.error ? results[index].value.data || [] : [];
      setDatabaseAddresses(dataAt(0));
      setFollowedShops(dataAt(1));
      setSavedMobileWallets(dataAt(2));
      setAccountReturns(dataAt(3));
      if (profile.type === 'vendeur') setSellerPayoutRequests(dataAt(4));
    };
    void loadAccountTools();
    return () => { active = false; };
  }, [profile?.id, profile?.shopId, profile?.type]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    let lastSessionUserId;
    let sessionEpoch = 0;

    const loadStories = async () => {
      try {
        const { data, error } = await supabase
          .from('stories')
          .select('*, shops!stories_shop_id_fkey(id, name, logo_url, owner_id)')
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false });
        if (error) throw error;
        if (active) {
          setStories(current => [
            ...data.map(story => ({
              id: story.id,
              shopId: story.shop_id,
              shopName: story.shops?.name || 'Boutique',
              ownerId: story.shops?.owner_id || '',
              profilePhoto: story.shops?.logo_url || '',
              image: story.image_url,
              text: story.text,
              productId: story.product_id,
              mediaType: story.media_type || 'image',
              mediaFilter: story.media_filter || 'none',
              mediaScale: Number(story.media_scale || 1),
              mediaPositionX: Number(story.media_position_x ?? 50),
              mediaPositionY: Number(story.media_position_y ?? 50),
              priceAmount: story.price_amount == null ? null : Number(story.price_amount),
              priceCurrency: story.price_currency || 'FC',
              storagePath: story.storage_path || '',
              views: Number(story.view_count || 0),
              createdAt: new Date(story.created_at).getTime()
            })),
            ...current.filter(story => !data.some(remote => remote.id === story.id))
          ]);
          setStoriesLoading(false);
        }
      } catch (error) {
        console.error('Impossible de charger les stories Supabase.', error);
        if (active) {
          setStoriesLoading(false);
          setNotice('Les stories ne sont pas disponibles pour le moment.');
        }
      }
    };

    const applySession = async session => {
      const userId = session?.user?.id || null;
      const level = session ? sessionAal(session) : '';
      const sessionKey = userId ? `${userId}:${level}` : null;
      if (sessionKey === lastSessionUserId) return;
      lastSessionUserId = sessionKey;
      const currentEpoch = ++sessionEpoch;
      if (active) setAuthLevel(level);
      // 2FA active mais code pas encore saisi : rien n'est chargé tant que le code n'est pas validé.
      if (session?.user && sessionNeedsMfa(session)) {
        if (active) {
          setMfaChallenge(true);
          setProfile(null);
          setSessionLoading(false);
          setMessagesLoading(false);
        }
        return;
      }
      if (active) setMfaChallenge(false);
      if (!session?.user) {
        if (active) {
          setProfile(null);
          setSessionLoading(false);
          setMessagesLoading(false);
          setCart([]);
          setSaved([]);
          setDatabaseConversations([]);
          setMessageLabels([]);
          setConversationLabelMembers({});
          setHiddenConversationIds([]);
          setDatabaseOrders([]);
          setDatabaseNotifications([]);
        }
        return;
      }
      try {
        if (active) setMessagesLoading(true);
        const nextProfile = await fetchUserProfile(session.user);
        if (active && currentEpoch === sessionEpoch) {
          setProfile(nextProfile);
          setSessionLoading(false);
          setCertification(nextProfile.sellerStatus);
          const { data, error } = await supabase
            .from('favorites')
            .select('product_id')
            .eq('user_id', session.user.id);
          if (error) throw error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setSaved(data.map(item => item.product_id));
          const cartResult = await supabase
            .from('cart_items')
            .select('product_id, quantity')
            .eq('user_id', session.user.id);
          if (cartResult.error) throw cartResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          // Fusionne le panier constitué avant la connexion avec celui du compte.
          const serverCart = cartResult.data.map(item => ({ id: item.product_id, qty: item.quantity }));
          const storedCart = readStorage(STORAGE.cart, []);
          const guestCart = Array.isArray(storedCart) ? storedCart.filter(item => isDatabaseId(item?.id) && Number(item.qty) > 0) : [];
          const mergedCart = [...serverCart];
          const pendingUpserts = [];
          guestCart.forEach(item => {
            const existing = mergedCart.find(entry => entry.id === item.id);
            const quantity = Math.max(existing?.qty || 0, Number(item.qty));
            if (existing && existing.qty === quantity) return;
            if (existing) existing.qty = quantity;
            else mergedCart.push({ id: item.id, qty: quantity });
            pendingUpserts.push({ user_id: session.user.id, product_id: item.id, quantity });
          });
          setCart(mergedCart);
          if (pendingUpserts.length) {
            const { error: mergeError } = await supabase.from('cart_items').upsert(pendingUpserts);
            if (mergeError) console.error('Impossible de fusionner le panier invité.', mergeError);
          }
          const conversationsResult = await supabase
            .from('conversations')
            .select('*, shops!conversations_shop_id_fkey(id, name, location, phone, logo_url, owner_id, ai_enabled), messages!messages_conversation_id_fkey(*)')
            .order('created_at', { ascending: false });
          if (conversationsResult.error) throw conversationsResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          const conversations = conversationsResult.data.map(conversation => buildConversation(conversation, session.user.id, nextProfile.type)).sort((a, b) => new Date(b.lastActivityAt) - new Date(a.lastActivityAt));
          setDatabaseConversations(conversations);
          setMessagesLoading(false);
          void loadMessagingExtras(session.user.id, conversationsResult.data);
          const [labelsResult, membershipsResult, statesResult] = await Promise.all([
            supabase.from('conversation_labels').select('id, name').eq('owner_id', session.user.id).order('created_at'),
            supabase.from('conversation_label_members').select('label_id, conversation_id').eq('owner_id', session.user.id),
            supabase.from('conversation_user_states').select('conversation_id').eq('user_id', session.user.id).not('hidden_at', 'is', null)
          ]);
          if (labelsResult.error) throw labelsResult.error;
          if (membershipsResult.error) throw membershipsResult.error;
          if (statesResult.error) throw statesResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setMessageLabels(labelsResult.data);
          setConversationLabelMembers(membershipsResult.data.reduce((labels, membership) => {
            labels[membership.conversation_id] ||= [];
            labels[membership.conversation_id].push(membership.label_id);
            return labels;
          }, {}));
          setHiddenConversationIds(statesResult.data.map(state => state.conversation_id));
          const [ordersResult, notificationsResult] = await Promise.all([
            supabase
              .from('orders')
              .select('*, order_items!order_items_order_id_fkey(*, products!order_items_product_id_fkey(shop_id))')
              .order('created_at', { ascending: false }),
            supabase
              .from('notifications')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(150)
          ]);
          if (ordersResult.error) throw ordersResult.error;
          if (notificationsResult.error) throw notificationsResult.error;
          if (!active || currentEpoch !== sessionEpoch) return;
          setDatabaseOrders(ordersResult.data);
          setDatabaseNotifications(notificationsResult.data);
        }
      } catch (error) {
        console.error('Impossible de charger le profil Supabase.', error);
        if (active && currentEpoch === sessionEpoch) {
          lastSessionUserId = undefined;
          setSessionLoading(false);
          setMessagesLoading(false);
          setNotice('Impossible de charger votre profil pour le moment.');
        }
      }
    };

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        return applySession(data.session);
      })
      .catch(error => {
        console.error('Impossible de restaurer la session Supabase.', error);
        if (active) {
          setSessionLoading(false);
          setNotice('La connexion a échoué. Vérifiez votre accès à Internet et réessayez.');
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        resetAuthForm({ mode: 'login', recoveryMode: 'update' });
        navigate('#/compte');
      }
      window.setTimeout(() => { void applySession(session); }, 0);
    });
    void loadStories();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase || !profile?.id) return undefined;

    const channel = supabase
      .channel(`messages:${profile.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      }, payload => {
        const message = payload.new;
        if (message.sender_id === profile.id) return;

        const conversation = databaseConversationsRef.current.find(item => item.id === message.conversation_id);
        if (!conversation) {
          // Nouvelle discussion (par exemple ouverte par un vendeur) : on la charge.
          void loadConversation(message.conversation_id).then(() => {
            if (schemaFeaturesRef.current.messageExtras) {
              void supabase.from('messages').update({ delivered_at: new Date().toISOString() }).eq('id', message.id)
                .then(({ error }) => { if (error) console.info('Accusé de réception non enregistré.', error); });
            }
          });
          playIncomingSound();
          return;
        }

        const isOpen = route.page === 'messages'
          && (profile.type === 'vendeur' ? route.id === conversation.id : route.id === conversation.shop_id);
        const incoming = mapMessage(message, profile.id, profile.type);
        const now = new Date().toISOString();
        if (schemaFeaturesRef.current.messageExtras) {
          incoming.deliveredAt = now;
          void supabase.from('messages').update(isOpen ? { delivered_at: now, read_at: now } : { delivered_at: now })
            .eq('id', message.id)
            .then(({ error }) => { if (error) console.info('Accusé de réception non enregistré.', error); });
        }
        if (!isOpen) playIncomingSound();

        setDatabaseConversations(current => current.map(item => {
          if (item.id !== message.conversation_id || item.messages.some(existing => existing.id === message.id)) return item;
          return {
            ...item,
            unreadCount: isOpen ? item.unreadCount : item.unreadCount + 1,
            lastActivityAt: message.created_at,
            messages: [...item.messages, incoming]
          };
        }).sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at)));

        if (isOpen && !schemaFeaturesRef.current.messageExtras) {
          void supabase.from('messages').update({ read_at: now })
            .eq('id', message.id)
            .then(({ error }) => {
              if (error) console.error('Impossible de marquer le nouveau message comme lu.', error);
            });
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages'
      }, payload => {
        const message = payload.new;
        const updated = mapMessage(message, profile.id, profile.type);
        setDatabaseConversations(current => current.map(item => item.id !== message.conversation_id ? item : {
          ...item,
          messages: item.messages.map(existing => existing.id === message.id
            ? { ...existing, ...updated, storyContext: updated.storyContext || (updated.deletedAt ? null : existing.storyContext) }
            : existing)
        }));
      })
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('La réception en direct des messages est indisponible.', status);
        }
      });

    return () => { void supabase.removeChannel(channel); };
  }, [profile?.id, profile?.type, route.id, route.page]);

  useEffect(() => {
    if (!supabase || !profile?.id) return;
    let active = true;
    getPushState().then(state => {
      if (!active) return;
      setPushState(state);
      if (state === 'enabled') void refreshPushSubscription(supabase).catch(error => console.info('Abonnement push non mis à jour.', error));
    }).catch(() => {});
    return () => { active = false; };
  }, [profile?.id]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const routeRef = useRef(route);
  routeRef.current = route;

  // Notifications reçues en direct (commandes, messages de l'équipe, activité pour les administrateurs).
  useEffect(() => {
    if (!supabase || !profile?.id) return undefined;
    const channel = supabase.channel(`notifications:${profile.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, payload => {
        const item = payload.new;
        setDatabaseNotifications(current => current.some(existing => existing.id === item.id) ? current : [item, ...current].slice(0, 300));
        const current = routeRef.current;
        if (!(current.page === 'admin' && ['activite', 'notifications'].includes(current.id))) setNotice(`🔔 ${item.title}`);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [profile?.id]);

  function markNotificationsRead(ids) {
    const unread = (ids || []).filter(id => databaseNotifications.some(item => item.id === id && !item.read_at));
    if (!supabase || !unread.length) return;
    const readAt = new Date().toISOString();
    setDatabaseNotifications(current => current.map(item => unread.includes(item.id) ? { ...item, read_at: readAt } : item));
    void supabase.from('notifications').update({ read_at: readAt }).in('id', unread).then(({ error }) => {
      if (error) console.error('Impossible de marquer les notifications comme lues.', error);
    });
  }

  useEffect(() => {
    if (route.page !== 'notifications' || route.id || !supabase || !profile?.id) return;
    const unreadIds = databaseNotifications.filter(item => !item.read_at).map(item => item.id);
    if (!unreadIds.length) return;
    const readAt = new Date().toISOString();
    void supabase.from('notifications').update({ read_at: readAt }).in('id', unreadIds).then(({ error }) => {
      if (error) console.error('Impossible de marquer les notifications comme lues.', error);
      else setDatabaseNotifications(current => current.map(item => unreadIds.includes(item.id) ? { ...item, read_at: readAt } : item));
    });
  }, [route.page, route.id, profile?.id, databaseNotifications]);

  useEffect(() => {
    if (!selectedProduct || !supabase || !isDatabaseId(selectedProduct.id)) {
      setProductReviews([]);
      setReviewEligibility('');
      setReviewStatus('ready');
      return undefined;
    }

    let active = true;
    setReviewStatus('loading');
    setProductReviews([]);
    setReviewEligibility('');

    const loadReviews = async () => {
      try {
        // Avis avec prénom et photo de l'auteur ; ancienne requête si la fonction manque.
        let { data: reviews, error: reviewsError } = await supabase.rpc('get_product_reviews', { p_product_id: selectedProduct.id });
        if (reviewsError) {
          ({ data: reviews, error: reviewsError } = await supabase
            .from('product_reviews')
            .select('id, order_id, rating, comment, created_at')
            .eq('product_id', selectedProduct.id)
            .order('created_at', { ascending: false })
            .limit(30));
        }
        if (reviewsError) throw reviewsError;
        reviews = reviews || [];

        let eligibleOrder = '';
        if (profile?.id && profile.type === 'client') {
          const { data: deliveredOrders, error: ordersError } = await supabase
            .from('orders')
            .select('id')
            .eq('buyer_id', profile.id)
            .eq('status', 'delivered');
          if (ordersError) throw ordersError;

          if (deliveredOrders.length) {
            const orderIds = deliveredOrders.map(order => order.id);
            const { data: matchingItems, error: itemsError } = await supabase
              .from('order_items')
              .select('order_id')
              .in('order_id', orderIds)
              .eq('product_id', selectedProduct.id);
            if (itemsError) throw itemsError;

            const reviewedOrders = new Set(reviews.map(review => review.order_id));
            eligibleOrder = matchingItems.find(item => !reviewedOrders.has(item.order_id))?.order_id || '';
          }
        }

        if (active) {
          setProductReviews(reviews);
          setReviewEligibility(eligibleOrder);
          setReviewStatus('ready');
        }
      } catch (error) {
        console.error('Impossible de charger les avis vérifiés.', error);
        if (active) setReviewStatus('error');
      }
    };

    void loadReviews();
    return () => { active = false; };
  }, [profile?.id, profile?.type, reviewRefresh, selectedProduct?.id]);

  useEffect(() => { localStorage.setItem(STORAGE.cart, JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem(STORAGE.saved, JSON.stringify(saved)); }, [saved]);
  useEffect(() => { localStorage.setItem(STORAGE.checkout, JSON.stringify(checkout)); }, [checkout]);
  useEffect(() => { localStorage.setItem(STORAGE.certification, certification); }, [certification]);
  useEffect(() => {
    const pruneExpiredStories = () => setStories(current => current.filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000));
    const timer = window.setInterval(pruneExpiredStories, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { localStorage.setItem(STORAGE.currency, JSON.stringify(displayCurrency)); }, [displayCurrency]);
  useEffect(() => { localStorage.setItem(STORAGE.messageFilters, JSON.stringify(customMessageFiltersByUser)); }, [customMessageFiltersByUser]);
  useEffect(() => {
    if (!bulkMenuOpen) return undefined;
    const handleMenuDismiss = event => {
      if (event.type === 'keydown') {
        if (event.key === 'Escape') setBulkMenuOpen(false);
        return;
      }
      if (!messageBulkAnchorRef.current?.contains(event.target)) setBulkMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleMenuDismiss);
    document.addEventListener('keydown', handleMenuDismiss);
    return () => {
      document.removeEventListener('pointerdown', handleMenuDismiss);
      document.removeEventListener('keydown', handleMenuDismiss);
    };
  }, [bulkMenuOpen]);
  useEffect(() => {
    setAccountView('home');
    setSellerView('overview');
    setSellerMenuOpen(false);
    setProfilePhotoPreview('');
  }, [profile?.id]);
  useEffect(() => {
    if (!sellerMenuOpen) return undefined;
    const closeSellerMenu = event => {
      if (event.type === 'keydown' && event.key === 'Escape') setSellerMenuOpen(false);
    };
    document.addEventListener('keydown', closeSellerMenu);
    return () => document.removeEventListener('keydown', closeSellerMenu);
  }, [sellerMenuOpen]);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlideIndex(index => index + 1), 6000);
    return () => window.clearTimeout(timer);
  }, [slideIndex]);
  useEffect(() => {
    if (!storyViewer || storyPaused) return undefined;
    const timer = window.setTimeout(() => {
      moveStory(1);
    }, storyViewer.mediaType === 'video' ? 45_000 : 5_000);
    return () => window.clearTimeout(timer);
  }, [storyViewer, storyPaused, activeStoryIndex, storyQueue.length]);
  // L'éditeur de vitrine se ferme quand on quitte sa propre boutique.
  useEffect(() => {
    if (route.page !== 'boutique' || (profile && route.id !== profile.shopId)) setStorefrontEditing(false);
  }, [route.page, route.id, profile]);
  // On ne descend en bas du fil que lorsqu'un message arrive (pas pour une modification).
  const messageCountKey = databaseConversations.reduce((total, conversation) => total + (conversation.messages?.length || 0), 0);
  useEffect(() => {
    const element = threadScrollRef.current;
    if (route.page === 'messages' && element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [route.page, route.id, messageCountKey]);
  useEffect(() => {
    if (!selectedProduct && !storyViewer && !menuOpen && !storyComposerOpen) return undefined;
    const closeOverlays = event => {
      if (event.key === 'Escape') {
        setSelectedProduct(null);
        setSellerChat(false);
        setStoryViewer(null);
        setMenuOpen(false);
      }
      if (storyViewer && event.key === 'ArrowRight') { event.preventDefault(); moveStory(1); }
      if (storyViewer && event.key === 'ArrowLeft') { event.preventDefault(); moveStory(-1); }
    };
    window.addEventListener('keydown', closeOverlays);
    return () => window.removeEventListener('keydown', closeOverlays);
  }, [activeStoryIndex, menuOpen, selectedProduct, storyComposerOpen, storyQueue, storyViewer]);
  useEffect(() => {
    if (!storyComposerOpen && !storyViewer) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [storyComposerOpen, storyViewer]);
  async function persistProfile(nextProfile, scope = 'all') {
    if (!supabase || !nextProfile?.id) return false;
    setProfileSyncStatus('saving');
    setProfileSyncError('');
    try {
      let avatarUrl = nextProfile.profilePhoto || '';
      if (scope !== 'shop' && avatarUrl.startsWith('data:')) {
        const blob = await fetch(avatarUrl).then(response => response.blob());
        const path = `${nextProfile.id}/profile/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('story-images').upload(path, blob, { contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;
        avatarUrl = supabase.storage.from('story-images').getPublicUrl(path).data.publicUrl;
      }
      if (scope !== 'shop') {
      const { data: savedProfile, error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: nextProfile.name || '',
          phone: nextProfile.phone || '',
          home_address: nextProfile.homeAddress || '',
          avatar_url: avatarUrl
        })
        .eq('id', nextProfile.id)
        .select('id')
        .maybeSingle();
      if (profileError) throw profileError;
      if (!savedProfile) throw new Error('Le profil n’a pas été retrouvé.');
      }

      // Vendeur : la photo de profil sert aussi de logo de boutique.
      let shopLogoUrl = nextProfile.type === 'vendeur' ? avatarUrl || nextProfile.shopLogo || '' : nextProfile.shopLogo || '';
      let rateChanged = false;
      if (nextProfile.type === 'vendeur' && scope !== 'profile') {
        if (shopLogoUrl.startsWith('data:')) {
          const blob = await fetch(shopLogoUrl).then(response => response.blob());
          const path = `${nextProfile.id}/shops/${crypto.randomUUID()}.jpg`;
          const { error: logoUploadError } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
          if (logoUploadError) throw logoUploadError;
          shopLogoUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
        }
        const shopPayload = {
            name: nextProfile.shopName || '',
            phone: nextProfile.shopPhone || '',
            location: nextProfile.shopLocation || '',
            address: nextProfile.shopAddress || '',
            category_id: nextProfile.shopCategory || null,
            description: nextProfile.shopDescription || '',
            services: nextProfile.shopServices || '',
            business_id: nextProfile.shopBusinessId || '',
            ai_enabled: Boolean(nextProfile.shopAI?.enabled),
            ai_instructions: nextProfile.shopAI?.instructions || '',
            ai_privacy_policy: nextProfile.shopAI?.policy || '',
            logo_url: shopLogoUrl,
            delivery_policy: nextProfile.shopDeliveryPolicy || '',
            delivery_zones: nextProfile.shopDeliveryZones || [],
            privacy_policy: nextProfile.shopPrivacyPolicy || '',
            accepts_cash: Boolean(nextProfile.shopAcceptsCash),
            accepts_mobile_money: Boolean(nextProfile.shopAcceptsMobileMoney),
            accepts_credit: Boolean(nextProfile.shopAcceptsCredit),
            latitude: nextProfile.shopLatitude === '' ? null : nextProfile.shopLatitude,
            longitude: nextProfile.shopLongitude === '' ? null : nextProfile.shopLongitude,
            ...(nextProfile.shopExchangeRate != null ? { exchange_rate: nextProfile.shopExchangeRate } : {})
          };
        rateChanged = nextProfile.shopExchangeRate != null && nextProfile.shopExchangeRate !== profile?.shopExchangeRate;
        const updateShop = payload => supabase.from('shops').update(payload).eq('owner_id', nextProfile.id).select('id').maybeSingle();
        let { data: savedShop, error: shopError } = await updateShop(shopPayload);
        if (shopError?.code === '42501') {
          // Avant la mise à jour de la base, ces colonnes ne sont pas encore modifiables :
          // on enregistre le reste de la boutique.
          const { delivery_zones: _zones, exchange_rate: _rate, ...basePayload } = shopPayload;
          ({ data: savedShop, error: shopError } = await updateShop(basePayload));
          if (!shopError) setNotice('Boutique enregistrée. Les zones de livraison et le taux de change seront modifiables après la mise à jour du serveur.');
        }
        if (shopError) throw shopError;
        if (!savedShop) throw new Error('La boutique associée à ce compte est introuvable.');
      }
      const storedProfile = { ...nextProfile, profilePhoto: avatarUrl, shopLogo: shopLogoUrl };
      setProfile(current => current?.id === nextProfile.id ? storedProfile : current);
      if (nextProfile.type === 'vendeur' && scope === 'profile') {
        // Le serveur recopie la photo sur la boutique ; on fait de même à l'écran.
        setDatabaseShops(current => current.map(shop => shop.id === nextProfile.shopId ? { ...shop, logoUrl: shopLogoUrl } : shop));
        setDatabaseProducts(current => current.map(product => product.shopId === nextProfile.shopId ? { ...product, shopLogo: shopLogoUrl } : product));
        setStories(current => current.map(story => story.shopId === nextProfile.shopId ? { ...story, profilePhoto: shopLogoUrl } : story));
      }
      if (nextProfile.type === 'vendeur' && scope !== 'profile') {
        setDatabaseShops(current => current.map(shop => shop.id === nextProfile.shopId ? {
          ...shop,
          name: storedProfile.shopName,
          phone: storedProfile.shopPhone,
          address: storedProfile.shopAddress,
          category: storedProfile.shopCategory,
          description: storedProfile.shopDescription,
          services: storedProfile.shopServices,
          logoUrl: shopLogoUrl,
          deliveryPolicy: storedProfile.shopDeliveryPolicy,
          deliveryZones: storedProfile.shopDeliveryZones,
          privacyPolicy: storedProfile.shopPrivacyPolicy,
          acceptsCash: storedProfile.shopAcceptsCash,
          acceptsMobileMoney: storedProfile.shopAcceptsMobileMoney,
          acceptsCredit: storedProfile.shopAcceptsCredit,
          latitude: storedProfile.shopLatitude,
          longitude: storedProfile.shopLongitude,
          aiEnabled: Boolean(storedProfile.shopAI?.enabled),
          aiInstructions: storedProfile.shopAI?.instructions || '',
          exchangeRate: storedProfile.shopExchangeRate || shop.exchangeRate
        } : shop));
        if (rateChanged) void fetchProducts().then(setDatabaseProducts).catch(() => {});
      }
      setProfileSyncStatus('saved');
      setProfilePhotoPreview('');
      setNotice(nextProfile.type === 'vendeur' ? 'Profil et boutique enregistrés.' : 'Profil enregistré.');
      return true;
    } catch (error) {
      console.error('Impossible d’enregistrer le profil.', error);
      const message = error?.code === '42501' || /permission denied/i.test(error?.message || '')
        ? 'Le serveur refuse encore cette modification : la mise à jour de la base de données (droits d’enregistrement du profil) doit être appliquée.'
        : error?.code === '23514'
          ? 'Une valeur saisie n’est pas acceptée (taux de change, téléphone ou zone de livraison). Vérifiez les champs puis réessayez.'
          : error?.message?.includes('Payload too large') || error?.statusCode === '413'
            ? 'La photo est trop lourde. Choisissez une image plus légère.'
            : error?.message || 'Les modifications ne sont pas enregistrées. Vérifiez votre connexion puis réessayez.';
      setProfileSyncStatus('error');
      setProfileSyncError(message);
      setNotice(message);
      return false;
    }
  }

  const products = databaseProducts;
  const productIdsKey = databaseProducts.map(product => product.id).join(',');
  useEffect(() => {
    if (!supabase || !productIdsKey) return undefined;
    let active = true;
    supabase.rpc('get_product_ratings', { p_products: productIdsKey.split(',') }).then(({ data, error }) => {
      if (!active || error) return;
      setProductRatings(Object.fromEntries((data || []).map(row => [row.product_id, { rating: Number(row.rating), count: Number(row.review_count) }])));
    });
    return () => { active = false; };
  }, [productIdsKey, reviewRefresh]);
  const productImages = product => [...new Set([product.image, ...(product.images || [])].filter(image => typeof image === 'string' && image.length > 0))];
  const visibleStories = stories
    .filter(story => Date.now() - (story.createdAt || 0) < 24 * 60 * 60 * 1000)
    .filter(story => !supabase || isDatabaseId(story.id))
    .sort((left, right) => left.createdAt - right.createdAt);
  const storyList = visibleStories;
  const storyGroups = [...new Set(storyList.map(story => story.shopId))]
    .map(shopId => storyList.filter(story => story.shopId === shopId))
    .sort((left, right) => (right.at(-1)?.createdAt || 0) - (left.at(-1)?.createdAt || 0));

  const cartCount = cart.reduce((total, item) => total + (products.some(product => product.id === item.id) ? item.qty : 0), 0);
  const unreadMessageCount = databaseConversations.reduce((total, conversation) => total + Number(conversation.unreadCount || 0), 0);
  const unreadNotificationCount = databaseNotifications.filter(notification => notification.read_at == null && notification.is_read !== true).length;
  const activeCategory = MENU_CATEGORIES.find(category => category.id === route.id);
  const listedProducts = useMemo(() => {
    let result = [...products];
    if (route.page === 'categorie' && activeCategory) {
      result = result.filter(product => activeCategory.products.includes(product.cat));
      if (subcategory && subcategory !== 'Tout voir') {
        const words = subcategory.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const matches = result.filter(product => {
          const name = `${product.name} ${product.desc || ''}`.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const patterns = {
            'fruits et legumes': /tomate|fruit|legume|haricot/,
            'riz et cereales': /riz|farine|cereale|sucre/,
            'huile de palme': /huile/,
            boulangerie: /gateau|mandazi|pain|boulanger/,
            voitures: /voiture|citadine|auto/,
            velos: /velo/,
            telephones: /telephone|galaxy|iphone|tecno|infinix|redmi|itel/,
            ordinateurs: /ordinateur|laptop|lenovo|dell|hp /,
            ecouteurs: /ecouteur/,
            accessoires: /chargeur|batterie|souris|coque|sac/,
            materiaux: /peinture|materiau/,
            peinture: /peinture/,
            quincaillerie: /marteau|perceuse|outil|cadenas|rallonge/
          };
          return (patterns[words] || new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')).test(name);
        });
        result = matches;
      }
    }
    if (route.page === 'recherche') {
      const normalized = normalizeSearchText(query);
      result = normalized
        ? result.filter(product => normalizeSearchText(`${product.name} ${product.desc || ''} ${product.shopName || ''} ${product.cat || ''}`).includes(normalized))
        : [];
    }
    if (minimumPrice !== '') result = result.filter(product => Number(product.price) >= Number(minimumPrice));
    if (maximumPrice !== '') result = result.filter(product => Number(product.price) <= Number(maximumPrice));
    if (selectedShop) result = result.filter(product => product.shopId === selectedShop);
    if (inStockOnly) result = result.filter(product => product.stock != null && Number(product.stock) > 0);
    if (deliveryFilter === 'same-day') result = result.filter(product => product.delivery?.sameDay);
    if (deliveryFilter === 'scheduled') result = result.filter(product => !product.delivery?.sameDay);
    if (sort === 'cheap') result.sort((a, b) => a.price - b.price);
    if (sort === 'expensive') result.sort((a, b) => b.price - a.price);
    if (sort === 'newest') result.sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0));
    return result;
  }, [activeCategory, deliveryFilter, inStockOnly, maximumPrice, minimumPrice, products, query, route.id, route.page, selectedShop, sort, subcategory]);

  const featuredProducts = useMemo(() => products.slice(0, 8), [products]);
  const searchSuggestions = useMemo(() => {
    const term = normalizeSearchText(query);
    if (!term) return { products: [], shops: [], categories: [] };
    const matchingProducts = products.filter(product =>
      normalizeSearchText(`${product.name} ${product.desc || ''} ${product.shopName || ''} ${product.cat || ''}`).includes(term)
    );
    const shops = [...new Map(products
      .filter(product => product.shopId && product.shopName && normalizeSearchText(product.shopName).includes(term))
      .map(product => [product.shopId, { id: product.shopId, name: product.shopName }])).values()].slice(0, 2);
    return {
      products: matchingProducts.slice(0, 4),
      shops,
      categories: MENU_CATEGORIES.filter(category => normalizeSearchText(category.label).includes(term)).slice(0, 3)
    };
  }, [products, query]);

  function navigate(href) {
    setMenuOpen(false);
    if (location.hash === href) setRoute(getRoute());
    else location.hash = href;
  }

  function openCategory(category, child = 'Tout voir') {
    setSearchOpen(false);
    setSubcategory(child);
    setSort('popular');
    setMenuOpen(false);
    navigate(`#/categorie/${category.id}`);
  }

  function openStore(shopId) {
    setSearchOpen(false);
    navigate(`#/boutique/${encodeURIComponent(shopId)}`);
  }

  function openStoriesFor(story) {
    const queue = storyGroups.find(group => group.some(item => item.id === story.id)) || [story];
    setStoryQueue(queue.length ? queue : [story]);
    setActiveStoryIndex(0);
    setStoryPaused(false);
    setStoryViewer(queue[0] || story);
    const seenIds = [...new Set([...seenStoryIds, ...queue.map(item => item.id)])];
    setSeenStoryIds(seenIds);
    try {
      localStorage.setItem('sokotn_seen_stories', JSON.stringify(seenIds));
    } catch (error) {
      console.warn('Impossible de mémoriser les stories déjà consultées.', error);
    }
    const firstStory = queue[0] || story;
    if (supabase && profile?.id && isDatabaseId(firstStory.id)) void supabase.rpc('record_story_view', { p_story_id: firstStory.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.', error); });
  }

  function moveStory(direction = 1) {
    const nextIndex = activeStoryIndex + direction;
    let nextQueue = storyQueue;
    let resolvedIndex = nextIndex;
    if (nextIndex < 0 || nextIndex >= storyQueue.length) {
      const groupIndex = storyGroups.findIndex(group => group.some(item => item.shopId === storyViewer?.shopId));
      const nextGroup = storyGroups[groupIndex + direction];
      if (!nextGroup) { setStoryViewer(null); setStoryPaused(false); return; }
      nextQueue = nextGroup;
      resolvedIndex = direction > 0 ? 0 : nextGroup.length - 1;
      setStoryQueue(nextQueue);
    }
    setStoryPaused(false);
    setActiveStoryIndex(resolvedIndex);
    const nextStory = nextQueue[resolvedIndex];
    setStoryViewer(nextStory);
    if (supabase && profile?.id && isDatabaseId(nextStory.id)) void supabase.rpc('record_story_view', { p_story_id: nextStory.id }).then(({ error }) => { if (error) console.info('Les statistiques de stories nécessitent la migration marketplace.', error); });
  }

  async function deleteStory(story) {
    if (!supabase || !profile?.shopId || !window.confirm('Supprimer définitivement cette story ?')) return;
    try {
      const { error } = await supabase.from('stories').delete().eq('id', story.id).eq('shop_id', profile.shopId);
      if (error) throw error;
      setStories(current => current.filter(item => item.id !== story.id));
      setStoryViewer(null);
      if (story.storagePath) {
        const { error: storageError } = await supabase.storage.from('story-images').remove([story.storagePath]);
        if (storageError) {
          console.error('La story a été supprimée, mais son média est resté dans le stockage.', storageError);
          setNotice('Story supprimée. Le nettoyage de son média a échoué et doit être réessayé.');
          return;
        }
      }
      setNotice('Story supprimée.');
    } catch (error) {
      console.error('Impossible de supprimer cette story.', error);
      setNotice(error.message || 'Impossible de supprimer cette story.');
    }
  }

  async function addReviewPhoto(file) {
    try {
      if (reviewPhotos.length >= 3) throw new Error('3 photos maximum par avis.');
      const dataUrl = await readStoryPhoto(file);
      if (dataUrl) setReviewPhotos(current => [...current, dataUrl].slice(0, 3));
    } catch (error) {
      setNotice(error.message);
    }
  }

  function readStoryPhoto(file) {
    if (!file || !file.size) return Promise.resolve('');
    if (!file.type.startsWith('image/')) return Promise.reject(new Error('Choisissez une image.'));
    if (file.size > 8 * 1024 * 1024) return Promise.reject(new Error('La photo doit faire moins de 8 Mo.'));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire cette photo.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Cette image ne peut pas être affichée.'));
        image.onload = () => {
          const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          const context = canvas.getContext('2d');
          if (!context) {
            reject(new Error('La compression de cette photo est indisponible.'));
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function subcategoryCount(category, child) {
    const categoryProducts = products.filter(product => category.products.includes(product.cat));
    if (child === 'Tout voir') return categoryProducts.length;
    const termMap = {
      'Fruits et légumes': /tomate|fruit|legume|haricot/i,
      'Riz et céréales': /riz|farine|cereale|sucre/i,
      'Huile de palme': /huile/i,
      'Boulangerie': /gateau|mandazi|pain|boulanger/i,
      'Voitures': /voiture|citadine|auto/i,
      'Vélos': /velo/i,
      'Téléphones': /telephone|galaxy|iphone|tecno|infinix|redmi|itel/i,
      'Ordinateurs': /ordinateur|laptop|lenovo|dell|hp /i,
      'Écouteurs': /ecouteur/i,
      'Accessoires': /chargeur|batterie|souris|coque|sac/i,
      'Matériaux': /peinture|materiau/i,
      'Peinture': /peinture/i,
      'Quincaillerie': /marteau|perceuse|outil|cadenas|rallonge/i
    };
    const expression = termMap[child] || new RegExp(child.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    return categoryProducts.filter(product => expression.test(`${product.name} ${product.desc || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '') || product.cat === child.toLowerCase())).length;
  }

  function openProduct(product) {
    setSearchOpen(false);
    setSelectedImageIndex(0);
    setSelectedProduct(product);
    if (supabase && profile?.id && isDatabaseId(product.id)) void supabase.rpc('record_product_view', { p_product_id: product.id }).then(({ error }) => { if (error) console.info('Les statistiques produits nécessitent la migration marketplace.'); });
  }

  async function toggleShopFollow(shop) {
    if (!profile?.id || profile.type !== 'client') {
      setNotice('Connectez-vous avec un compte client pour suivre cette boutique.');
      return;
    }
    const exists = followedShops.some(item => item.shop_id === shop.id);
    try {
      const result = exists
        ? await supabase.from('shop_follows').delete().eq('follower_id', profile.id).eq('shop_id', shop.id)
        : await supabase.from('shop_follows').insert({ follower_id: profile.id, shop_id: shop.id });
      if (result.error) throw result.error;
      setFollowedShops(current => exists ? current.filter(item => item.shop_id !== shop.id) : [{ shop_id: shop.id, shops: shop }, ...current]);
      setNotice(exists ? `Vous ne suivez plus ${shop.name}.` : `Vous suivez maintenant ${shop.name}.`);
    } catch (error) {
      console.error('Impossible de modifier les boutiques suivies.', error);
      setNotice('Impossible de mettre à jour votre abonnement. Vérifiez que la migration marketplace est installée.');
    }
  }

  function buildConversation(conversation, userId, profileType) {
    const orderedMessages = (conversation.messages || [])
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    return {
      ...conversation,
      unreadCount: orderedMessages.filter(message => message.sender_id !== userId && !message.read_at).length,
      lastActivityAt: orderedMessages.at(-1)?.created_at || conversation.created_at,
      messages: orderedMessages.map(message => mapMessage(message, userId, profileType))
    };
  }

  // Charge une discussion inconnue (nouvelle) et le nom/la photo de l'interlocuteur.
  async function loadConversation(conversationId) {
    if (!supabase || !profile?.id || !conversationId) return null;
    const [{ data, error }, contactsResult] = await Promise.all([
      supabase.from('conversations').select('*, shops!conversations_shop_id_fkey(id, name, location, phone, logo_url, owner_id, ai_enabled), messages!messages_conversation_id_fkey(*)').eq('id', conversationId).maybeSingle(),
      supabase.rpc('get_conversation_contacts')
    ]);
    if (error || !data) { if (error) console.error('Impossible de charger la discussion.', error); return null; }
    const conversation = buildConversation(data, profile.id, profile.type);
    if (!contactsResult.error) {
      setConversationContacts(Object.fromEntries((contactsResult.data || []).map(row => [row.conversation_id, {
        userId: row.user_id, name: (row.full_name || '').trim(), avatarUrl: row.avatar_url || '',
        role: row.role || '', memberSince: row.member_since || null, orderCount: row.order_count == null ? null : Number(row.order_count)
      }])));
    }
    setDatabaseConversations(current => [conversation, ...current.filter(item => item.id !== conversation.id)]
      .sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at)));
    setHiddenConversationIds(current => current.filter(id => id !== conversation.id));
    return conversation;
  }

  // Vitrine : bannière, textes, couleur et produits vedettes.
  async function saveStorefront(draft, successMessage = 'Vitrine publiée. Vos clients voient maintenant la nouvelle version.') {
    if (!supabase || profile?.type !== 'vendeur' || !profile.shopId) return false;
    try {
      let coverUrl = draft.coverUrl || '';
      if (draft.coverFile) {
        const path = `${profile.id}/shops/cover-${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('product-images').upload(path, draft.coverFile, { contentType: 'image/jpeg' });
        if (uploadError) throw uploadError;
        coverUrl = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      } else if (coverUrl.startsWith('blob:')) {
        coverUrl = '';
      }
      const { coverFile: _file, ...settings } = draft;
      const storefront = { ...settings, coverUrl, headline: settings.headline.trim(), tagline: settings.tagline.trim(), ctaLabel: settings.ctaLabel.trim(), announcement: settings.announcement.trim() };
      const { error } = await supabase.from('shops').update({ storefront }).eq('owner_id', profile.id).select('id').single();
      if (error) {
        if (error.code === 'PGRST204' || error.code === '42703' || error.code === '42501') {
          setNotice('La personnalisation de la vitrine sera disponible après la mise à jour du serveur.');
          return false;
        }
        throw error;
      }
      setProfile(current => current ? { ...current, shopStorefront: storefront } : current);
      setDatabaseShops(current => current.map(shop => shop.id === profile.shopId ? { ...shop, storefront } : shop));
      setNotice(successMessage);
      return true;
    } catch (error) {
      console.error('Impossible de publier la vitrine.', error);
      setNotice(error?.message?.includes('Payload too large') ? 'La photo de bannière est trop lourde.' : 'La vitrine n’a pas pu être publiée. Réessayez.');
      return false;
    }
  }

  // Photo de couverture du vendeur (comme sur Facebook) : elle sert de fond à la bannière de la vitrine.
  async function saveShopCover(file) {
    if (profile?.type !== 'vendeur') return false;
    const base = normalizeStorefront(profile.shopStorefront);
    if (!file) return saveStorefront({ ...base, coverUrl: '' }, 'Photo de couverture retirée.');
    if (!file.type.startsWith('image/')) { setNotice('Choisissez une photo (JPEG ou PNG).'); return false; }
    try {
      const coverFile = await compressImage(file, 1920, 0.85);
      return saveStorefront({ ...base, coverPosition: 50, coverFile }, 'Photo de couverture mise à jour.');
    } catch {
      setNotice('Cette photo n’a pas pu être lue.');
      return false;
    }
  }

  // Le vendeur écrit à un client de l'annuaire.
  async function startCustomerConversation(customerId) {
    if (!supabase || profile?.type !== 'vendeur') return false;
    const { data: conversationId, error } = await supabase.rpc('start_customer_conversation', { p_customer_id: customerId });
    if (error) { setNotice(error.message || 'Impossible d’ouvrir cette discussion.'); return false; }
    if (!databaseConversationsRef.current.some(item => item.id === conversationId)) await loadConversation(conversationId);
    setActiveConversation(conversationId);
    navigate(`#/messages/${conversationId}`);
    return true;
  }

  async function listCustomers(search = '', offset = 0) {
    const { data, error } = await supabase.rpc('list_customers', { p_search: search, p_limit: 30, p_offset: offset });
    if (error) throw error;
    return data || [];
  }

  async function setDiscoverable(discoverable) {
    if (!supabase || !profile?.id) return;
    const previous = profile.discoverable !== false;
    setProfile(current => current ? { ...current, discoverable } : current);
    const { error } = await supabase.from('profiles').update({ discoverable }).eq('id', profile.id);
    if (error) {
      setProfile(current => current ? { ...current, discoverable: previous } : current);
      setNotice('Ce réglage sera disponible après la mise à jour du serveur.');
    } else {
      setNotice(discoverable ? 'Les boutiques peuvent maintenant vous trouver.' : 'Vous n’apparaissez plus dans la liste des clients des boutiques.');
    }
  }

  // Noms des interlocuteurs, détection des nouvelles colonnes et accusés « distribué ».
  async function loadMessagingExtras(userId, conversationRows) {
    const [extrasProbe, contactsResult, statesResult] = await Promise.all([
      supabase.from('messages').select('delivered_at, attachment_path').limit(1),
      supabase.rpc('get_conversation_contacts'),
      supabase.from('message_user_states').select('message_id, starred_at, hidden_at').eq('user_id', userId)
    ]);
    const messageExtras = !extrasProbe.error;
    const messageActions = !statesResult.error;
    setSchemaFeatures(current => ({ ...current, messageExtras, messageActions, contacts: !contactsResult.error }));
    if (messageActions) {
      setMessageStates(Object.fromEntries((statesResult.data || []).map(row => [row.message_id, {
        starred: Boolean(row.starred_at), hidden: Boolean(row.hidden_at)
      }])));
    }
    if (!contactsResult.error) {
      setConversationContacts(Object.fromEntries((contactsResult.data || []).map(row => [row.conversation_id, {
        userId: row.user_id, name: (row.full_name || '').trim(), avatarUrl: row.avatar_url || '',
        role: row.role || '', memberSince: row.member_since || null, orderCount: row.order_count == null ? null : Number(row.order_count)
      }])));
    }
    if (!messageExtras) return;
    const undelivered = conversationRows.flatMap(row => (row.messages || []))
      .filter(message => message.sender_id !== userId && !message.delivered_at)
      .map(message => message.id);
    if (!undelivered.length) return;
    const { error } = await supabase.from('messages').update({ delivered_at: new Date().toISOString() }).in('id', undelivered.slice(0, 500));
    if (error) console.info('Accusés de réception non enregistrés.', error);
  }

  function playIncomingSound() {
    if (document.visibilityState === 'visible') return;
    try { navigator.vibrate?.(80); } catch { /* facultatif */ }
  }

  function conversationRecipientId(conversation) {
    if (!conversation || !profile?.id) return '';
    return conversation.customer_id === profile.id ? conversation.seller_id : conversation.customer_id;
  }

  function openConversation(shopId, storyContext = null) {
    setActiveConversation(shopId);
    setPendingStoryContext(storyContext);
    if (storyContext) setMessageDraft(`Bonjour, je vous contacte au sujet de cette story.`);
    const conversation = databaseConversations.find(item => profile?.type === 'vendeur'
      ? item.id === shopId
      : item.shop_id === shopId);
    if (conversation && supabase && profile?.id) {
      const readAt = new Date().toISOString();
      void supabase.from('messages').update(schemaFeatures.messageExtras ? { read_at: readAt, delivered_at: readAt } : { read_at: readAt })
        .eq('conversation_id', conversation.id)
        .neq('sender_id', profile.id)
        .is('read_at', null)
        .then(({ error }) => {
          if (error) console.error('Impossible de marquer les messages comme lus.', error);
          else setDatabaseConversations(current => current.map(item => item.id === conversation.id
            ? { ...item, unreadCount: 0, messages: item.messages.map(message => message.role === (profile.type === 'vendeur' ? 'client' : 'seller') ? { ...message, readAt: new Date().toISOString() } : message) }
            : item));
        });
    }
    navigate(`#/messages/${shopId}`);
  }

  // Actions sur un message : modifier, supprimer, épingler, important.
  function patchLocalMessage(conversationId, messageId, patch) {
    setDatabaseConversations(current => current.map(item => item.id !== conversationId ? item : {
      ...item,
      messages: item.messages.map(message => message.id === messageId ? { ...message, ...patch } : message)
    }));
  }

  function actionsUnavailable() {
    if (!supabase || !profile?.id) { setNotice('Connectez-vous pour gérer vos messages.'); return true; }
    if (!schemaFeatures.messageActions) { setNotice('Cette action sera disponible après la mise à jour du serveur.'); return true; }
    return false;
  }

  async function editMessage(conversationId, messageId, body) {
    if (actionsUnavailable()) return false;
    const { data, error } = await supabase.rpc('edit_message', { p_message_id: messageId, p_body: body });
    if (error) { setNotice(error.message || 'Impossible de modifier ce message.'); return false; }
    patchLocalMessage(conversationId, messageId, { text: data?.body ?? body.trim(), editedAt: data?.edited_at || new Date().toISOString() });
    return true;
  }

  async function deleteMessageForEveryone(conversationId, message) {
    if (actionsUnavailable()) return;
    const { data: attachmentPath, error } = await supabase.rpc('delete_message_for_everyone', { p_message_id: message.id });
    if (error) { setNotice(error.message || 'Impossible de supprimer ce message.'); return; }
    patchLocalMessage(conversationId, message.id, { text: '', attachment: null, storyContext: null, pinnedAt: null, deletedAt: new Date().toISOString() });
    if (attachmentPath) {
      const { error: storageError } = await supabase.storage.from('message-attachments').remove([attachmentPath]);
      if (storageError) console.info('Pièce jointe non effacée du stockage.', storageError);
    }
  }

  async function setMessageState(messageId, patch) {
    if (actionsUnavailable()) return false;
    const previous = messageStates[messageId] || {};
    const next = { ...previous, ...patch };
    setMessageStates(current => ({ ...current, [messageId]: next }));
    const { error } = await supabase.from('message_user_states').upsert({
      message_id: messageId,
      user_id: profile.id,
      starred_at: next.starred ? new Date().toISOString() : null,
      hidden_at: next.hidden ? new Date().toISOString() : null
    });
    if (error) {
      setMessageStates(current => ({ ...current, [messageId]: previous }));
      setNotice(error.message || 'Impossible d’enregistrer ce changement.');
      return false;
    }
    return true;
  }

  async function deleteMessageForMe(message) {
    if (await setMessageState(message.id, { hidden: true })) setNotice('Message supprimé pour vous.');
  }

  async function toggleMessageStar(message) {
    const starred = !messageStates[message.id]?.starred;
    if (await setMessageState(message.id, { starred })) setNotice(starred ? 'Message marqué comme important.' : 'Message retiré des importants.');
  }

  async function toggleMessagePin(conversationId, message) {
    if (actionsUnavailable()) return;
    const pinned = !message.pinnedAt;
    const { data, error } = await supabase.rpc('set_message_pinned', { p_message_id: message.id, p_pinned: pinned });
    if (error) { setNotice(error.message || 'Impossible d’épingler ce message.'); return; }
    patchLocalMessage(conversationId, message.id, { pinnedAt: data?.pinned_at || null });
    setNotice(pinned ? 'Message épinglé.' : 'Message désépinglé.');
  }

  async function sendConversationAttachment({ file, type, duration = null, caption = '', replyToId = null }) {
    if (!activeConversation || messageSending) return;
    if (!supabase || !profile?.id) { setNotice('Connectez-vous pour envoyer des photos et des messages vocaux.'); return; }
    if (!schemaFeatures.messageExtras) { setNotice('L’envoi de photos et de vocaux sera disponible après la mise à jour du serveur.'); return; }
    const currentRemoteConversation = databaseConversations.find(conversation => profile.type === 'vendeur'
      ? conversation.id === activeConversation
      : conversation.shop_id === activeConversation);
    const selectedRemoteShop = databaseShops.find(shop => shop.id === activeConversation);
    if (!currentRemoteConversation && !selectedRemoteShop) { setNotice('Cette conversation est introuvable.'); return; }
    await sendRemoteMessage(caption, currentRemoteConversation, selectedRemoteShop, pendingStoryContext, { file, type, duration }, replyToId);
  }

  function sendConversationMessage(event, { replyToId = null } = {}) {
    event?.preventDefault?.();
    const text = messageDraft.trim();
    if (!text || !activeConversation || messageSending) return;
    if (supabase && profile?.id) {
      const currentRemoteConversation = databaseConversations.find(conversation =>
        profile.type === 'vendeur'
          ? conversation.id === activeConversation
          : conversation.shop_id === activeConversation
      );
      const selectedRemoteShop = databaseShops.find(shop => shop.id === activeConversation);
      if (currentRemoteConversation || selectedRemoteShop) {
        void sendRemoteMessage(text, currentRemoteConversation, selectedRemoteShop, pendingStoryContext, null, replyToId);
        return;
      }
    }
    setNotice('Connectez-vous pour envoyer et conserver vos messages.');
  }

  async function sendRemoteMessage(text, currentConversation, selectedShop, storyContext = null, attachment = null, replyToId = null) {
    let conversation = currentConversation;
    setMessageSending(true);
    try {
      if (!conversation && profile?.type !== 'vendeur' && selectedShop) {
        const { data: shop, error: shopError } = await supabase
          .from('shops')
          .select('id, owner_id')
          .eq('id', selectedShop.id)
          .single();
        if (shopError) throw shopError;
        const { data: existing, error: lookupError } = await supabase
          .from('conversations')
          .select('id, customer_id, seller_id, shop_id, shops!conversations_shop_id_fkey(id, name, location, phone, owner_id, ai_enabled)')
          .eq('customer_id', profile.id)
          .eq('shop_id', shop.id)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) {
          conversation = { ...existing, messages: [] };
        } else {
          const { data, error } = await supabase
            .from('conversations')
            .insert({ customer_id: profile.id, seller_id: shop.owner_id, shop_id: shop.id })
            .select('id, customer_id, seller_id, shop_id, shops!conversations_shop_id_fkey(id, name, location, phone, owner_id, ai_enabled)')
            .single();
          if (error) throw error;
          conversation = { ...data, messages: [] };
        }
      }
      if (!conversation) {
        setNotice('Cette conversation est introuvable.');
        return;
      }

      let attachmentPath = null;
      if (attachment) {
        attachmentPath = await uploadAttachment(supabase, { conversationId: conversation.id, userId: profile.id, file: attachment.file, type: attachment.type });
      }
      const { data: message, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversation.id,
          sender_id: profile.id,
          body: text,
          ...(attachmentPath ? { attachment_path: attachmentPath, attachment_type: attachment.type, attachment_duration: attachment.duration ?? null } : {}),
          ...(replyToId && schemaFeatures.messageActions ? { reply_to_id: replyToId } : {}),
          story_id: storyContext?.id || null,
          story_snapshot: storyContext ? {
            id: storyContext.id,
            shopId: storyContext.shopId,
            shopName: storyContext.shopName,
            image: storyContext.image,
            text: storyContext.text,
            productId: storyContext.productId
          } : {}
        })
        .select('*')
        .single();
      if (error) throw error;
      const savedStoryContext = storyContext ? { ...storyContext } : null;
      const newMessage = { ...mapMessage(message, profile.id, profile.type), storyContext: savedStoryContext };
      await supabase.from('conversation_user_states').upsert({ conversation_id: conversation.id, user_id: profile.id, hidden_at: null });
      setDatabaseConversations(current => {
        const found = current.some(item => item.id === conversation.id);
        const next = found
          ? current.map(item => item.id === conversation.id ? { ...item, unreadCount: 0, lastActivityAt: message.created_at, messages: [...item.messages, newMessage] } : item)
          : [{ ...conversation, unreadCount: 0, lastActivityAt: message.created_at, messages: [newMessage] }, ...current];
        return next.sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at));
      });
      setConversationMessages(current => ({
        ...current,
        [activeConversation]: {
          ...(current[activeConversation] || {}),
          unread: 0,
          items: [...(current[activeConversation]?.items || []), newMessage]
        }
      }));
      if (!attachment || attachment.type === 'image') setMessageDraft('');
      setPendingStoryContext(null);
      const joinedShop = Array.isArray(conversation.shops) ? conversation.shops[0] : conversation.shops;
      if (profile.type === 'client' && joinedShop?.ai_enabled) {
        const assistantResult = await supabase.functions.invoke('soko-assistant', {
          body: { mode: 'seller', conversation_id: conversation.id }
        });
        if (assistantResult.error) {
          console.error('La réponse automatique de la boutique est indisponible.', assistantResult.error);
          setNotice('Votre message est envoyé. La réponse automatique de cette boutique est temporairement indisponible.');
        } else if (assistantResult.data?.message) {
          const answer = assistantResult.data.message;
          const aiMessage = { id: answer.id, role: 'seller', text: answer.body, at: answer.created_at, ai: true };
          setDatabaseConversations(current => current.map(item => {
            if (item.id !== conversation.id) return item;
            const alreadyReceived = item.messages.some(existing => existing.id === aiMessage.id);
            return {
              ...item,
              lastActivityAt: answer.created_at,
              messages: alreadyReceived ? item.messages : [...item.messages, aiMessage]
            };
          }).sort((a, b) => new Date(b.lastActivityAt || b.created_at) - new Date(a.lastActivityAt || a.created_at)));
          setNotice('La boutique a répondu automatiquement.');
        }
      }
    } catch (error) {
      console.error('Impossible d’envoyer le message dans Supabase.', error);
      setNotice(error.message || 'Le message n’a pas pu être envoyé.');
    } finally {
      setMessageSending(false);
    }
  }

  async function addToCart(product) {
    const found = cart.find(item => item.id === product.id);
    const quantity = (found?.qty || 0) + 1;
    if (supabase && product.stock == null) {
      setNotice('La disponibilité doit être confirmée auprès de la boutique.');
      return;
    }
    if (product.stock != null && quantity > Number(product.stock)) {
      setNotice('La quantité demandée dépasse le stock disponible.');
      return;
    }
    setCart(current => found
      ? current.map(item => item.id === product.id ? { ...item, qty: quantity } : item)
      : [...current, { id: product.id, qty: quantity }]);
    setCheckout(current => current.paymentStage === 'form' ? current : { ...current, paymentStage: 'form', orderId: '' });
    if (supabase && profile?.id && isDatabaseId(product.id)) {
      try {
        const { error } = await supabase.from('cart_items').upsert({
          user_id: profile.id,
          product_id: product.id,
          quantity
        });
        if (error) throw error;
      } catch (error) {
        console.error('Impossible de synchroniser le panier Supabase.', error);
        setNotice('Le panier a été modifié ici, mais n’a pas pu être synchronisé.');
        return;
      }
    }
    setNotice('Produit ajouté au panier');
  }

  async function toggleSaved(product, desiredState) {
    const exists = saved.includes(product.id);
    const nextSaved = desiredState ?? !exists;
    if (supabase && profile?.id && isDatabaseId(product.id)) {
      try {
        const result = nextSaved
          ? await supabase.from('favorites').upsert({ user_id: profile.id, product_id: product.id })
          : await supabase.from('favorites').delete().eq('user_id', profile.id).eq('product_id', product.id);
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Impossible de mettre à jour les favoris Supabase.', error);
        setNotice('La mise à jour des favoris a échoué.');
        return false;
      }
    }
    setSaved(current => nextSaved ? [...new Set([...current, product.id])] : current.filter(id => id !== product.id));
    setNotice(nextSaved ? 'Produit enregistré' : 'Produit retiré des enregistrés');
    return true;
  }

  async function submitProductReview(event) {
    event.preventDefault();
    const comment = reviewComment.trim();
    if (!supabase || !profile?.id || profile.type !== 'client' || !reviewEligibility) {
      setNotice('Un avis est possible après la livraison d’une commande de ce produit.');
      return;
    }
    if (comment.length > 1000) {
      setNotice('Votre avis ne peut pas dépasser 1 000 caractères.');
      return;
    }

    setReviewSubmitting(true);
    try {
      // Photos de l'avis : compressées, puis envoyées dans le dossier de l'auteur.
      const photoUrls = [];
      for (const dataUrl of reviewPhotos.slice(0, 3)) {
        const blob = await (await fetch(dataUrl)).blob();
        const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage.from('review-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
        if (uploadError) throw uploadError;
        photoUrls.push(supabase.storage.from('review-photos').getPublicUrl(path).data.publicUrl);
      }
      const { error } = await supabase.from('product_reviews').insert({
        product_id: selectedProduct.id,
        order_id: reviewEligibility,
        buyer_id: profile.id,
        rating: reviewRating,
        comment,
        ...(photoUrls.length ? { photo_urls: photoUrls } : {})
      });
      if (error) throw error;
      setReviewPhotos([]);
      setReviewComment('');
      setReviewRating(5);
      setReviewRefresh(value => value + 1);
      setNotice('Merci, votre avis vérifié a été publié.');
    } catch (error) {
      console.error('Impossible de publier cet avis vérifié.', error);
      setNotice(error.code === '23505' ? 'Vous avez déjà laissé un avis pour cet achat.' : 'Votre avis n’a pas pu être publié. Réessayez plus tard.');
    } finally {
      setReviewSubmitting(false);
    }
  }

  async function changeQuantity(productId, delta) {
    const currentItem = cart.find(item => item.id === productId);
    const product = products.find(item => item.id === productId);
    if (delta > 0 && supabase && product?.stock == null) {
      setNotice('La disponibilité doit être confirmée auprès de la boutique.');
      return;
    }
    if (delta > 0 && product?.stock != null && (currentItem?.qty || 0) + delta > Number(product.stock)) {
      setNotice('La quantité demandée dépasse le stock disponible.');
      return;
    }
    const nextCart = cart
      .map(item => item.id === productId ? { ...item, qty: item.qty + delta } : item)
      .filter(item => item.qty > 0);
    setCart(nextCart);
    if (supabase && profile?.id && isDatabaseId(productId)) {
      try {
        const nextItem = nextCart.find(item => item.id === productId);
        const result = nextItem
          ? await supabase.from('cart_items').upsert({ user_id: profile.id, product_id: productId, quantity: nextItem.qty })
          : await supabase.from('cart_items').delete().eq('user_id', profile.id).eq('product_id', productId);
        if (result.error) throw result.error;
      } catch (error) {
        console.error('Impossible de synchroniser le panier Supabase.', error);
        setNotice('La modification du panier n’a pas été synchronisée.');
      }
    }
  }

  async function removeFromCart(productId) {
    setCart(current => current.filter(item => item.id !== productId));
    if (supabase && profile?.id && isDatabaseId(productId)) {
      try {
        const { error } = await supabase.from('cart_items').delete().eq('user_id', profile.id).eq('product_id', productId);
        if (error) throw error;
      } catch (error) {
        console.error('Impossible de retirer le produit du panier Supabase.', error);
        setNotice('Le panier n’a pas pu être synchronisé.');
      }
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    setSearchOpen(false);
    navigate('#/recherche');
  }

  function resetAuthForm({ mode = 'login', type = 'client', recoveryMode = '' } = {}) {
    authRequestEpoch.current += 1;
    setAccountMode(mode);
    setAccountType(type);
    setAuthFormVersion(version => version + 1);
    setPasswordRecoveryMode(recoveryMode);
    setAuthCode(null);
    setAuthProviderLoading(false);
    setAccountSubmitting(false);
    setNotice('');
  }

  async function submitAccount(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!supabase || !isSupabaseConfigured) {
      setNotice('La création de compte est momentanément indisponible. Réessayez plus tard.');
      return;
    }

    const registering = accountMode === 'register';
    const email = String(form.get('email') || '').trim().toLowerCase();
    const password = String(form.get('password'));
    const fullName = String(form.get('name') || '').trim();
    const phone = normalizeDrcPhone(form.get('phone'));
    const shopName = String(form.get('shopName') || '').trim();
    const shopCategory = String(form.get('shopCategory') || '').trim();
    const homeAddress = String(form.get('homeAddress') || '').trim();

    if (registering && (!fullName || !phone || password.length < 8)) {
      setNotice(!fullName
        ? 'Saisissez votre nom complet.'
        : !phone
          ? 'Entrez un numéro valide, par exemple +243 812 345 678 ou 0812 345 678.'
          : 'Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    if (registering && accountType === 'vendeur') {
      const validCategory = MENU_CATEGORIES.some(category => category.shopCategoryId === shopCategory);
      if (!shopName || !validCategory) {
        setNotice(!shopName
          ? 'Saisissez le nom de votre boutique.'
          : 'Choisissez la catégorie principale de votre boutique.');
        return;
      }
    }

    const metadata = {
      role: accountType,
      full_name: fullName,
      phone,
      home_address: homeAddress,
      shop_name: shopName,
      shop_phone: phone,
      shop_location: String(form.get('shopLocation') || '').trim(),
      shop_address: homeAddress || 'Goma',
      shop_category: shopCategory,
      shop_description: 'Boutique locale sur SokoTN.',
      shop_services: String(form.get('shopServices') || '').trim(),
      shop_business_id: String(form.get('shopBusinessId') || '').trim()
    };

    const requestEpoch = ++authRequestEpoch.current;
    let result;
    setAccountSubmitting(true);
    try {
      result = registering
        ? await supabase.auth.signUp({ email, password, options: { data: metadata } })
        : await supabase.auth.signInWithPassword({ email, password });
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Erreur réseau pendant l’authentification Supabase.', error);
      setNotice('La connexion a échoué. Vérifiez votre accès à Internet et réessayez.');
      setAccountSubmitting(false);
      return;
    }
    if (requestEpoch !== authRequestEpoch.current) return;
    if (result.error) {
      setAccountSubmitting(false);
      console.error('Échec de l’authentification Supabase.', result.error);
      const authError = `${result.error.code || ''} ${result.error.message || ''}`.toLowerCase();
      if (!registering && /email.*(not confirmed|unconfirmed)|email_not_confirmed/.test(authError)) {
        await supabase.auth.resend({ type: 'signup', email }).catch(() => undefined);
        setAuthCode({ email, purpose: 'signup' });
        setNotice('Confirmez d’abord votre adresse e-mail avec le code que nous venons de vous envoyer.');
        return;
      }
      const databaseSignupFailure = /database error (saving|creating) new user|trigger.*(profile|shop)|coordonnées et la présentation de la boutique/.test(authError);
      const message = /already registered|already exists|user_already_exists/.test(authError)
        ? 'Cette adresse e-mail est déjà utilisée. Connectez-vous ou choisissez une autre adresse.'
        : /invalid login credentials|invalid_credentials/.test(authError)
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : /password.*(weak|short)|weak_password/.test(authError)
            ? 'Choisissez un mot de passe plus sûr, avec au moins 8 caractères.'
            : /email.*(not confirmed|unconfirmed)|email_not_confirmed/.test(authError)
              ? 'Ce compte attend encore une confirmation. Contactez le support pour le faire activer.'
              : /signup.*disabled|signups not allowed/.test(authError)
                ? 'La création de comptes est temporairement désactivée. Réessayez plus tard.'
                : /too many requests|rate limit/.test(authError) || result.error.status === 429
                  ? 'Trop de tentatives. Attendez un peu avant de réessayer.'
                  : databaseSignupFailure
                    ? 'Supabase n’a pas pu enregistrer le profil ou la boutique. Vérifiez les informations obligatoires et la configuration du déclencheur de création de compte.'
                    : 'Impossible de créer le compte ou de se connecter. Vérifiez les informations et réessayez.';
      setNotice(message);
      return;
    }

    if (registering && result.data.user && !result.data.session && result.data.user.identities?.length === 0) {
      setAccountSubmitting(false);
      setNotice('Cette adresse e-mail est déjà associée à un compte. Connectez-vous ou utilisez une autre adresse.');
      return;
    }

    if (registering && !result.data.session) {
      // Confirmation de l'adresse par un code à 6 chiffres envoyé par e-mail.
      setAccountSubmitting(false);
      setAuthCode({ email, purpose: 'signup' });
      return;
    }

    if (!registering && sessionNeedsMfa(result.data.session)) {
      // Le code de l'application d'authentification sera demandé (écran 2FA).
      setAccountSubmitting(false);
      return;
    }

    if (result.data.user) {
      try {
        const nextProfile = await fetchUserProfile(result.data.user);
        if (requestEpoch !== authRequestEpoch.current) return;
        setProfile(nextProfile);
        setAccountSubmitting(false);
      } catch (error) {
        if (requestEpoch !== authRequestEpoch.current) return;
        setAccountSubmitting(false);
        console.error('Impossible de lire le profil après connexion.', error);
        setNotice('Votre compte est reconnu, mais les informations du profil sont indisponibles. Réessayez plus tard.');
        return;
      }
    }

    if (!result.data.user) setAccountSubmitting(false);
    setNotice(accountMode === 'register' ? 'Votre compte est créé.' : 'Vous êtes connecté.');
  }

  async function sendPasswordRecovery(event) {
    event.preventDefault();
    if (!supabase) {
      setNotice('La réinitialisation du mot de passe est momentanément indisponible.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim().toLowerCase();
    const requestEpoch = ++authRequestEpoch.current;
    setAccountSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      if (requestEpoch !== authRequestEpoch.current) return;
      setAuthCode({ email, purpose: 'recovery' });
      setPasswordRecoveryMode('sent');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible d’envoyer le lien de réinitialisation.', error);
      setNotice('Le lien de réinitialisation n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.');
    } finally {
      if (requestEpoch === authRequestEpoch.current) setAccountSubmitting(false);
    }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    if (!supabase) {
      setNotice('La réinitialisation du mot de passe est momentanément indisponible.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '');
    const passwordConfirmation = String(form.get('passwordConfirmation') || '');
    if (password !== passwordConfirmation) {
      setNotice('Les deux mots de passe ne correspondent pas.');
      return;
    }

    const requestEpoch = ++authRequestEpoch.current;
    setAccountSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (requestEpoch !== authRequestEpoch.current) return;
      resetAuthForm();
      navigate('#/compte');
      setNotice('Votre mot de passe a été modifié. Vous êtes connecté.');
    } catch (error) {
      if (requestEpoch !== authRequestEpoch.current) return;
      console.error('Impossible de mettre à jour le mot de passe.', error);
      setNotice('Le lien a peut-être expiré. Demandez un nouveau lien de réinitialisation.');
    } finally {
      if (requestEpoch === authRequestEpoch.current) setAccountSubmitting(false);
    }
  }

  async function signInWithGoogle() {
    if (!supabase) {
      setNotice('La connexion Google est momentanément indisponible. Réessayez plus tard.');
      return;
    }
    if (accountMode === 'register' && accountType === 'vendeur') {
      setNotice('Créez le compte vendeur avec le formulaire e-mail. Google permet de créer un compte client.');
      return;
    }
    try {
      setAuthProviderLoading(true);
      const redirectUrl = new URL(window.location.pathname, window.location.origin);
      redirectUrl.hash = '#/compte';
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl.toString(),
          queryParams: { prompt: 'select_account' }
        }
      });
      if (error) throw error;
    } catch (error) {
      console.error('Échec de la connexion Google.', error);
      setNotice('Impossible de continuer avec Google pour le moment. Réessayez ou utilisez votre adresse e-mail.');
      setAuthProviderLoading(false);
    }
  }

  async function submitProduct(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (productSubmitting) return;
    const name = String(form.get('name')).trim();
    const price = Number(form.get('price'));
    const originalPrice = Number(form.get('originalPrice')) || null;
    const currency = schemaFeatures.productCurrency && form.get('currency') === 'USD' ? 'USD' : 'FC';
    const rate = profile?.shopExchangeRate || DEFAULT_RATE;
    const toFc = value => (value == null ? null : currency === 'USD' ? Math.round(value * rate * 100) / 100 : value);
    if (!name || !Number.isFinite(price) || price <= 0) { setNotice('Indiquez un nom et un prix supérieur à zéro.'); return; }
    if (originalPrice && originalPrice <= price) { setNotice('Le prix avant promotion doit être supérieur au prix actuel.'); return; }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous avec un compte vendeur pour publier un produit.');
      return;
    }
    const files = Array.from(formElement.querySelector('input[name="images"]').files);
    if (files.length > 2) {
      setNotice('Vous pouvez ajouter deux photos maximum par produit.');
      return;
    }
    if (files.some(file => !file.type.startsWith('image/') || file.size > 8 * 1024 * 1024)) {
      setNotice('Chaque photo doit être une image de 8 Mo maximum.');
      return;
    }
    if (!sellerProductEditing && !files.length) {
      setNotice('Ajoutez au moins une photo pour présenter votre produit.');
      return;
    }
    setProductSubmitting(true);

    let images = [];
    try {
      images = await Promise.all(files.map(prepareProductImage));
    } catch (error) {
      console.error('Impossible de préparer les photos du produit.', error);
      setNotice('Une photo n’a pas pu être traitée. Vérifiez le fichier et réessayez.');
      setProductSubmitting(false);
      return;
    }

    try {
      const { data: shop, error: shopError } = await supabase
        .from('shops')
        .select('id')
        .eq('owner_id', profile.id)
        .single();
      if (shopError) throw shopError;

      const imageUrls = await Promise.all(images.map(async image => {
        const blob = await fetch(image).then(response => response.blob());
        const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      }));
      const sameDay = form.get('delivery') === 'same';
      const minDays = Number(form.get('min')) || 1;
      const productPayload = {
          shop_id: shop.id,
          category_id: String(form.get('cat')),
          name,
          description: String(form.get('description') || ''),
          price_fc: toFc(price),
          original_price_fc: toFc(originalPrice),
          ...(schemaFeatures.productCurrency ? { price_currency: currency, price_amount: price, original_price_amount: originalPrice } : {}),
          promotion_ends_at: form.get('promotionEndsAt') ? new Date(String(form.get('promotionEndsAt'))).toISOString() : null,
          stock: Math.max(0, Number(form.get('stock')) || 0),
          image_urls: imageUrls.length ? imageUrls : (sellerProductEditing?.images || []),
          delivery_same_day: sameDay,
          min_delivery_days: sameDay ? 1 : minDays,
          max_delivery_days: sameDay ? 1 : Math.max(minDays, Number(form.get('max')) || minDays)
        };
      const productQuery = sellerProductEditing
        ? supabase.from('products').update(productPayload).eq('id', sellerProductEditing.id).eq('shop_id', shop.id)
        : supabase.from('products').insert(productPayload);
      const { data, error } = await productQuery
        .select(PRODUCT_SELECT)
        .single();
      if (error) throw error;
      const product = mapProduct(data);
      setDatabaseProducts(current => sellerProductEditing
        ? current.map(item => item.id === product.id ? product : item)
        : [product, ...current]);
      const wasEditing = Boolean(sellerProductEditing);
      setSellerProductEditing(null);
      formElement.reset();
      setSellerView('inventory');
      setNotice(wasEditing ? 'Produit mis à jour dans la boutique.' : 'Votre produit est publié dans le catalogue.');
    } catch (error) {
      console.error('Impossible de publier le produit dans Supabase.', error);
      setNotice(error.message || 'La publication du produit a échoué.');
    } finally {
      setProductSubmitting(false);
    }
  }

  async function saveSellerInventory(event, product) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = String(event.nativeEvent.submitter?.value || 'save');
    if (!supabase || !profile?.id || !profile.shopId || !isDatabaseId(product.id)) {
      setNotice('Connectez-vous avec le compte vendeur associé pour gérer ce produit.');
      return;
    }
    if (action === 'archive' && !window.confirm(`Archiver « ${product.name} » ? Il ne sera plus visible dans le catalogue.`)) return;
    if (action === 'delete' && !window.confirm(`Supprimer définitivement « ${product.name} » ?`)) return;

    const price = Number(form.get('price'));
    const stock = Number(form.get('stock'));
    if (action === 'save' && (!Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0)) {
      setNotice('Saisissez un prix positif et un stock entier égal ou supérieur à zéro.');
      return;
    }

    try {
      if (action === 'delete') {
        const { error } = await supabase.from('products').delete().eq('id', product.id).eq('shop_id', profile.shopId);
        if (error) throw error;
        setDatabaseProducts(current => current.filter(item => item.id !== product.id));
        setNotice('Produit supprimé de la boutique.');
        return;
      }
      const updates = action === 'archive'
        ? { status: 'archived' }
        : schemaFeatures.productCurrency ? { price_amount: price, stock } : { price_fc: price, stock };
      const { data, error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', product.id)
        .eq('shop_id', profile.shopId)
        .select(PRODUCT_SELECT)
        .single();
      if (error) throw error;

      if (action === 'archive') {
        setDatabaseProducts(current => current.filter(item => item.id !== product.id));
        setNotice('Produit archivé. Il n’apparaît plus dans le catalogue.');
      } else {
        const updatedProduct = mapProduct(data);
        setDatabaseProducts(current => current.map(item => item.id === product.id ? updatedProduct : item));
        setNotice('Prix et stock mis à jour.');
      }
    } catch (error) {
      console.error('Impossible de mettre à jour le stock du produit.', error);
      setNotice(error.message || 'La mise à jour du produit a échoué.');
    }
  }

  async function signOutAccount() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('Impossible de fermer la session Supabase.', error);
      setNotice('La déconnexion a échoué.');
      return;
    }
    resetAuthForm();
    setProfile(null);
    setNotice('Vous êtes déconnecté.');
  }

  async function refreshOrders() {
    if (!supabase || !profile?.id) return false;
    setOrdersRefreshing(true);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items!order_items_order_id_fkey(*, products!order_items_product_id_fkey(shop_id))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setDatabaseOrders(data);
      return true;
    } catch (error) {
      console.error('Impossible de rafraîchir le suivi des commandes.', error);
      setNotice('Le suivi des commandes n’a pas pu être actualisé.');
      return false;
    } finally {
      setOrdersRefreshing(false);
    }
  }

  async function updateSellerOrderStatus(orderId, status) {
    if (!supabase || profile?.type !== 'vendeur') return;
    setOrderUpdatingId(orderId);
    try {
      const { error } = await supabase.rpc('update_seller_order_status', {
        p_order_id: orderId,
        p_status: status
      });
      if (error) throw error;
      if (await refreshOrders()) setNotice('Statut de la commande mis à jour.');
    } catch (error) {
      console.error('Impossible de mettre à jour le statut de la commande.', error);
      setNotice(error.message || 'Le statut de cette commande n’a pas pu être modifié.');
    } finally {
      setOrderUpdatingId('');
    }
  }

  // Assistant d'achat : renvoie une réponse et des produits suggérés.
  async function askAssistant(prompt) {
    const question = String(prompt || '').trim();
    if (!question) return null;
    if (supabase) {
      try {
        const { data, error } = await supabase.functions.invoke('soko-assistant', { body: { mode: 'buyer', prompt: question } });
        if (error) throw error;
        return {
          reply: data.reply || 'Je n’ai pas trouvé de réponse dans les informations disponibles.',
          products: products.filter(product => data.productIds?.includes(product.id))
        };
      } catch (error) {
        console.error('L’assistant IA n’est pas disponible.', error);
      }
    }
    const text = question.toLocaleLowerCase('fr');
    const normalizedText = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const budget = Number(text.match(/\d[\d\s]*/)?.[0]?.replace(/\s/g, ''));
    const foundCategory = CATEGORIES.find(category => category.keywords.some(word => normalizedText.includes(word.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))));
    const sameDayWanted = /aujourd|rapide|express|vite/.test(normalizedText);
    const matches = products
      .filter(product => (!foundCategory || product.cat === foundCategory.id) && (!budget || product.price <= budget) && (!sameDayWanted || product.delivery?.sameDay))
      .sort((a, b) => a.price - b.price).slice(0, 4);
    return {
      reply: matches.length
        ? `Voici ${matches.length} suggestion${matches.length > 1 ? 's' : ''}${budget ? ` sous ${money(budget)}` : ''}${sameDayWanted ? ', livrable(s) aujourd’hui' : ''}.`
        : 'Je n’ai pas trouvé de produit correspondant. Essayez une autre catégorie ou un autre budget.',
      products: matches
    };
  }

  async function submitAssistant(event) {
    event?.preventDefault?.();
    if (!assistantQuery.trim()) return;
    setAssistantReply('Je consulte le catalogue…');
    const result = await askAssistant(assistantQuery);
    if (!result) return;
    setAssistantResults(result.products);
    setAssistantReply(result.reply);
    setAssistantQuery('');
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) { setNotice('La géolocalisation n’est pas disponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition(position => {
      const nearest = QUARTIERS.reduce((best, area) => Math.hypot(area.lat - position.coords.latitude, area.lng - position.coords.longitude) < Math.hypot(best.lat - position.coords.latitude, best.lng - position.coords.longitude) ? area : best, QUARTIERS[0]);
      setCheckout(current => ({ ...current, quartier: nearest.name, landmark: `Position GPS ${position.coords.latitude.toFixed(4)}, ${position.coords.longitude.toFixed(4)}` }));
      setNotice(`Position repérée près de ${nearest.name}. Précisez votre adresse.`);
    }, () => setNotice('Position indisponible. Saisissez votre quartier et votre adresse.'), { enableHighAccuracy: true, timeout: 10000 });
  }

  const cartProducts = cart.map(item => ({
    ...item,
    product: products.find(product => product.id === item.id)
  })).filter(item => item.product);

  function deliveryLabel(product, long = false) {
    if (product.delivery?.sameDay) return long ? `Livraison le jour même (commande avant ${CONFIG.sameDayCutoff})` : 'Livré aujourd’hui';
    const min = Number(product.delivery?.min) || 1;
    const max = Math.max(min, Number(product.delivery?.max) || min);
    const range = min === max ? `${min} jour${min > 1 ? 's' : ''}` : `${min} à ${max} jours`;
    return long ? `Livraison estimée sous ${range}` : `Livré sous ${range.replace(' jours', ' j').replace(' jour', ' j')}`;
  }

  const productPrice = (product, field = 'price') => formatProductPrice(product, displayCurrency, field);
  const productEquivalent = product => formatProductEquivalent(product, displayCurrency);

                        async function hideSelectedConversations() {
    if (!selectedConversations.length) {
      setNotice('Sélectionnez au moins une discussion.');
      return;
    }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous pour retirer des discussions de votre liste.');
      return;
    }
    try {
      const rows = selectedConversations.map(conversation_id => ({ conversation_id, user_id: profile.id, hidden_at: new Date().toISOString() }));
      const { error } = await supabase.from('conversation_user_states').upsert(rows, { onConflict: 'conversation_id,user_id' });
      if (error) throw error;
      setHiddenConversationIds(current => [...new Set([...current, ...selectedConversations])]);
      if (databaseConversations.some(item => selectedConversations.includes(item.id) && (item.shop_id === route.id || item.id === route.id))) navigate('#/messages');
      setSelectedConversations([]);
      setSelectionMode(false);
      setBulkMenuOpen(false);
      setBulkSubmenu('');
      setSelectionDeleteConfirm(false);
      setNotice('Discussions supprimées de votre liste.');
    } catch (error) {
      console.error('Impossible de retirer la sélection des discussions.', error);
      setNotice(error.message || 'Impossible de supprimer ces discussions de votre liste.');
    }
  }

  function showStoryContext(story) {
    if (!story?.image) return;
    setStoryQueue([story]);
    setActiveStoryIndex(0);
    setStoryViewer(story);
  }

      function itemBelongsToShop(item, shopId) {
    if (!shopId) return false;
    return item.products?.shop_id === shopId
      || databaseProducts.some(product => product.id === item.product_id && product.shopId === shopId);
  }

            function MainContent() {
    if (mfaChallenge) return <MfaChallengeScreen onSignOut={() => { void signOutAccount(); }} />;
    if (route.page === 'accueil' || !route.page) return <HomePage />;
    if (route.page === 'panier') return <CartPage />;
    if (route.page === 'compte') return <AccountPage />;
    if (route.page === 'boutiques') return <LocalShopsPage />;
    if (route.page === 'enregistres') return <SavedPage />;
    if (route.page === 'notifications') return <NotificationsPage />;
    if (route.page === 'messages') return <MessagesPage />;
    if (route.page === 'boutique') return <StorefrontPage />;
    if (route.page === 'admin') return <AdminPage />;
    if (route.page === 'legal') return <LegalPage />;
    if (['categorie', 'catalogue', 'recherche'].includes(route.page)) return <ListingPage />;
    return <HomePage />;
  }

  const isAuthenticationPage = route.page === 'compte' && !profile && !sessionLoading;
  const isNavItemActive = item => item.id === 'catalogue'
    ? ['catalogue', 'categorie', 'recherche', 'boutique', 'boutiques'].includes(route.page)
    : item.id === 'accueil'
      ? route.page === 'accueil'
      : route.page === item.id;
  // La photo de profil d'abord ; pour un vendeur sans photo, le logo de la boutique.
  const avatarImage = profile?.profilePhoto || (profile?.type === 'vendeur' ? profile?.shopLogo : '');
  const profileInitials = profile?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('fr') || '';
  useEffect(() => { setProfileAvatarFailed(false); }, [avatarImage]);
  const desktopLinks = [
    { href: '#/', label: 'Accueil', active: route.page === 'accueil' },
    { href: '#/catalogue', label: 'Catalogue', active: ['catalogue', 'categorie', 'recherche'].includes(route.page) },
    { href: '#/boutiques', label: 'Boutiques', active: ['boutiques', 'boutique'].includes(route.page) },
    { href: '#/enregistres', label: 'Favoris', active: route.page === 'enregistres' },
    { href: '#/messages', label: 'Messages', active: route.page === 'messages', count: unreadMessageCount }
  ];
  const showSearch = !['compte', 'messages', 'admin'].includes(route.page);
  const brandName = appSettings.branding.appName?.trim() || 'SokoTN';
  const brandLogo = appSettings.branding.logoUrl || logo;
  const announcement = appSettings.announcement;
  const support = appSettings.support;
  const isAdminPage = route.page === 'admin';
  // La console d'administration a sa propre interface, sans l'en-tête de la boutique.
  const adminChrome = isAdminPage && Boolean(adminAccess);

  const appContext = {
    accountMode,
    adminAccess,
    markNotificationsRead,
    adminLoading,
    appSettings,
    refreshAdminAccess,
    setAdminAccess,
    setAppSettings,
    accountReturns,
    accountSubmitting,
    accountType,
    accountView,
    activeCategory,
    activeConversation,
    activeCoupons,
    activeSearchBox,
    addToCart,
    appliedCoupon,
    assistantOpen,
    assistantQuery,
    assistantReply,
    assistantResults,
    authFormVersion,
    authProviderLoading,
    bulkMenuOpen,
    bulkSubmenu,
    cartCount,
    cartProducts,
    cashOnDelivery,
    catalogFiltersOpen,
    catalogStatus,
    certification,
    changeQuantity,
    chatActivity,
    checkout,
    conversationContacts,
    askAssistant,
    saveStorefront,
    saveShopCover,
    setStorefrontEditing,
    storefrontEditing,
    listCustomers,
    setDiscoverable,
    startCustomerConversation,
    deleteMessageForEveryone,
    deleteMessageForMe,
    editMessage,
    messageStates,
    toggleMessagePin,
    toggleMessageStar,
    conversationLabelMembers,
    conversationRecipientId,
    couponCode,
    customMessageFiltersByUser,
    databaseAddresses,
    databaseConversations,
    databaseNotifications,
    databaseOrders,
    databaseProducts,
    databaseShops,
    deliveryFilter,
    deliveryLabel,
    displayCurrency,
    expandedCategory,
    featuredProducts,
    fetchAttachmentUrl,
    filterComposerOpen,
    filterDiscussionDraft,
    filterEditingId,
    filterManagerOpen,
    filterNameDraft,
    followedShops,
    hiddenConversationIds,
    hideSelectedConversations,
    inStockOnly,
    itemBelongsToShop,
    listedProducts,
    longPressTimer,
    longPressTriggered,
    maximumPrice,
    menuOpen,
    messageBulkAnchorRef,
    messageDraft,
    messageFilter,
    messageLabels,
    messageSearch,
    messageSending,
    messagesLoading,
    minimumPrice,
    navigate,
    onlineIds,
    openCategory,
    openConversation,
    openProduct,
    openStore,
    openStoriesFor,
    orderSubmitting,
    orderUpdatingId,
    ordersRefreshing,
    passwordRecoveryMode,
    authCode,
    setAuthCode,
    mfaChallenge,
    authLevel,
    persistProfile,
    productEquivalent,
    productImages,
    productPrice,
    productReviews,
    productSubmitting,
    products,
    profile,
    profileAvatarFailed,
    profilePhotoPreview,
    profileReturnView,
    profileSyncError,
    profileSyncStatus,
    pushPermissionBusy,
    pushState,
    query,
    readStoryPhoto,
    refreshOrders,
    removeFromCart,
    resetAuthForm,
    reviewComment,
    reviewPhotos,
    setReviewPhotos,
    addReviewPhoto,
    productRatings,
    reviewEligibility,
    reviewRating,
    reviewStatus,
    reviewSubmitting,
    route,
    saveSellerInventory,
    saved,
    savedMobileWallets,
    schemaFeatures,
    searchOpen,
    searchSuggestions,
    seenStoryIds,
    selectedConversations,
    selectedImageIndex,
    selectedProduct,
    selectedShop,
    selectionDeleteConfirm,
    selectionMode,
    sellerChat,
    sellerPayoutRequests,
    sellerProductEditing,
    sellerQuestion,
    sellerReply,
    sellerView,
    sendActivity,
    sendConversationAttachment,
    sendConversationMessage,
    sendPasswordRecovery,
    sessionLoading,
    setAccountReturns,
    setAccountView,
    setActiveSearchBox,
    setAppliedCoupon,
    setAssistantOpen,
    setAssistantQuery,
    setBulkMenuOpen,
    setBulkSubmenu,
    setCart,
    setCashOnDelivery,
    setCatalogFiltersOpen,
    setCatalogRetry,
    setCertification,
    setCheckout,
    setCouponCode,
    setCustomMessageFiltersByUser,
    setDatabaseAddresses,
    setDatabaseConversations,
    setDatabaseNotifications,
    setDatabaseOrders,
    setDeliveryFilter,
    setDisplayCurrency,
    setExpandedCategory,
    setFilterComposerOpen,
    setFilterDiscussionDraft,
    setFilterEditingId,
    setFilterManagerOpen,
    setFilterNameDraft,
    setInStockOnly,
    setMaximumPrice,
    setMenuOpen,
    setMessageDraft,
    setMessageFilter,
    setMessageSearch,
    setMinimumPrice,
    setNotice,
    setPasswordRecoveryMode,
    setOrderSubmitting,
    setProfile,
    setProfileAvatarFailed,
    setProfilePhotoPreview,
    setProfileReturnView,
    setProfileSyncStatus,
    setPushPermissionBusy,
    setPushState,
    setQuery,
    setReviewComment,
    setReviewRating,
    setSavedMobileWallets,
    setSearchOpen,
    setSelectedConversations,
    setSelectedImageIndex,
    setSelectedProduct,
    setSelectedShop,
    setSelectionDeleteConfirm,
    setSelectionMode,
    setSellerChat,
    setSellerPayoutRequests,
    setSellerProductEditing,
    setSellerQuestion,
    setSellerReply,
    setSellerView,
    setSettingsSaving,
    setSlideIndex,
    setSort,
    setStoryComposerOpen,
    setSubcategory,
    settingsSaving,
    showStoryContext,
    signInWithGoogle,
    signOutAccount,
    slideIndex,
    sort,
    stories,
    storiesLoading,
    storyGroups,
    subcategory,
    subcategoryCount,
    submitAccount,
    submitAssistant,
    submitProduct,
    submitProductReview,
    submitSearch,
    threadScrollRef,
    toggleSaved,
    toggleShopFollow,
    unreadNotificationCount,
    updateRecoveredPassword,
    updateSellerOrderStatus,
    useDeviceLocation
  };

  // Compte bloqué par l'administration.
  if (profile?.blockedAt && !adminAccess) {
    return <AppContext.Provider value={appContext}><main className="maintenance-screen blocked-screen" role="alert">
      <img src={brandLogo} alt={brandName} />
      <h1>Compte suspendu</h1>
      <p>Votre compte a été suspendu par l’équipe {brandName}.{profile.blockedReason ? ` Motif : ${profile.blockedReason}.` : ''} Pour toute question, contactez-nous{support.email ? ` à ${support.email}` : ''}{support.whatsapp ? ` ou sur WhatsApp au ${support.whatsapp}` : ''}.</p>
      <button className="button button-outline" type="button" onClick={signOutAccount}>Se déconnecter</button>
    </main></AppContext.Provider>;
  }

  // Mode maintenance : seule l'équipe d'administration (et la page de connexion) reste accessible.
  if (appSettings.maintenance.enabled && !adminAccess && !adminLoading && route.page !== 'compte') {
    return <AppContext.Provider value={appContext}><main className="maintenance-screen" role="status">
      <img src={brandLogo} alt={brandName} />
      <h1>Maintenance en cours</h1>
      <p>{appSettings.maintenance.message || `${brandName} revient très vite.`}</p>
      {!profile && <a className="text-link" href="#/compte">Accès équipe</a>}
    </main></AppContext.Provider>;
  }

  return <AppContext.Provider value={appContext}><>
    <a className="skip-link" href="#main-content">Aller au contenu</a>
    {!isAuthenticationPage && !adminChrome && announcement.enabled && announcement.text && (announcement.link
      ? <a className="app-announcement" href={announcement.link} {...(/^https?:/.test(announcement.link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{announcement.text}</a>
      : <div className="app-announcement" role="note">{announcement.text}</div>)}
    {!isAuthenticationPage && !adminChrome && <header className="app-header">
      <div className={`header-main page-container${showSearch ? '' : ' no-search'}`}>
        <div className="header-brand">
          <button className="icon-button header-menu" type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /></button>
          <a className="brand" href="#/" aria-label={`${brandName}, accueil`}><img src={brandLogo} alt={brandName} /></a>
        </div>
        {showSearch && <div className="header-search">{<SearchBox />}</div>}
        <div className="header-actions">
          <label className="currency-switch" title="Devise d’affichage des prix (conversion au taux de chaque vendeur)"><span className="visually-hidden">Devise affichée</span><select value={displayCurrency} onChange={event => setDisplayCurrency(event.target.value)}>{CURRENCY_MODES.map(mode => <option value={mode.id} key={mode.id}>{mode.short}</option>)}</select></label>
          <button className="header-icon" type="button" aria-label={unreadNotificationCount ? `Notifications, ${unreadNotificationCount} non lue${unreadNotificationCount > 1 ? 's' : ''}` : 'Notifications'} onClick={() => navigate('#/notifications')}><FontAwesomeIcon icon={faBell} />{unreadNotificationCount > 0 && <b className="header-badge">{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</b>}</button>
          <a className="header-icon header-cart" href="#/panier" aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}><FontAwesomeIcon icon={faShoppingCart} />{cartCount > 0 && <b className="header-badge">{cartCount > 99 ? '99+' : cartCount}</b>}</a>
          <button className="header-account" type="button" aria-label={profile ? `Mon compte, ${profile.name}` : 'Se connecter'} onClick={() => navigate('#/compte')}>
            <span className="avatar avatar-sm has-mark">{avatarImage && !profileAvatarFailed ? <img src={avatarImage} alt="" onError={() => setProfileAvatarFailed(true)} /> : profile ? profileInitials || <FontAwesomeIcon icon={faUser} /> : <FontAwesomeIcon icon={faUser} />}{profile?.type === 'vendeur' && <SellerAvatarMark />}</span>
            <span className="header-account-label">{sessionLoading ? '…' : profile ? (profile.type === 'vendeur' ? 'Ma boutique' : profile.name?.split(/\s+/)[0] || 'Mon compte') : 'Connexion'}</span>
          </button>
        </div>
      </div>
      <nav className="header-nav" aria-label="Navigation principale">
        <div className="page-container header-nav-inner">
          <button className="header-nav-categories" type="button" onClick={() => setMenuOpen(true)}><FontAwesomeIcon icon={faBars} /> Toutes les catégories</button>
          {desktopLinks.map(link => <a key={link.href} className={link.active ? 'is-active' : ''} href={link.href}>{link.label}{link.count > 0 && <b className="count-pill">{link.count}</b>}</a>)}
          {adminAccess && <a className={`header-nav-admin${isAdminPage ? ' is-active' : ''}`} href="#/admin"><FontAwesomeIcon icon={faShieldHalved} /> Administration</a>}
          {profile?.type === 'vendeur'
            ? <button className="header-nav-cta" type="button" onClick={() => { setSellerView('overview'); setAccountView('seller'); navigate('#/compte'); }}><FontAwesomeIcon icon={faStore} /> Espace vendeur</button>
            : !profile && <button className="header-nav-cta" type="button" onClick={() => { resetAuthForm({ mode: 'register', type: 'vendeur' }); navigate('#/compte'); }}><FontAwesomeIcon icon={faStore} /> Vendre sur SokoTN</button>}
        </div>
      </nav>
    </header>}

    {!isAuthenticationPage && <CategoryDrawer />}
    <main id="main-content" className={isAuthenticationPage ? 'auth-main' : adminChrome ? 'admin-app-main' : 'app-main'}><Suspense fallback={<PageLoader />}>{MainContent()}</Suspense></main>
    {!isAuthenticationPage && !isAdminPage && <footer className="site-footer">
      <div className="page-container footer-grid">
        <div className="footer-brand"><img src={brandLogo} alt={brandName} /><p>{appSettings.branding.tagline ? `${appSettings.branding.tagline}. ` : ''}Achetez local, faites-vous livrer, payez à la réception.</p></div>
        <nav aria-label="Acheter"><strong>Acheter</strong><a href="#/catalogue">Catalogue</a><a href="#/boutiques">Boutiques</a><a href="#/enregistres">Favoris</a><a href="#/panier">Panier</a></nav>
        <nav aria-label="Vendre"><strong>Vendre</strong><a href="#/compte" onClick={() => { if (!profile) resetAuthForm({ mode: 'register', type: 'vendeur' }); }}>Ouvrir une boutique</a><a href="#/compte">Espace vendeur</a><a href="#/messages">Messagerie</a></nav>
        <nav aria-label="Informations légales"><strong>Informations</strong><a href="#/legal/conditions">Conditions d’utilisation</a><a href="#/legal/confidentialite">Confidentialité</a><a href="#/legal/litiges">Retours et litiges</a></nav>
        <address><strong>Nous trouver</strong><span>Mabanga Nord, Osso 2, n° 226</span><span>Rue Maman Gouverneur</span><span>Goma, RDC</span>{support.email && <a href={`mailto:${support.email}`}>{support.email}</a>}{support.phone && <a href={`tel:${support.phone.replace(/\s+/g, '')}`}>{support.phone}</a>}{support.whatsapp && <a href={`https://wa.me/${support.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp : {support.whatsapp}</a>}</address>
      </div>
      <div className="page-container footer-bottom"><span>© {new Date().getFullYear()} {brandName}. Tous droits réservés.</span><span>Projet pour TSK Company · Conception et réalisation : Aurcops</span></div>
    </footer>}
    {!isAuthenticationPage && !adminChrome && <nav className="mobile-nav" aria-label="Navigation mobile">{navItems.map(item => <a key={item.id} className={isNavItemActive(item) ? 'is-active' : ''} href={item.href}><span className={`mobile-nav-icon${item.id === 'compte' && avatarImage && !profileAvatarFailed ? ' has-avatar' : ''}`}>{item.id === 'compte' && avatarImage && !profileAvatarFailed ? <img className="mobile-nav-avatar" src={avatarImage} alt="" /> : <FontAwesomeIcon icon={item.icon} />}{item.id === 'panier' && cartCount > 0 && <b className="header-badge">{cartCount}</b>}{item.id === 'messages' && unreadMessageCount > 0 && <b className="header-badge">{unreadMessageCount}</b>}</span><small>{item.label}</small></a>)}</nav>}
    {<SelectedProductDialog />}
    {!isAuthenticationPage && !['compte', 'messages', 'boutique', 'panier', 'admin', 'legal'].includes(route.page) && <BuyerAssistant />}
    {storyComposerOpen && profile?.type === 'vendeur' && <Suspense fallback={null}><StoryComposer
      products={databaseProducts.filter(item => item.shopId === profile.shopId)}
      busy={storyPublishing}
      onClose={() => setStoryComposerOpen(false)}
      onPublish={async draft => {
        setStoryPublishing(true);
        try {
          const published = await publishStory(draft, { supabase, profile, databaseProducts, setNotice, setStories });
          if (published) setStoryComposerOpen(false);
          return published;
        } finally {
          setStoryPublishing(false);
        }
      }}
    /></Suspense>}
    {storyViewer && <Suspense fallback={null}><StoryViewer
      key={storyViewer.id}
      story={storyViewer}
      queue={storyQueue}
      activeIndex={activeStoryIndex}
      paused={storyPaused}
      onMediaEnded={() => moveStory(1)}
      profile={profile}
      supabase={supabase}
      products={products}
      displayCurrency={displayCurrency === 'auto' ? '' : displayCurrency}
      exchangeRate={databaseShops.find(shop => shop.id === storyViewer.shopId)?.exchangeRate || DEFAULT_RATE}
      imageSource={imageSource}
      onClose={() => { setStoryViewer(null); setStoryPaused(false); }}
      onMove={moveStory}
      onPauseChange={setStoryPaused}
      onOpenProduct={item => { setStoryViewer(null); openProduct(item); }}
      onOpenStore={shopId => { setStoryViewer(null); openStore(shopId); }}
      onToggleProductSaved={toggleSaved}
      onReply={text => {
        const story = storyViewer;
        setStoryViewer(null);
        setStoryPaused(false);
        openConversation(story.shopId, story);
        setMessageDraft(text);
      }}
      onDelete={deleteStory}
      onNotice={setNotice}
      onTouchStart={event => { storyTouchStartX.current = event.changedTouches[0].clientX; }}
      onTouchEnd={event => {
        const startX = storyTouchStartX.current;
        storyTouchStartX.current = null;
        if (startX !== null && Math.abs(event.changedTouches[0].clientX - startX) > 55) moveStory(event.changedTouches[0].clientX < startX ? 1 : -1);
      }}
    /></Suspense>}
    {splashPhase !== 'hidden' && <div className={`startup-splash${splashPhase === 'closing' ? ' is-closing' : ''}`} role="status" aria-label="Ouverture de SokoTN"><img className="splash-logo" src={splashLogo} alt="SokoTN" /><span className="splash-progress" /></div>}
    {notice && <div className="toast" role="status" aria-live="polite">{notice}</div>}
  </></AppContext.Provider>;
}

class AppErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Erreur inattendue pendant l’affichage de SokoTN.', error, info);
  }

  render() {
    if (this.state.hasError) {
      return <main role="alert" style={{ display: 'grid', minHeight: '100dvh', placeContent: 'center', gap: 14, padding: 24, color: '#202124', background: '#f7f8fa', textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Cette page n’a pas pu s’afficher</h1>
        <p style={{ maxWidth: 420, margin: 0, color: '#737780', lineHeight: 1.6 }}>Un problème inattendu est survenu. Rechargez la page pour réessayer.</p>
        <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 46, padding: '0 18px', border: 0, borderRadius: 10, color: '#fff', background: '#c70f19', font: '600 14px inherit', cursor: 'pointer' }}>Recharger la page</button>
      </main>;
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');

if (!rootElement) throw new Error('Élément racine React introuvable.');

const root = createRoot(rootElement);

root.render(<AppErrorBoundary><App /></AppErrorBoundary>);

// Écran d'ouverture : visible au moins 1,6 s pour que l'animation se termine, puis fondu.
const splash = document.getElementById('splash');
if (splash) {
  const remaining = Math.max(0, 1600 - performance.now());
  window.setTimeout(() => {
    splash.classList.add('is-leaving');
    window.setTimeout(() => splash.remove(), 650);
  }, remaining);
}

if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
