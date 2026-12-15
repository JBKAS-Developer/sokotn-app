import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBan, faChevronDown, faCircleInfo, faCommentDots, faCopy, faImage, faLock, faMicrophone, faPaperPlane,
  faPause, faPen, faPlay, faReply, faStar, faThumbtack, faTrash, faXmark
} from '@fortawesome/free-solid-svg-icons';
import {
  MAX_AUDIO_SECONDS, compressImage, dayKey, dayLabel, formatDuration, messageStatus, pickAudioType,
  playTickSound, previewText, timeLabel, withinEditWindow
} from './chatUtils.js';

const LONG_PRESS_MS = 2000;
const SWIPE_TRIGGER = 56;
const SWIPE_MAX = 84;

export function Ticks({ status }) {
  if (status === 'pending') return <span className="chat-ticks pending" aria-label="Envoi en cours"><svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 4.5V8l2.2 1.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></span>;
  const double = status === 'delivered' || status === 'read';
  const label = status === 'read' ? 'Lu' : status === 'delivered' ? 'Distribué' : 'Envoyé';
  return <span className={`chat-ticks ${status}`} aria-label={label} title={label}>
    <svg viewBox="0 0 18 12" width="18" height="12" aria-hidden="true">
      <path d="M1.5 6.5l3.2 3.2L11 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {double && <path d="M7.2 9.7L13.5 3.3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  </span>;
}

export function TypingDots({ label }) {
  return <span className="typing-indicator" role="status"><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>{label}</span>;
}

// Lecteur de message vocal compact (lecture, progression, durée).
function AudioPlayer({ url, duration }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(duration || 0);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      document.querySelectorAll('.chat-audio audio').forEach(other => { if (other !== audio) other.pause(); });
      void audio.play().catch(() => setPlaying(false));
    } else audio.pause();
  }

  const progress = total ? Math.min(100, (current / total) * 100) : 0;
  return <span className="chat-audio" onPointerDown={event => event.stopPropagation()}>
    <audio
      ref={audioRef}
      src={url}
      preload="metadata"
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => { setPlaying(false); setCurrent(0); }}
      onTimeUpdate={event => setCurrent(event.currentTarget.currentTime)}
      onLoadedMetadata={event => { if (Number.isFinite(event.currentTarget.duration)) setTotal(event.currentTarget.duration); }}
    />
    <button type="button" className="chat-audio-toggle" aria-label={playing ? 'Mettre en pause' : 'Écouter le message vocal'} onClick={toggle}>
      <FontAwesomeIcon icon={playing ? faPause : faPlay} />
    </button>
    <input
      className="chat-audio-progress"
      type="range"
      min="0"
      max={total || 0}
      step="0.1"
      value={Math.min(current, total || 0)}
      style={{ '--progress': `${progress}%` }}
      aria-label="Position dans le message vocal"
      onChange={event => {
        const value = Number(event.target.value);
        if (audioRef.current) audioRef.current.currentTime = value;
        setCurrent(value);
      }}
    />
    <small className="chat-audio-time">{formatDuration(playing || current ? current : total)}</small>
  </span>;
}

function AttachmentView({ attachment, getAttachmentUrl, onOpenImage }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    if (attachment.localUrl) { setUrl(attachment.localUrl); return undefined; }
    getAttachmentUrl(attachment.path)
      .then(value => { if (active) setUrl(value); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attachment.path, attachment.localUrl, getAttachmentUrl]);

  if (failed) return <span className="chat-attachment-missing">Pièce jointe indisponible</span>;
  if (attachment.type === 'audio') {
    return url ? <AudioPlayer url={url} duration={attachment.duration} /> : <span className="chat-audio"><span className="chat-attachment-loading">Chargement du vocal…</span></span>;
  }
  return <button className="chat-photo" type="button" onClick={() => url && onOpenImage(url)} aria-label="Agrandir la photo">
    {url ? <img src={url} alt="Photo envoyée" loading="lazy" draggable="false" /> : <span className="chat-attachment-loading">Chargement…</span>}
  </button>;
}

