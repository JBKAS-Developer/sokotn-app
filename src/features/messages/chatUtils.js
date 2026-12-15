// Outils de la messagerie : statuts façon WhatsApp, sons, pièces jointes.
export const ATTACHMENT_BUCKET = 'message-attachments';
export const MAX_AUDIO_SECONDS = 120;

export function mapMessage(row, userId, profileType) {
  const mine = row.sender_id === userId;
  return {
    id: row.id,
    senderId: row.sender_id,
    role: mine
      ? (profileType === 'vendeur' ? 'seller' : 'client')
      : (profileType === 'vendeur' ? 'client' : 'seller'),
    text: row.body || '',
    at: row.created_at,
    ai: Boolean(row.is_automated),
    readAt: row.read_at || null,
    deliveredAt: row.delivered_at || null,
    attachment: row.attachment_path ? {
      path: row.attachment_path,
      type: row.attachment_type || 'image',
      duration: row.attachment_duration == null ? null : Number(row.attachment_duration)
    } : null,
    storyContext: row.story_snapshot?.id ? row.story_snapshot : null,
    replyToId: row.reply_to_id || null,
    editedAt: row.edited_at || null,
    deletedAt: row.deleted_at || null,
    pinnedAt: row.pinned_at || null
  };
}

// Délai pendant lequel on peut modifier ou supprimer pour tout le monde.
export const MESSAGE_EDIT_WINDOW_MS = 5 * 60 * 1000;
export function withinEditWindow(message, now = Date.now()) {
  return now - new Date(message.at).getTime() < MESSAGE_EDIT_WINDOW_MS;
}

const WEEKDAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}
export function dayKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
// Aujourd'hui · Hier · nom du jour (avant-hier et la veille) · JJ/MM/AAAA.
export function dayLabel(value, now = new Date()) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days <= 3) return WEEKDAYS[date.getDay()];
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function timeLabel(value) {
  return value ? new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
}

// sent : un coche (destinataire hors ligne) · delivered : deux coches · read : deux coches bleus.
export function messageStatus(message, recipientOnline) {
  if (message.pending) return 'pending';
  if (message.readAt) return 'read';
  if (message.deliveredAt || recipientOnline) return 'delivered';
  return 'sent';
}

export function previewText(message) {
  if (!message) return '';
  if (message.deletedAt) return '🚫 Message supprimé';
  if (message.attachment?.type === 'image') return message.text ? `📷 ${message.text}` : '📷 Photo';
  if (message.attachment?.type === 'audio') return `🎤 Message vocal${message.attachment.duration ? ` (${formatDuration(message.attachment.duration)})` : ''}`;
  if (message.storyContext) return `Réponse à la story : ${message.storyContext.text || 'Story partagée'}`;
  return message.text;
}

export function formatDuration(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

// Petit son discret quand un coche (ou deux) apparaît.
let audioContext;
export function playTickSound(kind = 'sent') {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') void audioContext.resume();
    const now = audioContext.currentTime;
    const notes = kind === 'delivered' ? [1320, 1760] : kind === 'read' ? [1568, 2093] : [1175];
    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = now + index * 0.09;
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.13);
    });
  } catch {
    // Le son est un bonus : on ignore les navigateurs qui le refusent.
  }
}

// Réduit une photo à 1600 px maximum en JPEG avant l'envoi.
export async function compressImage(file, maxSide = 1600, quality = 0.85) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Image illisible'));
      element.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('Compression impossible');
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function pickAudioType() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg']
    .find(type => MediaRecorder.isTypeSupported(type)) || '';
}

export function audioExtension(type) {
  if (type.startsWith('audio/mp4')) return 'm4a';
  if (type.startsWith('audio/ogg')) return 'ogg';
  return 'webm';
}

// Liens temporaires vers les pièces jointes privées (mis en cache 50 minutes).
const signedUrls = new Map();
export async function getAttachmentUrl(supabase, path) {
  const cached = signedUrls.get(path);
  if (cached && cached.expires > Date.now()) return cached.url;
  const { data, error } = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  signedUrls.set(path, { url: data.signedUrl, expires: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

export async function uploadAttachment(supabase, { conversationId, userId, file, type }) {
  const contentType = (file.type || '').split(';')[0] || (type === 'audio' ? 'audio/webm' : 'image/jpeg');
  const extension = type === 'audio' ? audioExtension(contentType) : 'jpg';
  const path = `${conversationId}/${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, file, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

// Liste des discussions : « Aujourd'hui » pendant 2 minutes, puis l'heure du
// dernier message ; Hier ; nom du jour ; JJ/MM/AAAA.
export function listTimeLabel(value, now = new Date()) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const label = dayLabel(date, now);
  if (label !== 'Aujourd’hui') return label;
  return now.getTime() - date.getTime() < 2 * 60 * 1000 ? label : timeLabel(date);
}
