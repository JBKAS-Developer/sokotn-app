// Généré à partir de main.jsx : MessagesPage.
import { supabase } from '../lib/supabase.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserPlus, faArrowLeft, faArrowRight, faChevronRight, faCommentDots, faEllipsisVertical, faMagnifyingGlass, faPen, faPlus, faTag, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import ChatThread, { Ticks, TypingDots } from '../features/messages/ChatThread.jsx';
import ContactPanel from '../features/messages/ContactPanel.jsx';
import { useEffect, useState } from 'react';
import CustomerDirectory from '../features/messages/CustomerDirectory.jsx';
import { listTimeLabel, messageStatus, previewText } from '../features/messages/chatUtils.js';
import { imageSource } from '../app/shared.jsx';
import { useApp } from '../app/AppContext.js';
import { SellerAvatarMark } from '../components/SellerMark.jsx';

export function MessagesPage() {
  const { openProduct, products, listCustomers, startCustomerConversation, deleteMessageForEveryone, deleteMessageForMe, editMessage, messageStates, toggleMessagePin, toggleMessageStar, activeConversation, bulkMenuOpen, bulkSubmenu, chatActivity, conversationContacts, conversationLabelMembers, conversationRecipientId, customMessageFiltersByUser, databaseConversations, databaseOrders, databaseShops, fetchAttachmentUrl, filterComposerOpen, filterDiscussionDraft, filterEditingId, filterManagerOpen, filterNameDraft, hiddenConversationIds, hideSelectedConversations, longPressTimer, longPressTriggered, messageBulkAnchorRef, messageDraft, messageFilter, messageLabels, messageSearch, messageSending, messagesLoading, navigate, onlineIds, openConversation, openStore, profile, route, schemaFeatures, selectedConversations, selectionDeleteConfirm, selectionMode, sendActivity, sendConversationAttachment, sendConversationMessage, setBulkMenuOpen, setBulkSubmenu, setCustomMessageFiltersByUser, setDatabaseConversations, setFilterComposerOpen, setFilterDiscussionDraft, setFilterEditingId, setFilterManagerOpen, setFilterNameDraft, setMessageDraft, setMessageFilter, setMessageSearch, setNotice, setSelectedConversations, setSelectionDeleteConfirm, setSelectionMode, showStoryContext, threadScrollRef } = useApp();
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  useEffect(() => { setContactOpen(false); }, [route.id]);
  // Rafraîchit les heures de la liste (« Aujourd'hui » devient l'heure après 2 minutes).
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const filterOwnerId = profile?.id || 'guest';
  const customMessageFilters = Array.isArray(customMessageFiltersByUser[filterOwnerId])
    ? customMessageFiltersByUser[filterOwnerId]
    : [];
  const conversations = databaseConversations
    .filter(conversation => !hiddenConversationIds.includes(conversation.id))
    .map(conversation => {
      const sellerView = profile?.type === 'vendeur';
      const key = sellerView ? conversation.id : conversation.shop_id;
      const shop = conversation.shops || {};
      const last = (conversation.messages || []).filter(message => !messageStates[message.id]?.hidden).at(-1);
      const contact = conversationContacts[conversation.id];
      const customerName = contact?.name
        || databaseOrders.find(order => order.buyer_id === conversation.customer_id)?.recipient_name
        || 'Client SokoTN';
      return {
        key,
        conversationId: conversation.id,
        shopId: conversation.shop_id,
        recipientId: conversationRecipientId(conversation),
        activity: chatActivity[conversation.id] || '',
        avatarUrl: sellerView ? contact?.avatarUrl || '' : shop.logo_url || contact?.avatarUrl || '',
        // Signe « boutique » : un client ne parle qu'à des boutiques ; un vendeur peut parler à un autre vendeur.
        isShop: !sellerView || contact?.role === 'vendeur',
        name: sellerView ? customerName : shop.name || 'Boutique',
        location: shop.location || 'Goma',
        last,
        unread: conversation.unreadCount || 0,
        labelIds: conversationLabelMembers[conversation.id] || [],
        conversation
      };
    })
    .sort((a, b) => new Date(b.conversation.lastActivityAt || b.conversation.created_at) - new Date(a.conversation.lastActivityAt || a.conversation.created_at));
  if (profile?.type !== 'vendeur' && route.id && databaseShops.some(shop => shop.id === route.id) && !conversations.some(row => row.shopId === route.id)) {
    const shop = databaseShops.find(item => item.id === route.id);
    conversations.unshift({ key: shop.id, shopId: shop.id, recipientId: shop.ownerId || '', activity: '', avatarUrl: shop.logoUrl || '', isShop: true, conversationId: null, name: shop.name, location: shop.location || 'Goma', unread: 0, labelIds: [], last: null, conversation: { messages: [] } });
  }
  const filterDiscussionOptions = [
    ...(profile?.type === 'vendeur' ? [] : databaseShops.map(shop => ({
      id: `shop:${shop.id}`,
      title: `Toutes les discussions · ${shop.name}`,
      subtitle: shop.location || 'Goma'
    }))),
    ...conversations.filter(row => row.conversationId).map(row => ({
      id: `conversation:${row.conversationId}`,
      title: row.name,
      subtitle: row.last?.text || `${row.location} · Discussion`
    }))
  ];
  const visibleRows = conversations.filter(row => {
    const searchableText = [
      row.name,
      row.location,
      row.last?.text,
      ...(row.conversation?.messages || []).map(message => message.text)
    ].join(' ').toLocaleLowerCase('fr');
    return searchableText.includes(messageSearch.toLocaleLowerCase('fr'));
  });
  const activeRow = conversations.find(row => row.key === (route.id || activeConversation));
  const thread = activeRow?.conversation?.messages || [];
  const isCurrentUserMessage = message => (message.senderId ? message.senderId === profile?.id : message.role === (profile?.type === 'vendeur' ? 'seller' : 'client'));
  const threadStatus = row => row.activity === 'recording' ? 'Enregistrement…' : row.activity === 'typing' ? 'Écrit…' : onlineIds.has(row.recipientId) ? 'En ligne' : '';
  const filteredRows = visibleRows.filter(row => {
    if (messageFilter === 'unread') return row.unread > 0;
    if (messageFilter.startsWith('custom:')) {
      const selectedFilter = customMessageFilters.find(item => item.id === messageFilter.slice(7));
      return selectedFilter?.members?.some(member => member === `shop:${row.shopId}` || member === `conversation:${row.conversationId}`) || false;
    }
    return true;
  });
  const selectableConversationIds = [...new Set(filteredRows.map(row => row.conversationId).filter(Boolean))];
  const allVisibleConversationsSelected = selectableConversationIds.length > 0
    && selectableConversationIds.every(id => selectedConversations.includes(id));
  const saveCustomMessageFilter = event => {
    event.preventDefault();
    const name = filterNameDraft.trim();
    if (!name) {
      setNotice('Saisissez un nom pour le filtre.');
      return;
    }
    if (customMessageFilters.some(item => item.id !== filterEditingId && item.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'))) {
      setNotice('Un filtre porte déjà ce nom.');
      return;
    }
    const filterId = filterEditingId || crypto.randomUUID();
    const savedFilter = { id: filterId, name, members: [...new Set(filterDiscussionDraft)] };
    setCustomMessageFiltersByUser(current => ({
      ...current,
      [filterOwnerId]: filterEditingId
        ? (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).map(item => item.id === filterId ? savedFilter : item)
        : [...(Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []), savedFilter]
    }));
    if (!filterEditingId) setMessageFilter(`custom:${filterId}`);
    setFilterComposerOpen(false);
    setFilterEditingId('');
    setFilterNameDraft('');
    setFilterDiscussionDraft([]);
    setNotice(`Filtre « ${name} » ${filterEditingId ? 'mis à jour' : 'enregistré'}.`);
  };
  const openCustomFilterEditor = (filter = null, members = []) => {
    setFilterEditingId(filter?.id || '');
    setFilterNameDraft(filter?.name || '');
    setFilterDiscussionDraft(filter?.members || members);
    setFilterComposerOpen(true);
    setBulkMenuOpen(false);
    setBulkSubmenu('');
  };
  const deleteCustomMessageFilter = filterId => {
    setCustomMessageFiltersByUser(current => ({
      ...current,
      [filterOwnerId]: (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).filter(item => item.id !== filterId)
    }));
    if (messageFilter === `custom:${filterId}`) setMessageFilter('all');
    if (filterEditingId === filterId) {
      setFilterComposerOpen(false);
      setFilterEditingId('');
    }
  };
  const toggleFilterDiscussion = id => setFilterDiscussionDraft(current => current.includes(id)
    ? current.filter(item => item !== id)
    : [...current, id]);
  const addSelectionToCustomFilter = filterId => {
    const discussionMembers = selectedConversations.map(id => `conversation:${id}`);
    setCustomMessageFiltersByUser(current => ({
      ...current,
      [filterOwnerId]: (Array.isArray(current[filterOwnerId]) ? current[filterOwnerId] : []).map(filter => filter.id === filterId
        ? { ...filter, members: [...new Set([...(filter.members || []), ...discussionMembers])] }
        : filter)
    }));
    setNotice('Discussions ajoutées au filtre.');
    setSelectedConversations([]);
    setSelectionMode(false);
    setBulkMenuOpen(false);
    setBulkSubmenu('');
  };
  const clearSelection = () => {
    setSelectedConversations([]);
    setSelectionMode(false);
    setBulkMenuOpen(false);
    setBulkSubmenu('');
  };
  const closeFilterComposer = () => {
    setFilterComposerOpen(false);
    setFilterEditingId('');
    setFilterNameDraft('');
    setFilterDiscussionDraft([]);
  };
  const toggleSelected = id => {
    setSelectionMode(true);
    setSelectedConversations(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  };
  const cancelLongPress = () => {
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };
  const startLongPress = (event, row) => {
    if (!row.conversationId || event.button !== 0) return;
    cancelLongPress();
    longPressTriggered.current = false;
    longPressTimer.current = window.setTimeout(() => {
      longPressTriggered.current = true;
      setSelectionMode(true);
      setSelectedConversations(current => current.includes(row.conversationId) ? current : [...current, row.conversationId]);
    }, 480);
  };
  const selectFromContextMenu = (event, row) => {
    if (!row.conversationId) return;
    event.preventDefault();
    cancelLongPress();
    longPressTriggered.current = true;
    setSelectionMode(true);
    setSelectedConversations(current => current.includes(row.conversationId) ? current : [...current, row.conversationId]);
  };
  const handleConversationClick = (event, row) => {
    if (longPressTriggered.current) {
      event.preventDefault();
      longPressTriggered.current = false;
      return;
    }
    if (selectionMode && row.conversationId) {
      toggleSelected(row.conversationId);
      return;
    }
    openConversation(row.key);
  };
  const toggleSelectAll = () => {
    if (allVisibleConversationsSelected) {
      setSelectedConversations([]);
      return;
    }
    setSelectedConversations(selectableConversationIds);
  };
  const markConversationsAsRead = async (conversationIds, exitSelection = false) => {
    const ids = [...new Set(conversationIds)];
    if (!ids.length) {
      setNotice('Aucune discussion non lue.');
      return;
    }
    if (!supabase || !profile?.id) {
      setNotice('Connectez-vous pour marquer les discussions comme lues.');
      return;
    }
    const readAt = new Date().toISOString();
    const incomingRole = profile.type === 'vendeur' ? 'client' : 'seller';
    try {
      const results = await Promise.all(ids.map(conversationId =>
        supabase.from('messages').update({ read_at: readAt })
          .eq('conversation_id', conversationId)
          .neq('sender_id', profile.id)
          .is('read_at', null)
      ));
      const failedResult = results.find(result => result.error);
      if (failedResult?.error) throw failedResult.error;
      setDatabaseConversations(current => current.map(conversation => ids.includes(conversation.id)
        ? { ...conversation, unreadCount: 0, messages: (conversation.messages || []).map(message => message.role === incomingRole ? { ...message, readAt } : message) }
        : conversation));
      setNotice(ids.length === 1 ? 'Discussion marquée comme lue.' : 'Discussions marquées comme lues.');
      if (exitSelection) clearSelection();
    } catch (error) {
      console.error('Impossible de marquer les discussions comme lues.', error);
      setNotice(error.message || 'Impossible de marquer ces discussions comme lues.');
    }
  };
  const markSelectedAsRead = () => markConversationsAsRead(selectedConversations, true);
  const markAllAsRead = () => markConversationsAsRead(
    conversations.filter(conversation => conversation.unread > 0).map(conversation => conversation.conversationId)
  );
  return <div className={`page-container content-page messages-page${activeRow ? ' has-active' : ''}${selectionMode ? ' selection-mode' : ''}`}>
    <p className="eyebrow">Vos échanges</p><div className="messages-page-heading">
      <div className="messages-heading-copy"><h1>Messagerie</h1>{selectionMode ? <div className="messages-selection-summary"><span><strong>{selectedConversations.length}</strong> discussion(s) sélectionnée(s)</span><button type="button" onClick={clearSelection}>Quitter la sélection</button></div> : <p className="page-intro">Vos discussions, des plus récentes aux plus anciennes.</p>}</div>
      {profile?.type === 'vendeur' && !selectionMode && <button className="button button-outline button-sm messages-new-chat" type="button" onClick={() => setDirectoryOpen(true)}><FontAwesomeIcon icon={faUserPlus} /> Nouvelle discussion</button>}
      <div className="message-actions-anchor" ref={messageBulkAnchorRef}>
        <button className="message-bulk-trigger" type="button" aria-label="Ouvrir les actions de la messagerie" aria-haspopup="menu" aria-expanded={bulkMenuOpen} title="Actions de la messagerie" onClick={() => { setBulkSubmenu(''); setBulkMenuOpen(open => !open); }}><FontAwesomeIcon icon={faEllipsisVertical} /></button>
        {bulkMenuOpen && <div className={`message-bulk-menu${selectionMode ? ' is-selection-menu' : ''}`} role="menu" aria-label={selectionMode ? 'Actions sur les discussions sélectionnées' : 'Actions de la messagerie'}>
          {selectionMode ? <>
            <p>{selectedConversations.length} discussion(s) sélectionnée(s)</p>
            <button type="button" disabled={!selectableConversationIds.length} onClick={toggleSelectAll}>{allVisibleConversationsSelected ? 'Tout désélectionner' : 'Tout sélectionner'}</button>
            <button type="button" disabled={!selectedConversations.length} onClick={() => void markSelectedAsRead()}>Marquer comme lu</button>
            <button type="button" disabled={!selectedConversations.length || !customMessageFilters.length} aria-expanded={bulkSubmenu === 'filters'} onClick={() => setBulkSubmenu(current => current === 'filters' ? '' : 'filters')}>Ajouter à un filtre existant<FontAwesomeIcon icon={faChevronRight} /></button>
            {bulkSubmenu === 'filters' && <div className="message-filter-submenu">{customMessageFilters.map(filter => <button type="button" key={filter.id} onClick={() => addSelectionToCustomFilter(filter.id)}>{filter.name}</button>)}</div>}
            <button type="button" disabled={!selectedConversations.length} onClick={() => openCustomFilterEditor(null, selectedConversations.map(id => `conversation:${id}`))}>Créer un nouveau filtre avec la sélection</button>
            <button className="danger-action" type="button" disabled={!selectedConversations.length} onClick={() => { setBulkMenuOpen(false); setSelectionDeleteConfirm(true); }}><FontAwesomeIcon icon={faTrash} /> Supprimer les discussions</button>
          </> : <>
            <button type="button" onClick={() => openCustomFilterEditor()}><FontAwesomeIcon icon={faPlus} /> Nouveau filtre</button>
            <button type="button" onClick={() => { setFilterManagerOpen(true); setBulkMenuOpen(false); }}>Gérer les filtres</button>
            <button type="button" onClick={() => { setBulkMenuOpen(false); void markAllAsRead(); }}>Tout marquer comme lu</button>
          </>}
        </div>}
      </div>
    </div>
    {contactOpen && activeRow && <ContactPanel
      row={activeRow}
      shop={profile?.type !== 'vendeur' ? databaseShops.find(shop => shop.id === activeRow.shopId) || { id: activeRow.shopId, name: activeRow.name, location: activeRow.location } : null}
      contact={conversationContacts[activeRow.conversationId]}
      online={onlineIds.has(activeRow.recipientId)}
      products={products}
      orders={profile?.type === 'vendeur' ? databaseOrders.filter(order => order.buyer_id === conversationContacts[activeRow.conversationId]?.userId || order.buyer_id === activeRow.conversation?.customer_id) : []}
      messages={thread}
      messageStates={messageStates}
      getAttachmentUrl={fetchAttachmentUrl}
      onClose={() => setContactOpen(false)}
      onOpenStore={shopId => { setContactOpen(false); openStore(shopId); }}
      onOpenProduct={product => { setContactOpen(false); openProduct(product); }}
      onJump={id => window.setTimeout(() => document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)}
    />}
    {directoryOpen && <CustomerDirectory onClose={() => setDirectoryOpen(false)} listCustomers={listCustomers} onStart={startCustomerConversation} onlineIds={onlineIds} />}
    {selectionDeleteConfirm && <div className="message-filter-modal-backdrop" onClick={() => setSelectionDeleteConfirm(false)}><section className="message-filter-modal message-delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="message-delete-title" onClick={event => event.stopPropagation()}>
      <div className="message-filter-modal-heading"><div><p className="eyebrow">Confirmer l’action</p><h2 id="message-delete-title">Retirer les discussions ?</h2></div><button type="button" aria-label="Fermer" onClick={() => setSelectionDeleteConfirm(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
      <p>{selectedConversations.length} discussion(s) seront masquées de votre liste. Les messages ne seront pas supprimés.</p>
      <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={() => setSelectionDeleteConfirm(false)}>Annuler</button><button className="button button-primary" type="button" onClick={() => void hideSelectedConversations()}>Retirer</button></div>
    </section></div>}
    {filterManagerOpen && <div className="message-filter-modal-backdrop" onClick={() => setFilterManagerOpen(false)}><section className="message-filter-modal message-filter-manager" role="dialog" aria-modal="true" aria-labelledby="message-filter-manager-title" onKeyDown={event => { if (event.key === 'Escape') setFilterManagerOpen(false); }} onClick={event => event.stopPropagation()}>
      <div className="message-filter-modal-heading"><div><p className="eyebrow">Messagerie</p><h2 id="message-filter-manager-title">Gérer les filtres</h2></div><button type="button" aria-label="Fermer" onClick={() => setFilterManagerOpen(false)}><FontAwesomeIcon icon={faXmark} /></button></div>
      {customMessageFilters.length ? <div className="message-managed-filters">{customMessageFilters.map(filter => <article className="message-managed-filter" key={filter.id}><div><strong>{filter.name}</strong><small>{filter.members?.length || 0} élément(s) associé(s)</small></div><div className="message-managed-filter-actions"><button type="button" onClick={() => { setFilterManagerOpen(false); openCustomFilterEditor(filter); }}>Renommer</button><button className="danger-action" type="button" onClick={() => deleteCustomMessageFilter(filter.id)}><FontAwesomeIcon icon={faTrash} /> Supprimer</button></div></article>)}</div> : <p className="message-filter-empty">Aucun filtre personnalisé. Créez-en un pour organiser vos discussions.</p>}
      <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={() => setFilterManagerOpen(false)}>Fermer</button><button className="button button-primary" type="button" onClick={() => { setFilterManagerOpen(false); openCustomFilterEditor(); }}>Nouveau filtre</button></div>
    </section></div>}
    <div className="messenger-layout">
      <aside className="conversation-list">
        <label className="conversation-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Rechercher une discussion" value={messageSearch} onChange={event => setMessageSearch(event.target.value)} placeholder="Chercher une discussion" /></label>
        <div className="message-filter-tabs" role="tablist" aria-label="Filtres de messagerie">
          {[['all','Toutes'],['unread','Non lues']].map(([id,label]) => <button role="tab" aria-selected={messageFilter === id} type="button" className={messageFilter === id ? 'active' : ''} key={id} onClick={() => setMessageFilter(id)}>{label}</button>)}
          {customMessageFilters.map(filter => <span className="message-filter-pill" key={filter.id} role="presentation"><button role="tab" aria-selected={messageFilter === `custom:${filter.id}`} type="button" className={messageFilter === `custom:${filter.id}` ? 'active' : ''} onClick={() => setMessageFilter(`custom:${filter.id}`)}>{filter.name}</button><button className="message-filter-edit" type="button" aria-label={`Modifier le filtre ${filter.name}`} title="Modifier le filtre" onClick={() => openCustomFilterEditor(filter)}><FontAwesomeIcon icon={faPen} /></button><button className="message-filter-delete" type="button" aria-label={`Supprimer le filtre ${filter.name}`} onClick={() => deleteCustomMessageFilter(filter.id)}><FontAwesomeIcon icon={faXmark} /></button></span>)}
          <button className="message-filter-add" type="button" onClick={() => openCustomFilterEditor()}><FontAwesomeIcon icon={faPlus} /> Nouveau filtre</button>
        </div>
        {filterComposerOpen && <div className="message-filter-modal-backdrop" onClick={closeFilterComposer}><section className="message-filter-modal" role="dialog" aria-modal="true" aria-labelledby="message-filter-title" tabIndex={-1} onKeyDown={event => { if (event.key === 'Escape') closeFilterComposer(); }} onClick={event => event.stopPropagation()}>
          <div className="message-filter-modal-heading"><div><p className="eyebrow">Messagerie</p><h2 id="message-filter-title">{filterEditingId ? 'Modifier le filtre' : 'Créer un filtre'}</h2></div><button type="button" aria-label="Fermer" onClick={closeFilterComposer}><FontAwesomeIcon icon={faXmark} /></button></div>
          <form onSubmit={saveCustomMessageFilter}>
            <label className="message-filter-name">Nom du filtre<input autoFocus maxLength="40" required value={filterNameDraft} onChange={event => setFilterNameDraft(event.target.value)} placeholder="Ex. Fournisseurs, À relancer" /></label>
            <strong className="message-filter-options-title">Boutiques et discussions à inclure (facultatif)</strong>
            <div className="message-filter-options">{filterDiscussionOptions.map(option => <label key={option.id}><input type="checkbox" checked={filterDiscussionDraft.includes(option.id)} onChange={() => toggleFilterDiscussion(option.id)} /><span><b>{option.title}</b><small>{option.subtitle}</small></span></label>)}</div>
            {!filterDiscussionOptions.length && <p className="message-filter-empty">Aucune boutique ou discussion disponible pour le moment.</p>}
            <div className="message-filter-modal-actions"><button className="button button-outline" type="button" onClick={closeFilterComposer}>Annuler</button><button className="button button-primary" type="submit" disabled={!filterNameDraft.trim()}>{filterEditingId ? 'Enregistrer' : 'Créer le filtre'}</button></div>
          </form>
        </section></div>}
        <div className="conversation-rows">{messagesLoading ? Array.from({ length: 5 }, (_, index) => <div className="conversation-skeleton" key={index}><i /><span><b /><small /></span></div>) : filteredRows.map(row => <article className={`conversation-preview${activeRow?.conversationId === row.conversationId ? ' active' : ''}`} key={row.conversationId || row.shopId}>
          {selectionMode && row.conversationId && <label className="conversation-select" aria-label={`Sélectionner ${row.name}`}><input type="checkbox" checked={selectedConversations.includes(row.conversationId)} onChange={() => toggleSelected(row.conversationId)} /></label>}
          <button className="conversation-open" type="button" onPointerDown={event => startLongPress(event, row)} onPointerUp={cancelLongPress} onPointerLeave={cancelLongPress} onPointerCancel={cancelLongPress} onContextMenu={event => selectFromContextMenu(event, row)} onClick={event => handleConversationClick(event, row)}><span className="conversation-avatar">{row.avatarUrl ? <img src={row.avatarUrl} alt="" /> : row.name.slice(0, 1)}{row.isShop && <SellerAvatarMark />}{onlineIds.has(row.recipientId) && <i className="online-dot" aria-label="En ligne" />}</span><span className="conversation-info"><strong>{row.name}</strong>{row.activity
            ? <small className="conversation-activity"><TypingDots label={row.activity === 'recording' ? 'Enregistrement…' : 'Écrit…'} /></small>
            : <small className="conversation-last">{row.last && !row.last.deletedAt && isCurrentUserMessage(row.last) && <Ticks status={messageStatus(row.last, onlineIds.has(row.recipientId))} />}<span>{previewText(row.last) || 'Conversation ouverte'}</span></small>}{row.labelIds.map(id => messageLabels.find(label => label.id === id)).filter(Boolean).map(label => <em key={label.id}><FontAwesomeIcon icon={faTag} /> {label.name}</em>)}</span>{row.unread > 0 && <b className="unread-count">{row.unread}</b>}<time>{row.last?.at ? listTimeLabel(row.last.at, clock) : ''}</time></button>
        </article>)}</div>
        {!messagesLoading && !filteredRows.length && <div className="conversation-empty"><FontAwesomeIcon icon={faCommentDots} /><p>{messageFilter === 'all' ? 'Aucune conversation pour le moment. Ouvrez une boutique pour lui écrire.' : 'Aucune discussion dans ce filtre.'}</p></div>}
      </aside>
      <section className="conversation-thread">{!activeRow ? <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><h2>Vos conversations</h2><p>Les conversations de votre compte apparaîtront ici.</p></div> : <><header className="thread-header"><button className="thread-back" type="button" onClick={() => navigate('#/messages')} aria-label="Retour aux conversations"><FontAwesomeIcon icon={faArrowLeft} /></button><button type="button" className="thread-recipient-profile" aria-label={`Voir le profil de ${activeRow.name}`} onClick={() => setContactOpen(true)}><span className="conversation-avatar">{activeRow.avatarUrl ? <img src={activeRow.avatarUrl} alt="" /> : activeRow.name.slice(0, 1)}{activeRow.isShop && <SellerAvatarMark />}{onlineIds.has(activeRow.recipientId) && <i className="online-dot" aria-label="En ligne" />}</span><span><strong>{activeRow.name}</strong><small>{threadStatus(activeRow) || (profile?.type === 'vendeur' ? 'Touchez pour voir le profil' : `${activeRow.location} · Infos de la boutique`)}</small></span><FontAwesomeIcon className="thread-recipient-arrow" icon={faChevronRight} /></button></header><ChatThread
          key={activeRow.conversationId || activeRow.key}
          messages={thread}
          isMine={isCurrentUserMessage}
          recipientName={activeRow.name}
          recipientOnline={onlineIds.has(activeRow.recipientId)}
          recipientActivity={activeRow.activity}
          draft={messageDraft}
          onDraftChange={setMessageDraft}
          onSubmitText={options => sendConversationMessage(null, options)}
          sending={messageSending}
          attachmentsEnabled={schemaFeatures.messageExtras}
          actionsEnabled={Boolean(activeRow.conversationId)}
          messageStates={messageStates}
          onEditMessage={(message, body) => editMessage(activeRow.conversationId, message.id, body)}
          onDeleteForMe={deleteMessageForMe}
          onDeleteForEveryone={message => deleteMessageForEveryone(activeRow.conversationId, message)}
          onToggleStar={toggleMessageStar}
          onTogglePin={message => toggleMessagePin(activeRow.conversationId, message)}
          onNotice={setNotice}
          onSendAttachment={sendConversationAttachment}
          onActivity={kind => sendActivity(activeRow.recipientId, activeRow.conversationId, kind)}
          getAttachmentUrl={fetchAttachmentUrl}
          scrollRef={threadScrollRef}
          emptyText="Écrivez à cette boutique. Vous pouvez joindre une story au premier message."
          renderStoryCard={message => <button className="story-message-card" type="button" onClick={() => showStoryContext(message.storyContext)}><img src={imageSource(message.storyContext.image, 220)} alt="" /><span><strong>{message.storyContext.shopName || 'Story de la boutique'}</strong><small>{message.storyContext.text || 'Voir la story partagée'}</small><em>Ouvrir la story</em></span><FontAwesomeIcon icon={faArrowRight} /></button>}
        /></>}</section>
    </div>
  </div>;
}
