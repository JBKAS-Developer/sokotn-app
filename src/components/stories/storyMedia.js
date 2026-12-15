// Outils de rendu de l'éditeur de stories : géométrie, filtres, textes, dessin et export.
export const STAGE_W = 1080;
export const STAGE_H = 1920;
export const MAX_VIDEO_SECONDS = 30;

export const STORY_EDITOR_FILTERS = [
  { id: 'none', label: 'Original', ops: [] },
  { id: 'bright', label: 'Éclatant', ops: [['saturate', 1.3], ['contrast', 1.08], ['brightness', 1.05]] },
  { id: 'vivid', label: 'Vif', ops: [['saturate', 1.6], ['contrast', 1.15]] },
  { id: 'warm', label: 'Chaleureux', ops: [['sepia', 0.25], ['saturate', 1.25], ['brightness', 1.03]] },
  { id: 'fade', label: 'Doux', ops: [['contrast', 0.85], ['brightness', 1.1], ['saturate', 0.8]] },
  { id: 'vintage', label: 'Rétro', ops: [['sepia', 0.5], ['contrast', 0.9], ['brightness', 1.05]] },
  { id: 'mono', label: 'Noir et blanc', ops: [['grayscale', 1], ['contrast', 1.1]] }
];

export const CROP_RATIOS = [
  { id: 'original', label: 'Original' },
  { id: 'story', label: '9:16', value: 9 / 16 },
  { id: 'portrait', label: '4:5', value: 4 / 5 },
  { id: 'square', label: '1:1', value: 1 },
  { id: 'landscape', label: '16:9', value: 16 / 9 }
];

export const TEXT_COLORS = ['#ffffff', '#111111', '#d71f2b', '#f59e0b', '#facc15', '#22c55e', '#0ea5e9', '#6366f1', '#ec4899'];

export function filterCss(filterId) {
  const filter = STORY_EDITOR_FILTERS.find(item => item.id === filterId);
  if (!filter || !filter.ops.length) return 'none';
  return filter.ops.map(([name, value]) => `${name}(${value})`).join(' ');
}

let canvasFilterSupport;
export function supportsCanvasFilter() {
  if (canvasFilterSupport !== undefined) return canvasFilterSupport;
  try {
    const context = document.createElement('canvas').getContext('2d');
    context.filter = 'blur(2px)';
    canvasFilterSupport = context.filter === 'blur(2px)';
  } catch {
    canvasFilterSupport = false;
  }
  return canvasFilterSupport;
}

// Matrices affines 3x4 (spécification CSS Filter Effects) pour les navigateurs sans ctx.filter.
function opMatrix(name, value) {
  if (name === 'brightness') return [value, 0, 0, 0, 0, value, 0, 0, 0, 0, value, 0];
  if (name === 'contrast') { const offset = 128 * (1 - value); return [value, 0, 0, offset, 0, value, 0, offset, 0, 0, value, offset]; }
  if (name === 'saturate' || name === 'grayscale') {
    const s = name === 'grayscale' ? 1 - value : value;
    return [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
      0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
      0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0];
  }
  if (name === 'sepia') {
    const a = 1 - value;
    return [0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a, 0,
      0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a, 0,
      0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a, 0];
  }
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
}

function multiply(next, current) {
  const result = new Array(12);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let value = col === 3 ? next[row * 4 + 3] : 0;
      for (let k = 0; k < 3; k += 1) value += next[row * 4 + k] * current[k * 4 + col];
      result[row * 4 + col] = value;
    }
  }
  return result;
}

function filterMatrix(filterId) {
  const filter = STORY_EDITOR_FILTERS.find(item => item.id === filterId);
  return (filter?.ops || []).reduce((matrix, [name, value]) => multiply(opMatrix(name, value), matrix), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
}

function applyPixelFilter(context, x, y, width, height, filterId) {
  const left = Math.max(0, Math.floor(x));
  const top = Math.max(0, Math.floor(y));
  const w = Math.min(context.canvas.width - left, Math.ceil(width));
  const h = Math.min(context.canvas.height - top, Math.ceil(height));
  if (w <= 0 || h <= 0) return;
  const m = filterMatrix(filterId);
  const image = context.getImageData(left, top, w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]; const g = data[i + 1]; const b = data[i + 2];
    data[i] = m[0] * r + m[1] * g + m[2] * b + m[3];
    data[i + 1] = m[4] * r + m[5] * g + m[6] * b + m[7];
    data[i + 2] = m[8] * r + m[9] * g + m[10] * b + m[11];
  }
  context.putImageData(image, left, top);
}

export function rotatedSize(media, rotation) {
  return rotation % 180 ? { w: media.h, h: media.w } : { w: media.w, h: media.h };
}