// Une bulle : glisser vers la droite pour répondre, appui long (2 s) pour le menu.
function MessageRow({ message, mine, children, onReply, onOpenMenu, highlighted }) {
  const [offset, setOffset] = useState(0);
  const [pressing, setPressing] = useState(false);
  const gesture = useRef(null);
  const timers = useRef({});
  const suppressClick = useRef(false);
  const rowRef = useRef(null);

  function clearTimers() {
    window.clearTimeout(timers.current.press);
    window.clearTimeout(timers.current.visual);
    setPressing(false);
  }

  useEffect(() => () => clearTimers(), []);

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    gesture.current = { x: event.clientX, y: event.clientY, type: event.pointerType, horizontal: false, cancelled: false };
    suppressClick.current = false;
    timers.current.visual = window.setTimeout(() => setPressing(true), 250);
    timers.current.press = window.setTimeout(() => {
      if (!gesture.current || gesture.current.cancelled) return;
      suppressClick.current = true;
      gesture.current.cancelled = true;
      setPressing(false);
      try { navigator.vibrate?.(30); } catch { /* facultatif */ }
      onOpenMenu(message, rowRef.current);
    }, LONG_PRESS_MS);
  }

  function onPointerMove(event) {
    const state = gesture.current;
    if (!state || state.cancelled) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { state.cancelled = true; clearTimers(); return; }
      if (dx > 10 && Math.abs(dx) > Math.abs(dy) && !message.deletedAt) {
        state.horizontal = true;
        clearTimers();
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* facultatif */ }
      } else if (Math.abs(dx) > 10) { state.cancelled = true; clearTimers(); return; }
    }
    if (state.horizontal) setOffset(Math.max(0, Math.min(SWIPE_MAX, dx)));
  }

  function onPointerEnd() {
    const state = gesture.current;
    clearTimers();
    if (state?.horizontal) {
      suppressClick.current = true;
      if (offset >= SWIPE_TRIGGER) {
        try { navigator.vibrate?.(15); } catch { /* facultatif */ }
        onReply(message);
      }
    }
    gesture.current = null;
    setOffset(0);
  }

  return <div
    ref={rowRef}
    id={`msg-${message.id}`}
    className={`chat-message ${message.role} ${mine ? 'mine' : 'incoming'}${pressing ? ' is-pressing' : ''}${highlighted ? ' is-highlighted' : ''}${offset ? ' is-swiping' : ''}`}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerEnd}
    onPointerCancel={onPointerEnd}
    onClickCapture={event => {
      if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; }
    }}
    onContextMenu={event => {
      event.preventDefault();
      // Sur écran tactile, le menu s'ouvre après 2 secondes d'appui (pas avant).
      if (gesture.current?.type === 'touch') return;
      onOpenMenu(message, rowRef.current);
    }}
  >
    <span className="chat-swipe-reply" style={{ opacity: Math.min(1, offset / SWIPE_TRIGGER) }} aria-hidden="true"><FontAwesomeIcon icon={faReply} /></span>
    <div className="chat-message-body" style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
      {children}
    </div>
  </div>;
}

