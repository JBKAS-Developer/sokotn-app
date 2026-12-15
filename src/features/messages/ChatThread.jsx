import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faImage, faMicrophone, faPaperPlane, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { MAX_AUDIO_SECONDS, compressImage, formatDuration, messageStatus, pickAudioType, playTickSound } from './chatUtils.js';

function Ticks({ status }) {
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
    return <span className="chat-audio">{url ? <audio controls preload="metadata" src={url} /> : <span className="chat-attachment-loading">Chargement du vocal…</span>}</span>;
  }
  return <button className="chat-photo" type="button" onClick={() => url && onOpenImage(url)} aria-label="Agrandir la photo">
    {url ? <img src={url} alt="Photo envoyée" loading="lazy" /> : <span className="chat-attachment-loading">Chargement…</span>}
  </button>;
}

export default function ChatThread({
  messages, isMine, recipientName, recipientOnline, recipientActivity, draft, onDraftChange, onSubmitText,
  sending, attachmentsEnabled, onSendAttachment, onActivity, renderStoryCard, getAttachmentUrl, scrollRef, emptyText
}) {
  const [photo, setPhoto] = useState(null);
  const [recording, setRecording] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [lightbox, setLightbox] = useState('');
  const [composerError, setComposerError] = useState('');
  const recorderRef = useRef(null);
  const discardRef = useRef(false);
  const previousStatusRef = useRef(null);
  const canRecord = attachmentsEnabled && typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && Boolean(pickAudioType());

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
        void onSendAttachment({ file, type: 'audio', duration: Math.min(duration, MAX_AUDIO_SECONDS) });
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

  function submit(event) {
    event.preventDefault();
    if (sending) return;
    if (photo) {
      const caption = draft.trim();
      void onSendAttachment({ file: photo.file, type: 'image', caption });
      setPhoto(null);
      onActivity('stop');
      return;
    }
    if (!draft.trim()) return;
    onSubmitText();
    onActivity('stop');
  }

  const activityLabel = recipientActivity === 'recording' ? 'Enregistrement…' : recipientActivity === 'typing' ? 'Écrit…' : '';

  return <>
    <div className="thread-messages" ref={scrollRef}>
      {messages.length ? messages.map(message => {
        const mine = isMine(message);
        return <div className={`chat-message ${message.role} ${mine ? 'mine' : 'incoming'}`} key={message.id}>
          {message.storyContext && renderStoryCard(message)}
          <div className={`chat-bubble ${message.role} ${mine ? 'mine' : 'incoming'}${message.attachment ? ' has-attachment' : ''}`}>
            {message.attachment && <AttachmentView attachment={message.attachment} getAttachmentUrl={getAttachmentUrl} onOpenImage={setLightbox} />}
            {message.text && <span className="chat-text">{message.text}</span>}
            {message.ai && <small className="chat-ai">Réponse automatique</small>}
            <span className="chat-meta">
              <time>{new Date(message.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>
              {mine && <Ticks status={messageStatus(message, recipientOnline)} />}
            </span>
          </div>
        </div>;
      }) : <div className="thread-empty"><FontAwesomeIcon icon={faCommentDots} /><p>{emptyText}</p></div>}
      {activityLabel && <div className="chat-message incoming typing-row"><div className="chat-bubble incoming typing-bubble" aria-label={`${recipientName} ${activityLabel.toLowerCase()}`}><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span></div></div>}
    </div>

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
        {attachmentsEnabled && <label className="composer-icon" aria-label="Envoyer une photo" title="Envoyer une photo">
          <FontAwesomeIcon icon={faImage} />
          <input type="file" accept="image/*" onChange={choosePhoto} disabled={sending} />
        </label>}
        <input
          value={draft}
          onChange={event => {
            onDraftChange(event.target.value);
            onActivity(event.target.value.trim() ? 'typing' : 'stop');
          }}
          onBlur={() => onActivity('stop')}
          placeholder={photo ? 'Ajouter une légende…' : 'Écrire un message…'}
          aria-label="Message"
          disabled={sending}
        />
        {draft.trim() || photo || !canRecord
          ? <button className="composer-send" type="submit" aria-label="Envoyer le message" disabled={sending || (!draft.trim() && !photo)}><FontAwesomeIcon icon={faPaperPlane} /></button>
          : <button className="composer-send" type="button" aria-label="Enregistrer un message vocal" title="Message vocal" onClick={() => void startRecording()} disabled={sending}><FontAwesomeIcon icon={faMicrophone} /></button>}
      </form>}

    {lightbox && <div className="chat-lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setLightbox('')}>
      <button type="button" aria-label="Fermer" onClick={() => setLightbox('')}><FontAwesomeIcon icon={faXmark} /></button>
      <img src={lightbox} alt="Photo envoyée" />
    </div>}
  </>;
}