export function getFrame(cropId, media, rotation) {
  const preset = CROP_RATIOS.find(item => item.id === cropId);
  const rotated = rotatedSize(media, rotation);
  const ratio = preset?.value || rotated.w / rotated.h || STAGE_W / STAGE_H;
  let w = STAGE_W;
  let h = w / ratio;
  if (h > STAGE_H) { h = STAGE_H; w = h * ratio; }
  return { x: (STAGE_W - w) / 2, y: (STAGE_H - h) / 2, w, h };
}

export function mediaScale(media, transform, frame) {
  const rotated = rotatedSize(media, transform.rotation);
  return Math.max(frame.w / rotated.w, frame.h / rotated.h) * transform.zoom;
}

export function clampTransform(transform, media, frame) {
  const rotated = rotatedSize(media, transform.rotation);
  const scale = mediaScale(media, transform, frame);
  const maxX = Math.max(0, (rotated.w * scale - frame.w) / 2);
  const maxY = Math.max(0, (rotated.h * scale - frame.h) / 2);
  const zoom = Math.min(5, Math.max(1, transform.zoom));
  return {
    ...transform,
    zoom,
    x: Math.min(maxX, Math.max(-maxX, transform.x)),
    y: Math.min(maxY, Math.max(-maxY, transform.y))
  };
}

export function isFullFrame(frame) {
  return Math.abs(frame.w - STAGE_W) < 1 && Math.abs(frame.h - STAGE_H) < 1;
}

let measureContext;
function textFont(size) {
  return `700 ${size}px Inter, system-ui, -apple-system, "Segoe UI", sans-serif`;
}

// Découpe le texte en lignes de 900 px maximum, pour un rendu identique à l'aperçu et à l'export.
export function layoutText(text, size) {
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  measureContext.font = textFont(size);
  const maxWidth = 900;
  const lines = [];
  String(text || '').split('\n').forEach(paragraph => {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); return; }
    let line = '';
    words.forEach(word => {
      const candidate = line ? `${line} ${word}` : word;
      if (measureContext.measureText(candidate).width <= maxWidth || !line) line = candidate;
      else { lines.push(line); line = word; }
    });
    lines.push(line);
  });
  const widths = lines.map(line => measureContext.measureText(line).width);
  return { lines, width: Math.max(0, ...widths), lineHeight: size * 1.25 };
}

export function contrastColor(color) {
  const hex = color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16); const g = parseInt(hex.slice(2, 4), 16); const b = parseInt(hex.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#ffffff';
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function drawTexts(context, texts) {
  texts.forEach(item => {
    const { lines, width, lineHeight } = layoutText(item.text, item.size);
    const height = lines.length * lineHeight;
    context.save();
    context.translate(item.x, item.y);
    context.font = textFont(item.size);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (item.style === 'box') {
      const padX = item.size * 0.45; const padY = item.size * 0.25;
      context.fillStyle = item.color;
      roundedRect(context, -width / 2 - padX, -height / 2 - padY, width + padX * 2, height + padY * 2, item.size * 0.3);
      context.fill();
      context.fillStyle = contrastColor(item.color);
    } else {
      context.fillStyle = item.color;
      context.shadowColor = 'rgba(0, 0, 0, .45)';
      context.shadowBlur = item.size * 0.25;
      context.shadowOffsetY = item.size * 0.04;
    }
    lines.forEach((line, index) => context.fillText(line, 0, -height / 2 + lineHeight * (index + 0.5)));
    context.restore();
  });
}

function drawStrokes(context, strokes) {
  strokes.forEach(stroke => {
    if (!stroke.points.length) return;
    context.save();
    context.strokeStyle = stroke.color;
    context.fillStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    if (stroke.points.length === 1) {
      const [x, y] = stroke.points[0];
      context.beginPath();
      context.arc(x, y, stroke.width / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.beginPath();
      stroke.points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.stroke();
    }
    context.restore();
  });
}

export function strokePath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]} l 0.01 0`;
  return points.map(([x, y], index) => `${index ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
}

// Dessine la scène complète (fond, média recadré et filtré, dessins, textes) dans un canvas.
export function drawScene(context, source, state, outputScale) {
  const { media, transform, cropId, filter, strokes, texts, blurBackground } = state;
  const frame = getFrame(cropId, media, transform.rotation);
  const scale = mediaScale(media, transform, frame);
  const canFilter = supportsCanvasFilter();
  context.save();
  context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  context.fillStyle = '#000';
  context.fillRect(0, 0, STAGE_W, STAGE_H);

  if (!isFullFrame(frame) && blurBackground) {
    const rotated = rotatedSize(media, transform.rotation);
    const coverScale = Math.max(STAGE_W / rotated.w, STAGE_H / rotated.h) * 1.15;
    context.save();
    if (canFilter) context.filter = 'blur(40px) brightness(0.55)';
    context.translate(STAGE_W / 2, STAGE_H / 2);
    context.rotate(transform.rotation * Math.PI / 180);
    context.drawImage(source, -media.w * coverScale / 2, -media.h * coverScale / 2, media.w * coverScale, media.h * coverScale);
    context.restore();
    if (!canFilter) {
      context.fillStyle = 'rgba(0, 0, 0, .6)';
      context.fillRect(0, 0, STAGE_W, STAGE_H);
    }
  }

  context.save();
  context.beginPath();
  context.rect(frame.x, frame.y, frame.w, frame.h);
  context.clip();
  context.translate(frame.x + frame.w / 2 + transform.x, frame.y + frame.h / 2 + transform.y);
  context.rotate(transform.rotation * Math.PI / 180);
  if (canFilter) context.filter = filterCss(filter);
  context.drawImage(source, -media.w * scale / 2, -media.h * scale / 2, media.w * scale, media.h * scale);
  context.restore();
  context.restore();

  if (!canFilter && filter !== 'none') {
    applyPixelFilter(context, frame.x * outputScale, frame.y * outputScale, frame.w * outputScale, frame.h * outputScale, filter);
  }

  context.save();
  context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
  drawStrokes(context, strokes);
  drawTexts(context, texts);
  context.restore();
}