export default function ChatThread({
  messages, isMine, recipientName, recipientOnline, recipientActivity, draft, onDraftChange, onSubmitText,
  sending, attachmentsEnabled, actionsEnabled = false, messageStates = {}, onSendAttachment, onActivity,
  onEditMessage, onDeleteForMe, onDeleteForEveryone, onToggleStar, onTogglePin, onNotice,
  renderStoryCard, getAttachmentUrl, scrollRef, emptyText
}) {
  const [photo, setPhoto] = useState(null);
  const [recording, setRecording] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [lightbox, setLightbox] = useState('');
  const [composerError, setComposerError] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [info, setInfo] = useState(null);
  const [highlightId, setHighlightId] = useState('');
  const recorderRef = useRef(null);
  const discardRef = useRef(false);
  const previousStatusRef = useRef(null);
  const inputRef = useRef(null);
  const backdropPressRef = useRef(false);
  const canRecord = attachmentsEnabled && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && Boolean(pickAudioType());

  const byId = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
  const visible = useMemo(() => messages.filter(message => !messageStates[message.id]?.hidden), [messages, messageStates]);
  const pinned = useMemo(() => visible.filter(message => message.pinnedAt && !message.deletedAt)
    .sort((a, b) => new Date(b.pinnedAt) - new Date(a.pinnedAt))[0] || null, [visible]);

  // Son discret quand un coche (envoyé) ou deux coches (distribué) apparaissent.
  useEffect(() => {
    const statuses = new Map(messages.filter(isMine).map(message => [message.id, messageStatus(message, recipientOnline)]));
    const previous = previousStatusRef.current;
    previousStatusRef.current = statuses;
    if (!previous) return;
    let sound = '';
    statuses.forEach((status, id) => {
      const before = previous.get(id);
      if (status === 'pending' || before === status) return;
      if (status === 'delivered' && before !== 'read') sound = 'delivered';
      else if (status === 'sent' && !before && !sound) sound = 'sent';
      else if (!before && status === 'delivered') sound = 'delivered';
    });
    if (sound) playTickSound(sound);
  }, [messages, recipientOnline, isMine]);

  useEffect(() => () => {
    if (photo?.url) URL.revokeObjectURL(photo.url);
  }, [photo]);

  useEffect(() => () => {
    discardRef.current = true;
    recorderRef.current?.stop?.();
  }, []);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = window.setInterval(() => {
      const seconds = (Date.now() - recording.startedAt) / 1000;
      setElapsed(seconds);
      onActivity('recording');
      if (seconds >= MAX_AUDIO_SECONDS) stopRecording(true);
    }, 500);
    return () => window.clearInterval(timer);
  });

  useEffect(() => {
    if (!menu && !confirmDelete && !info) return undefined;
    const close = event => {
      if (event.key !== 'Escape') return;
      setMenu(null); setConfirmDelete(null); setInfo(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu, confirmDelete, info]);

  const authorName = message => (message && isMine(message) ? 'Vous' : recipientName);

  function focusComposer() {
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }

  function startReply(message) {
    if (message.deletedAt) return;
    setEditing(null);
    setReplyTo(message);
    focusComposer();
  }

  function startEdit(message) {
    setReplyTo(null);
    setPhoto(null);
    setEditing(message);
    onDraftChange(message.text);
    focusComposer();
  }

  function cancelEdit() {
    setEditing(null);
    onDraftChange('');
  }

  function jumpTo(messageId) {
    const element = document.getElementById(`msg-${messageId}`);
    if (!element) { onNotice?.('Ce message n’est plus disponible.'); return; }
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(messageId);
    window.setTimeout(() => setHighlightId(current => current === messageId ? '' : current), 1600);
  }

  function openMenu(message, element) {
    const rect = element?.querySelector('.chat-bubble')?.getBoundingClientRect() || element?.getBoundingClientRect();
    setMenu({ message, rect });
  }

  async function copyText(message) {
    try {
      await navigator.clipboard.writeText(message.text);
      onNotice?.('Message copié.');
    } catch {
      onNotice?.('Impossible de copier ce message.');
    }
  }

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setComposerError('');
    if (!file.type.startsWith('image/')) { setComposerError('Choisissez une photo.'); return; }
    if (file.size > 25 * 1024 * 1024) { setComposerError('Cette photo dépasse 25 Mo.'); return; }
    try {
      const compressed = await compressImage(file);
      setPhoto({ file: compressed, url: URL.createObjectURL(compressed) });
    } catch {
      setComposerError('Cette photo ne peut pas être lue. Essayez un fichier JPEG ou PNG.');
    }
  }

  async function startRecording() {
    setComposerError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioType();
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48_000 });
      const chunks = [];
      const startedAt = Date.now();
      const replyToId = replyTo?.id || null;
      discardRef.current = false;
      recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        recorderRef.current = null;
        setRecording(null);
        setElapsed(0);
        onActivity('stop');
        if (discardRef.current) return;
        const duration = Math.round((Date.now() - startedAt) / 100) / 10;
        if (duration < 0.8) { setComposerError('Message vocal trop court.'); return; }
        const type = mimeType.split(';')[0];
        const file = new File(chunks, 'vocal', { type });
        setReplyTo(null);
        void onSendAttachment({ file, type: 'audio', duration: Math.min(duration, MAX_AUDIO_SECONDS), replyToId });
      };
      recorder.start(250);
      recorderRef.current = recorder;
      setRecording({ startedAt });
      onActivity('recording');
    } catch (error) {
      console.info('Micro indisponible.', error);
      setComposerError('Autorisez l’accès au micro pour enregistrer un message vocal.');
    }
  }

  function stopRecording(send) {
    discardRef.current = !send;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    if (editing) {
      const text = draft.trim();
      if (!text && !editing.attachment) return;
      if (text === editing.text) { cancelEdit(); return; }
      if (!withinEditWindow(editing)) {
        onNotice?.('Un message ne peut plus être modifié 5 minutes après son envoi.');
        cancelEdit();
        return;
      }
      const saved = await onEditMessage(editing, text);
      if (saved) cancelEdit();
      return;
    }
    const replyToId = replyTo?.id || null;
    if (photo) {
      const caption = draft.trim();
      void onSendAttachment({ file: photo.file, type: 'image', caption, replyToId });
      setPhoto(null);
      setReplyTo(null);
      onActivity('stop');
      return;
    }
    if (!draft.trim()) return;
    onSubmitText({ replyToId });
    setReplyTo(null);
    onActivity('stop');
  }

  const activityLabel = recipientActivity === 'recording' ? 'Enregistrement…' : recipientActivity === 'typing' ? 'Écrit…' : '';

  function renderQuote(message) {
    if (!message.replyToId) return null;
    const original = byId.get(message.replyToId);
    return <button type="button" className="chat-quote" onClick={() => jumpTo(message.replyToId)}>
      <strong>{original ? authorName(original) : 'Message'}</strong>
      <span>{original ? (previewText(original) || 'Message') : 'Message indisponible'}</span>
    </button>;
  }

  function renderBubble(message, mine) {
    const state = messageStates[message.id] || {};
    if (message.deletedAt) {
      return <div className={`chat-bubble ${message.role} ${mine ? 'mine' : 'incoming'} is-deleted`}>
        <span className="chat-text chat-deleted"><FontAwesomeIcon icon={faBan} /> {mine ? 'Vous avez supprimé ce message' : 'Ce message a été supprimé'}</span>
        <span className="chat-meta"><time>{timeLabel(message.at)}</time></span>
      </div>;
    }
    return <div className={`chat-bubble ${message.role} ${mine ? 'mine' : 'incoming'}${message.attachment ? ' has-attachment' : ''}`}>
      {renderQuote(message)}
      {message.attachment && <AttachmentView attachment={message.attachment} getAttachmentUrl={getAttachmentUrl} onOpenImage={setLightbox} />}
      {message.text && <span className="chat-text">{message.text}</span>}
      {message.ai && <small className="chat-ai">Réponse automatique</small>}
      <span className="chat-meta">
        {state.starred && <FontAwesomeIcon className="chat-meta-icon" icon={faStar} title="Important" />}
        {message.pinnedAt && <FontAwesomeIcon className="chat-meta-icon" icon={faThumbtack} title="Épinglé" />}
        {message.editedAt && <em>Modifié</em>}
        <time>{timeLabel(message.at)}</time>
        {mine && <Ticks status={messageStatus(message, recipientOnline)} />}
      </span>
      {actionsEnabled && <button
        type="button"
        className="chat-menu-trigger"
        aria-label="Options du message"
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); setMenu({ message, rect: event.currentTarget.closest('.chat-bubble').getBoundingClientRect() }); }}
      ><FontAwesomeIcon icon={faChevronDown} /></button>}
    </div>;
  }

  let previousDay = '';
  const rows = visible.map(message => {
    const mine = isMine(message);
    const key = dayKey(message.at);
    const separator = key !== previousDay ? <div className="chat-day-separator" role="separator"><span>{dayLabel(message.at)}</span></div> : null;
    previousDay = key;
    return <Fragment key={message.id}>
      {separator}
      <MessageRow
        message={message}
        mine={mine}
        highlighted={highlightId === message.id}
        onReply={startReply}
        onOpenMenu={actionsEnabled ? openMenu : () => {}}
      >
        {message.storyContext && !message.deletedAt && renderStoryCard(message)}
        {renderBubble(message, mine)}
      </MessageRow>
    </Fragment>;
  });

  const menuMessage = menu?.message;
  const menuMine = menuMessage ? isMine(menuMessage) : false;
  const menuStyle = (() => {
    if (!menu?.rect) return undefined;
    const width = 230;
    const estimatedHeight = 330;
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, menuMine ? menu.rect.right - width : menu.rect.left));
    const below = menu.rect.bottom + 8;
    const top = below + estimatedHeight > window.innerHeight - 12 ? Math.max(12, menu.rect.top - estimatedHeight - 8) : below;
    return { left, top, width };
  })();

  function menuAction(action) {
    const message = menuMessage;
    setMenu(null);
    if (!message) return;
    action(message);
  }

  return <>
    {pinned && <button type="button" className="chat-pinned-banner" onClick={() => jumpTo(pinned.id)}>
      <FontAwesomeIcon icon={faThumbtack} />
      <span><strong>Message épinglé</strong><small>{previewText(pinned) || 'Message'}</small></span>
    </button>}
    <div className="thread-messages" ref={scrollRef}>
      <p className="chat-privacy-notice"><FontAwesomeIcon icon={faLock} /> Seules les personnes qui participent à cette discussion peuvent lire ces messages, les écouter ou les partager.</p>
      {visible.length ? rows : <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><p>{emptyText}</p></div>}
      {activityLabel && <div className="chat-message incoming typing-row"><div className="chat-bubble incoming typing-bubble" aria-label={`${recipientName} ${activityLabel.toLowerCase()}`}><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span></div></div>}
    </div>

    {replyTo && <div className="chat-composer-context">
      <FontAwesomeIcon icon={faReply} />
      <span><strong>Réponse à {authorName(replyTo) === 'Vous' ? 'vous-même' : authorName(replyTo)}</strong><small>{previewText(replyTo) || 'Message'}</small></span>
      <button type="button" className="icon-button" aria-label="Annuler la réponse" onClick={() => setReplyTo(null)}><FontAwesomeIcon icon={faXmark} /></button>
    </div>}
    {editing && <div className="chat-composer-context is-editing">
      <FontAwesomeIcon icon={faPen} />
      <span><strong>Modifier le message</strong><small>{editing.text || 'Légende de la photo'}</small></span>
      <button type="button" className="icon-button" aria-label="Annuler la modification" onClick={cancelEdit}><FontAwesomeIcon icon={faXmark} /></button>
    </div>}
    {photo && <div className="chat-photo-preview">
      <img src={photo.url} alt="Photo à envoyer" />
      <span><strong>Photo prête</strong><small>Ajoutez une légende si vous le souhaitez, puis envoyez.</small></span>
      <button type="button" className="icon-button" aria-label="Retirer la photo" onClick={() => setPhoto(null)}><FontAwesomeIcon icon={faXmark} /></button>
    </div>}
    {composerError && <p className="chat-composer-error" role="alert">{composerError}</p>}

    {recording
      ? <div className="thread-composer is-recording" role="group" aria-label="Enregistrement d’un message vocal">
        <button type="button" className="composer-icon danger" aria-label="Annuler l’enregistrement" onClick={() => stopRecording(false)}><FontAwesomeIcon icon={faTrash} /></button>
        <span className="recording-indicator"><i /> Enregistrement… {formatDuration(elapsed)}</span>
        <button type="button" className="composer-send" aria-label="Envoyer le message vocal" onClick={() => stopRecording(true)}><FontAwesomeIcon icon={faPaperPlane} /></button>
      </div>
      : <form className="thread-composer" onSubmit={submit}>
        {attachmentsEnabled && !editing && <label className="composer-icon" aria-label="Envoyer une photo" title="Envoyer une photo">
          <FontAwesomeIcon icon={faImage} />
          <input type="file" accept="image/*" onChange={choosePhoto} disabled={sending} />
        </label>}
        <input
          ref={inputRef}
          value={draft}
          onChange={event => {
            onDraftChange(event.target.value);
            if (!editing) onActivity(event.target.value.trim() ? 'typing' : 'stop');
          }}
          onKeyDown={event => {
            if (event.key !== 'Escape') return;
            if (editing) cancelEdit();
            else if (replyTo) setReplyTo(null);
          }}
          onBlur={() => onActivity('stop')}
          placeholder={editing ? 'Modifier le message…' : photo ? 'Ajouter une légende…' : 'Écrire un message…'}
          aria-label="Message"
          disabled={sending}
        />
        {editing || draft.trim() || photo || !canRecord
          ? <button className="composer-send" type="submit" aria-label={editing ? 'Enregistrer la modification' : 'Envoyer le message'} disabled={sending || (!draft.trim() && !photo && !(editing?.attachment))}><FontAwesomeIcon icon={faPaperPlane} /></button>
          : <button className="composer-send" type="button" aria-label="Enregistrer un message vocal" title="Message vocal" onClick={() => void startRecording()} disabled={sending}><FontAwesomeIcon icon={faMicrophone} /></button>}
      </form>}

    {menu && menuMessage && <div
      className="chat-menu-backdrop"
      // Le doigt qui a ouvert le menu par appui long ne doit pas le refermer en se levant.
      onPointerDown={event => { backdropPressRef.current = event.target === event.currentTarget; }}
      onClick={event => { if (backdropPressRef.current && event.target === event.currentTarget) setMenu(null); backdropPressRef.current = false; }}
      onContextMenu={event => { event.preventDefault(); if (event.target === event.currentTarget) setMenu(null); }}
    >
      <div className="chat-message-menu" role="menu" aria-label="Actions sur le message" style={menuStyle} onClick={event => event.stopPropagation()}>
        {!menuMessage.deletedAt && <>
          <button type="button" role="menuitem" onClick={() => menuAction(startReply)}><FontAwesomeIcon icon={faReply} /> Répondre</button>
          {menuMessage.text && <button type="button" role="menuitem" onClick={() => menuAction(copyText)}><FontAwesomeIcon icon={faCopy} /> Copier</button>}
          <button type="button" role="menuitem" onClick={() => menuAction(onToggleStar)}><FontAwesomeIcon icon={faStar} /> {messageStates[menuMessage.id]?.starred ? 'Retirer des importants' : 'Marquer comme important'}</button>
          <button type="button" role="menuitem" onClick={() => menuAction(onTogglePin)}><FontAwesomeIcon icon={faThumbtack} /> {menuMessage.pinnedAt ? 'Désépingler' : 'Épingler'}</button>
          {menuMine && menuMessage.attachment?.type !== 'audio' && !menuMessage.pending && withinEditWindow(menuMessage) && <button type="button" role="menuitem" onClick={() => menuAction(startEdit)}><FontAwesomeIcon icon={faPen} /> Modifier</button>}
          {menuMine && <button type="button" role="menuitem" onClick={() => menuAction(setInfo)}><FontAwesomeIcon icon={faCircleInfo} /> Infos</button>}
        </>}
        <button type="button" role="menuitem" className="danger-action" onClick={() => menuAction(setConfirmDelete)}><FontAwesomeIcon icon={faTrash} /> Supprimer</button>
      </div>
    </div>}

    {confirmDelete && <div className="message-filter-modal-backdrop" onClick={() => setConfirmDelete(null)}>
      <section className="message-filter-modal chat-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="chat-delete-title" onClick={event => event.stopPropagation()}>
        <h2 id="chat-delete-title">Supprimer ce message ?</h2>
        <div className="chat-delete-actions">
          {isMine(confirmDelete) && !confirmDelete.deletedAt && withinEditWindow(confirmDelete) && <button type="button" className="danger-action" onClick={() => { const message = confirmDelete; setConfirmDelete(null); void onDeleteForEveryone(message); }}>Supprimer pour tout le monde</button>}
          <button type="button" className="danger-action" onClick={() => { const message = confirmDelete; setConfirmDelete(null); void onDeleteForMe(message); }}>Supprimer pour moi</button>
          <button type="button" onClick={() => setConfirmDelete(null)}>Annuler</button>
        </div>
      </section>
    </div>}

    {info && <div className="message-filter-modal-backdrop" onClick={() => setInfo(null)}>
      <section className="message-filter-modal chat-info-dialog" role="dialog" aria-modal="true" aria-labelledby="chat-info-title" onClick={event => event.stopPropagation()}>
        <div className="message-filter-modal-heading"><h2 id="chat-info-title">Infos du message</h2><button type="button" aria-label="Fermer" onClick={() => setInfo(null)}><FontAwesomeIcon icon={faXmark} /></button></div>
        <p className="chat-info-preview">{previewText(info) || 'Message'}</p>
        <dl>
          <div><dt><Ticks status="sent" /> Envoyé</dt><dd>{dayLabel(info.at)} à {timeLabel(info.at)}</dd></div>
          <div><dt><Ticks status="delivered" /> Distribué</dt><dd>{info.deliveredAt ? `${dayLabel(info.deliveredAt)} à ${timeLabel(info.deliveredAt)}` : '—'}</dd></div>
          <div><dt><Ticks status="read" /> Lu</dt><dd>{info.readAt ? `${dayLabel(info.readAt)} à ${timeLabel(info.readAt)}` : '—'}</dd></div>
          {info.editedAt && <div><dt><FontAwesomeIcon icon={faPen} /> Modifié</dt><dd>{dayLabel(info.editedAt)} à {timeLabel(info.editedAt)}</dd></div>}
        </dl>
      </section>
    </div>}

    {lightbox && <div className="chat-lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setLightbox('')}>
      <button type="button" aria-label="Fermer" onClick={() => setLightbox('')}><FontAwesomeIcon icon={faXmark} /></button>
      <img src={lightbox} alt="Photo envoyée" />
    </div>}
  </>;
}