export async function exportImage(source, state) {
  const canvas = document.createElement('canvas');
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  drawScene(canvas.getContext('2d'), source, state, 1);
  const blob = await new Promise((resolve, reject) => canvas.toBlob(result => (result ? resolve(result) : reject(new Error('Export impossible'))), 'image/jpeg', 0.9));
  return new File([blob], 'story.jpg', { type: 'image/jpeg' });
}

function pickRecorderType() {
  if (typeof MediaRecorder === 'undefined') return '';
  return ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type)) || '';
}

export function canExportVideo() {
  return Boolean(pickRecorderType()) && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
}

function waitFor(element, eventName, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => { cleanup(); reject(new Error(`Délai dépassé (${eventName})`)); }, timeout);
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('Lecture de la vidéo impossible')); };
    function cleanup() {
      window.clearTimeout(timer);
      element.removeEventListener(eventName, done);
      element.removeEventListener('error', fail);
    }
    element.addEventListener(eventName, done, { once: true });
    element.addEventListener('error', fail, { once: true });
  });
}

// Réencode la vidéo coupée et retouchée en 720×1280 (le résultat est identique à l'aperçu).
// audioContext doit être créé pendant le clic de l'utilisateur pour que le son soit autorisé.
export async function exportVideo(url, state, { start, end, muted, audioContext, onProgress }) {
  const mimeType = pickRecorderType();
  if (!mimeType) throw new Error('Enregistrement vidéo non pris en charge');
  const video = document.createElement('video');
  video.src = url;
  video.playsInline = true;
  video.preload = 'auto';
  video.muted = muted;
  const metadata = waitFor(video, 'loadedmetadata');
  video.load();
  await metadata;
  const seeked = waitFor(video, 'seeked');
  video.currentTime = start;
  await seeked;

  const outputScale = 720 / STAGE_W;
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const context = canvas.getContext('2d');
  drawScene(context, video, state, outputScale);
  const stream = canvas.captureStream(30);

  if (!muted && audioContext) {
    try {
      // resume() peut rester en attente sans geste de l'utilisateur : on ne bloque pas l'export.
      await Promise.race([audioContext.resume(), new Promise(resolve => window.setTimeout(resolve, 600))]);
      // Une piste son « suspendue » fausserait la durée de la vidéo : on ne l'ajoute que si l'audio tourne.
      if (audioContext.state === 'running') {
        const sourceNode = audioContext.createMediaElementSource(video);
        const destination = audioContext.createMediaStreamDestination();
        sourceNode.connect(destination);
        destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      }
    } catch (error) {
      console.info('Le son de la vidéo ne peut pas être conservé.', error);
    }
  }

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 });
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
  const stopped = new Promise(resolve => { recorder.onstop = resolve; });
  recorder.start(250);

  try {
    await video.play();
  } catch {
    video.muted = true;
    await video.play();
  }

  await new Promise(resolve => {
    let finished = false;
    const safety = window.setTimeout(finish, (end - start + 8) * 1000);
    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      video.removeEventListener('ended', finish);
      resolve();
    }
    video.addEventListener('ended', finish);
    const tick = () => {
      if (finished) return;
      drawScene(context, video, state, outputScale);
      onProgress?.(Math.min(1, Math.max(0, (video.currentTime - start) / (end - start))));
      if (video.currentTime >= end) { finish(); return; }
      if (document.hidden) window.setTimeout(tick, 33);
      else window.requestAnimationFrame(tick);
    };
    tick();
  });

  video.pause();
  recorder.stop();
  await stopped;
  stream.getTracks().forEach(track => track.stop());
  video.removeAttribute('src');
  video.load();

  const type = mimeType.split(';')[0];
  const blob = new Blob(chunks, { type });
  if (!blob.size) throw new Error('La vidéo préparée est vide');
  return new File([blob], `story.${type === 'video/mp4' ? 'mp4' : 'webm'}`, { type });
}

export function formatSeconds(value) {
  const seconds = Math.max(0, Math.round(value));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
