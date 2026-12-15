import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRotateLeft, faCamera, faCheck, faCropSimple, faFont, faImages, faPaintbrush, faPaperPlane,
  faRotateRight, faScissors, faTag, faTrash, faVolumeHigh, faVolumeXmark, faWandMagicSparkles, faXmark
} from '@fortawesome/free-solid-svg-icons';
import {
  CROP_RATIOS, MAX_VIDEO_SECONDS, STAGE_H, STAGE_W, STORY_EDITOR_FILTERS, TEXT_COLORS,
  canExportVideo, clampTransform, contrastColor, exportImage, exportVideo, filterCss, formatSeconds,
  getFrame, isFullFrame, layoutText, mediaScale, rotatedSize, strokePath
} from './storyMedia.js';

const IMAGE_LIMIT = 25 * 1024 * 1024;
const VIDEO_INPUT_LIMIT = 200 * 1024 * 1024;
const UPLOAD_LIMIT = 30 * 1024 * 1024;
const ORIGINAL_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const BRUSH_SIZES = [8, 16, 28];
const INITIAL_TRANSFORM = { zoom: 1, x: 0, y: 0, rotation: 0 };

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = url;
  });
}

function loadVideoInfo(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    const finish = () => resolve({ w: video.videoWidth, h: video.videoHeight, duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : MAX_VIDEO_SECONDS });
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration)) { finish(); return; }
      // Certaines vidéos (WebM enregistrés par un navigateur) n'annoncent pas leur durée :
      // on se place à la fin pour que le navigateur la calcule.
      const timer = window.setTimeout(finish, 4000);
      video.ondurationchange = () => {
        if (!Number.isFinite(video.duration)) return;
        window.clearTimeout(timer);
        video.ondurationchange = null;
        finish();
      };
      video.currentTime = 1e7;
    };
    video.onerror = () => reject(new Error('video'));
    video.src = url;
  });
}

export default function StoryComposer({ products, onPublish, onClose, busy = false }) {
  const [file, setFile] = useState(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [kind, setKind] = useState('');
  const [media, setMedia] = useState(null);
  const [duration, setDuration] = useState(0);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [transform, setTransform] = useState(INITIAL_TRANSFORM);
  const [cropId, setCropId] = useState('original');
  const [filter, setFilter] = useState('none');
  const [strokes, setStrokes] = useState([]);
  const [texts, setTexts] = useState([]);
  const [tool, setTool] = useState('');
  const [drawColor, setDrawColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(BRUSH_SIZES[1]);
  const [editingText, setEditingText] = useState(null);
  const [selectedTextId, setSelectedTextId] = useState('');
  const [draggingText, setDraggingText] = useState(false);
  const [overTrash, setOverTrash] = useState(false);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [soundOn, setSoundOn] = useState(true);
  const [caption, setCaption] = useState('');
  const [productId, setProductId] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [priceCurrency, setPriceCurrency] = useState('FC');
  const [exportProgress, setExportProgress] = useState(null);
  const [error, setError] = useState('');
  const [stageScale, setStageScale] = useState(0.3);

  const stageBoxRef = useRef(null);
  const stageRef = useRef(null);
  const imageRef = useRef(null);
  const previewVideoRef = useRef(null);
  const pointersRef = useRef(new Map());
  const gestureBaseRef = useRef(null);
  const drawingPointerRef = useRef(null);
  const textDragRef = useRef(null);
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const working = busy || exportProgress !== null;
  const frame = media ? getFrame(cropId, media, transform.rotation) : null;
  const scale = media && frame ? mediaScale(media, transform, frame) : 1;

  useEffect(() => () => { if (mediaUrl) URL.revokeObjectURL(mediaUrl); }, [mediaUrl]);

  useEffect(() => {
    const box = stageBoxRef.current;
    if (!box) return undefined;
    const update = () => {
      const width = box.clientWidth;
      const height = box.clientHeight;
      if (width && height) setStageScale(Math.min(width / STAGE_W, height / STAGE_H));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [media]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !media) return undefined;
    const onWheel = event => {
      event.preventDefault();
      if (tool === 'draw' || editingText) return;
      const current = transformRef.current;
      const nextFrame = getFrame(cropId, media, current.rotation);
      setTransform(clampTransform({ ...current, zoom: current.zoom * Math.exp(-event.deltaY * 0.0015) }, media, nextFrame));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [media, cropId, tool, editingText]);

  useEffect(() => {
    const onKey = event => {
      if (event.key !== 'Escape' || working) return;
      event.preventDefault();
      if (editingText) setEditingText(null);
      else if (tool) setTool('');
      else requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function resetEditor() {
    setTransform(INITIAL_TRANSFORM);
    setCropId('original');
    setFilter('none');
    setStrokes([]);
    setTexts([]);
    setTool('');
    setEditingText(null);
    setSelectedTextId('');
    setSoundOn(true);
  }

  function requestClose() {
    if (working) return;
    if (file && !window.confirm('Abandonner cette story ? Vos retouches seront perdues.')) return;
    onClose();
  }

  async function chooseFile(event) {
    const nextFile = event.target.files?.[0];
    event.target.value = '';
    if (!nextFile) return;
    setError('');
    const isImage = nextFile.type.startsWith('image/') && nextFile.type !== 'image/svg+xml';
    const isVideo = nextFile.type.startsWith('video/');
    if (!isImage && !isVideo) { setError('Choisissez une photo ou une vidéo.'); return; }
    if (isImage && nextFile.size > IMAGE_LIMIT) { setError('Cette photo dépasse 25 Mo.'); return; }
    if (isVideo && nextFile.size > VIDEO_INPUT_LIMIT) { setError('Cette vidéo dépasse 200 Mo.'); return; }
    if (isVideo && !canExportVideo() && (!ORIGINAL_VIDEO_TYPES.includes(nextFile.type) || nextFile.size > UPLOAD_LIMIT)) {
      setError('Sur cet appareil, choisissez une vidéo MP4, WebM ou MOV de moins de 30 Mo.');
      return;
    }
    const url = URL.createObjectURL(nextFile);
    let videoDuration = 0;
    setLoadingMedia(true);
    try {
      if (isImage) {
        const image = await loadImage(url);
        imageRef.current = image;
        setMedia({ w: image.naturalWidth, h: image.naturalHeight });
        setDuration(0);
      } else {
        const info = await loadVideoInfo(url);
        if (!info.w || !info.h) throw new Error('video');
        setMedia({ w: info.w, h: info.h });
        videoDuration = info.duration;
        setDuration(info.duration);
        setTrim({ start: 0, end: Math.min(info.duration, MAX_VIDEO_SECONDS) });
      }
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      resetEditor();
      setFile(nextFile);
      setKind(isImage ? 'image' : 'video');
      setMediaUrl(url);
      if (videoDuration > MAX_VIDEO_SECONDS) setTool('trim');
    } catch {
      URL.revokeObjectURL(url);
      setError(isImage
        ? 'Ce format de photo n’est pas lisible ici. Essayez une photo JPEG, PNG ou WebP.'
        : 'Cette vidéo ne peut pas être lue sur cet appareil. Essayez une vidéo MP4.');
    } finally {
      setLoadingMedia(false);
    }
  }

  function changeMedia() {
    if (working) return;
    if (file && !window.confirm('Remplacer ce média ? Vos retouches seront perdues.')) return;
    setFile(null);
    setMedia(null);
    setKind('');
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setMediaUrl('');
    resetEditor();
  }

  function toLogical(event) {
    const rect = stageRef.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / stageScale, y: (event.clientY - rect.top) / stageScale };
  }

  function resetGestureBase() {
    gestureBaseRef.current = { transform: transformRef.current, points: new Map(pointersRef.current) };
  }

  function onStagePointerDown(event) {
    if (!media || editingText || working) return;
    const point = toLogical(event);
    try { stageRef.current.setPointerCapture(event.pointerId); } catch { /* pointeur déjà relâché */ }
    if (tool === 'draw') {
      drawingPointerRef.current = event.pointerId;
      setStrokes(current => [...current, { color: drawColor, width: brushSize, points: [[point.x, point.y]] }]);
      return;
    }
    setSelectedTextId('');
    pointersRef.current.set(event.pointerId, point);
    resetGestureBase();
  }

  function onStagePointerMove(event) {
    if (!media) return;
    const point = toLogical(event);
    if (drawingPointerRef.current === event.pointerId) {
      setStrokes(current => {
        const last = current[current.length - 1];
        if (!last) return current;
        const previous = last.points[last.points.length - 1];
        if (previous && Math.hypot(previous[0] - point.x, previous[1] - point.y) < 3) return current;
        return [...current.slice(0, -1), { ...last, points: [...last.points, [point.x, point.y]] }];
      });
      return;
    }
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, point);
    const base = gestureBaseRef.current;
    if (!base) return;
    const ids = [...pointersRef.current.keys()];
    let next = base.transform;
    if (ids.length === 1) {
      const start = base.points.get(ids[0]);
      if (!start) return;
      next = { ...base.transform, x: base.transform.x + point.x - start.x, y: base.transform.y + point.y - start.y };
    } else {
      const [first, second] = ids;
      const a = pointersRef.current.get(first); const b = pointersRef.current.get(second);
      const startA = base.points.get(first); const startB = base.points.get(second);
      if (!startA || !startB) return;
      const startDistance = Math.hypot(startA.x - startB.x, startA.y - startB.y) || 1;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      next = {
        ...base.transform,
        zoom: base.transform.zoom * distance / startDistance,
        x: base.transform.x + (a.x + b.x) / 2 - (startA.x + startB.x) / 2,
        y: base.transform.y + (a.y + b.y) / 2 - (startA.y + startB.y) / 2
      };
    }
    setTransform(clampTransform(next, media, getFrame(cropId, media, next.rotation)));
  }

  function onStagePointerUp(event) {
    if (drawingPointerRef.current === event.pointerId) drawingPointerRef.current = null;
    if (pointersRef.current.delete(event.pointerId)) resetGestureBase();
  }

  function onTextPointerDown(event, item) {
    if (tool === 'draw' || working) return;
    event.stopPropagation();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointeur déjà relâché */ }
    textDragRef.current = { id: item.id, start: toLogical(event), origin: { x: item.x, y: item.y }, moved: false };
    setSelectedTextId(item.id);
  }

  function onTextPointerMove(event) {
    const drag = textDragRef.current;
    if (!drag) return;
    const point = toLogical(event);
    const dx = point.x - drag.start.x; const dy = point.y - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    setDraggingText(true);
    const x = Math.min(STAGE_W, Math.max(0, drag.origin.x + dx));
    const y = Math.min(STAGE_H, Math.max(0, drag.origin.y + dy));
    setTexts(current => current.map(item => (item.id === drag.id ? { ...item, x, y } : item)));
    setOverTrash(point.y > STAGE_H - 260 && Math.abs(point.x - STAGE_W / 2) < 200);
  }

  function onTextPointerUp() {
    const drag = textDragRef.current;
    textDragRef.current = null;
    if (!drag) return;
    if (overTrash) {
      setTexts(current => current.filter(item => item.id !== drag.id));
      setSelectedTextId('');
    } else if (!drag.moved) {
      const item = texts.find(text => text.id === drag.id);
      if (item) setEditingText({ ...item });
    }
    setDraggingText(false);
    setOverTrash(false);
  }

  function openNewText() {
    setTool('');
    setEditingText({ id: '', text: '', color: '#ffffff', style: 'plain', size: 80, x: STAGE_W / 2, y: STAGE_H * 0.45 });
  }

  function finishText() {
    const draft = editingText;
    setEditingText(null);
    if (!draft) return;
    const value = draft.text.trim();
    if (!value) {
      if (draft.id) setTexts(current => current.filter(item => item.id !== draft.id));
      return;
    }
    if (draft.id) setTexts(current => current.map(item => (item.id === draft.id ? { ...draft, text: value } : item)));
    else setTexts(current => [...current, { ...draft, text: value, id: crypto.randomUUID() }]);
  }

  function deleteSelectedText() {
    setTexts(current => current.filter(item => item.id !== selectedTextId));
    setSelectedTextId('');
  }

  function changeCrop(id) {
    setCropId(id);
    setTransform(current => ({ ...current, zoom: 1, x: 0, y: 0 }));
  }

  function rotate() {
    setTransform(current => ({ rotation: (current.rotation + 90) % 360, zoom: 1, x: 0, y: 0 }));
  }

  function setZoom(value) {
    setTransform(current => clampTransform({ ...current, zoom: value }, media, getFrame(cropId, media, current.rotation)));
  }

  function updateTrim(edge, value) {
    setTrim(current => {
      let { start, end } = current;
      if (edge === 'start') {
        start = Math.min(value, end - 1);
        if (end - start > MAX_VIDEO_SECONDS) end = start + MAX_VIDEO_SECONDS;
      } else {
        end = Math.max(value, start + 1);
        if (end - start > MAX_VIDEO_SECONDS) start = end - MAX_VIDEO_SECONDS;
      }
      start = Math.max(0, start);
      end = Math.min(duration, end);
      const video = previewVideoRef.current;
      if (video) video.currentTime = edge === 'start' ? start : Math.max(start, end - 1.5);
      return { start, end };
    });
  }

  function keepVideoInTrim(event) {
    const video = event.currentTarget;
    if (video.currentTime >= trim.end || video.currentTime < trim.start - 0.3) {
      video.currentTime = trim.start;
      if (video.paused) void video.play().catch(() => {});
    }
  }

  function startPreviewVideo(event) {
    const video = event.currentTarget;
    video.currentTime = trim.start;
    video.play().catch(() => {
      video.muted = true;
      void video.play().catch(() => {});
    });
  }

  function chooseProduct(event) {
    const nextId = event.target.value;
    const product = products.find(item => item.id === nextId);
    setProductId(nextId);
    if (product) {
      setPriceAmount(String(product.price || ''));
      setPriceCurrency('FC');
    }
  }

  async function send() {
    if (!media || working) return;
    setError('');
    setTool('');
    setSelectedTextId('');
    const price = priceAmount === '' ? null : Number(priceAmount);
    if (price != null && (!Number.isFinite(price) || price < 0)) {
      setError('Le prix indiqué n’est pas valide.');
      setTool('details');
      return;
    }
    const state = { media, transform, cropId, filter, strokes, texts, blurBackground: kind === 'image' };
    let audioContext = null;
    if (kind === 'video' && soundOn && canExportVideo()) {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioContext = AudioContextClass ? new AudioContextClass() : null;
      } catch {
        audioContext = null;
      }
    }
    let output = null;
    setExportProgress(0);
    try {
      if (kind === 'image') output = await exportImage(imageRef.current, state);
      else if (canExportVideo()) {
        output = await exportVideo(mediaUrl, state, { start: trim.start, end: trim.end, muted: !soundOn, audioContext, onProgress: setExportProgress });
      }
    } catch (exportError) {
      console.error('Préparation de la story impossible.', exportError);
      output = null;
    } finally {
      void audioContext?.close?.().catch(() => {});
      setExportProgress(null);
    }
    if (!output && kind === 'video' && ORIGINAL_VIDEO_TYPES.includes(file.type) && file.size <= UPLOAD_LIMIT) {
      output = file;
      setError('Les retouches vidéo ne sont pas prises en charge sur cet appareil : la vidéo d’origine sera publiée.');
    }
    if (!output) {
      setError('Impossible de préparer ce média. Réessayez ou choisissez un autre fichier.');
      return;
    }
    if (output.size > (output.type.startsWith('video/') ? UPLOAD_LIMIT : 8 * 1024 * 1024)) {
      setError(kind === 'video' ? 'La vidéo préparée dépasse 30 Mo. Raccourcissez-la avec l’outil Couper.' : 'La photo préparée est trop lourde.');
      return;
    }
    await onPublish({
      file: output,
      text: caption.trim(),
      productId,
      priceAmount: price,
      priceCurrency,
      filter: 'none',
      scale: 1,
      positionX: 50,
      positionY: 50
    });
  }

  const selectedProduct = products.find(item => item.id === productId);
  const pricePreview = priceAmount !== '' && Number.isFinite(Number(priceAmount))
    ? `${priceCurrency === 'USD' ? '$' : ''}${Number(priceAmount).toLocaleString('fr-FR')}${priceCurrency === 'FC' ? ' FC' : ''}`
    : '';

  function renderMediaLayer() {
    if (!media || !frame) return null;
    const rotated = rotatedSize(media, transform.rotation);
    const backgroundScale = Math.max(STAGE_W / rotated.w, STAGE_H / rotated.h) * 1.15;
    const mediaStyle = {
      left: frame.w / 2 + transform.x,
      top: frame.h / 2 + transform.y,
      width: media.w * scale,
      height: media.h * scale,
      transform: `translate(-50%, -50%) rotate(${transform.rotation}deg)`,
      filter: filterCss(filter)
    };
    return <>
      {kind === 'image' && !isFullFrame(frame) && <img className="se-media se-media-background" src={mediaUrl} alt="" draggable="false" style={{
        left: STAGE_W / 2, top: STAGE_H / 2, width: media.w * backgroundScale, height: media.h * backgroundScale,
        transform: `translate(-50%, -50%) rotate(${transform.rotation}deg)`
      }} />}
      <div className="se-frame" style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}>
        {kind === 'image'
          ? <img className="se-media" src={mediaUrl} alt="Aperçu de la story" draggable="false" style={mediaStyle} />
          : <video ref={previewVideoRef} className="se-media" src={mediaUrl} style={mediaStyle} muted={!soundOn} playsInline autoPlay preload="auto" onLoadedData={startPreviewVideo} onTimeUpdate={keepVideoInTrim} onEnded={event => { event.currentTarget.currentTime = trim.start; void event.currentTarget.play().catch(() => {}); }} aria-label="Aperçu de la vidéo" />}
      </div>
      {tool === 'crop' && <div className="se-crop-guide" style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}><i /><i /><i /><i /></div>}
      <svg className="se-drawing" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} aria-hidden="true">
        {strokes.map((stroke, index) => <path key={index} d={strokePath(stroke.points)} stroke={stroke.color} strokeWidth={stroke.width} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      {texts.map(item => {
        if (editingText?.id === item.id) return null;
        const { lines, lineHeight } = layoutText(item.text, item.size);
        const boxed = item.style === 'box';
        return <div
          key={item.id}
          className={`se-text${selectedTextId === item.id ? ' selected' : ''}${boxed ? ' boxed' : ''}`}
          style={{
            left: item.x, top: item.y, fontSize: item.size, lineHeight: `${lineHeight}px`,
            color: boxed ? contrastColor(item.color) : item.color,
            background: boxed ? item.color : 'transparent',
            padding: boxed ? `${item.size * 0.25}px ${item.size * 0.45}px` : 0,
            borderRadius: item.size * 0.3,
            pointerEvents: tool === 'draw' ? 'none' : 'auto'
          }}
          onPointerDown={event => onTextPointerDown(event, item)}
          onPointerMove={onTextPointerMove}
          onPointerUp={onTextPointerUp}
          onPointerCancel={onTextPointerUp}
        >{lines.map((line, index) => <span key={index}>{line || ' '}</span>)}</div>;
      })}
    </>;
  }

  function renderToolPanel() {
    if (tool === 'crop') {
      return <div className="se-panel">
        <div className="se-chips" role="group" aria-label="Format">
          {CROP_RATIOS.map(item => <button type="button" key={item.id} className={cropId === item.id ? 'active' : ''} onClick={() => changeCrop(item.id)}>{item.label}</button>)}
        </div>
        <div className="se-panel-row">
          <button className="se-round" type="button" onClick={rotate} aria-label="Pivoter de 90°" title="Pivoter"><FontAwesomeIcon icon={faRotateRight} /></button>
          <label className="se-slider">Zoom<input type="range" min="1" max="5" step="0.01" value={transform.zoom} onChange={event => setZoom(Number(event.target.value))} /></label>
          <button className="se-text-button" type="button" onClick={() => setTransform(current => ({ ...current, zoom: 1, x: 0, y: 0 }))}>Réinitialiser</button>
        </div>
        <p className="se-hint">Glissez pour déplacer, pincez ou utilisez la molette pour zoomer.</p>
      </div>;
    }
    if (tool === 'filter') {
      return <div className="se-panel">
        <div className="se-filters" role="group" aria-label="Filtres">
          {STORY_EDITOR_FILTERS.map(item => <button type="button" key={item.id} className={filter === item.id ? 'active' : ''} onClick={() => setFilter(item.id)}>
            {kind === 'image'
              ? <img src={mediaUrl} alt="" style={{ filter: filterCss(item.id) }} />
              : <span className="se-filter-swatch" style={{ filter: filterCss(item.id) }} />}
            <small>{item.label}</small>
          </button>)}
        </div>
      </div>;
    }
    if (tool === 'draw') {
      return <div className="se-panel">
        <div className="se-colors" role="group" aria-label="Couleur du pinceau">
          {TEXT_COLORS.map(color => <button type="button" key={color} className={drawColor === color ? 'active' : ''} style={{ background: color }} aria-label={`Couleur ${color}`} onClick={() => setDrawColor(color)} />)}
        </div>
        <div className="se-panel-row">
          <div className="se-chips" role="group" aria-label="Épaisseur">
            {BRUSH_SIZES.map((size, index) => <button type="button" key={size} className={brushSize === size ? 'active' : ''} onClick={() => setBrushSize(size)}>{['Fin', 'Moyen', 'Épais'][index]}</button>)}
          </div>
          <button className="se-round" type="button" onClick={() => setStrokes(current => current.slice(0, -1))} disabled={!strokes.length} aria-label="Annuler le dernier trait" title="Annuler"><FontAwesomeIcon icon={faArrowRotateLeft} /></button>
          <button className="se-text-button" type="button" onClick={() => setStrokes([])} disabled={!strokes.length}>Tout effacer</button>
        </div>
        <p className="se-hint">Dessinez directement sur la story avec votre doigt ou la souris.</p>
      </div>;
    }
    if (tool === 'trim' && kind === 'video') {
      const startPercent = duration ? trim.start / duration * 100 : 0;
      const endPercent = duration ? trim.end / duration * 100 : 100;
      return <div className="se-panel">
        <div className="se-trim">
          <div className="se-trim-track"><span style={{ left: `${startPercent}%`, width: `${endPercent - startPercent}%` }} /></div>
          <input type="range" min="0" max={duration} step="0.1" value={trim.start} onChange={event => updateTrim('start', Number(event.target.value))} aria-label="Début de la vidéo" />
          <input type="range" min="0" max={duration} step="0.1" value={trim.end} onChange={event => updateTrim('end', Number(event.target.value))} aria-label="Fin de la vidéo" />
        </div>
        <div className="se-trim-labels"><span>{formatSeconds(trim.start)}</span><strong>{Math.round(trim.end - trim.start)} s sélectionnées</strong><span>{formatSeconds(trim.end)}</span></div>
        <p className="se-hint">Une story vidéo dure au maximum {MAX_VIDEO_SECONDS} secondes.</p>
      </div>;
    }
    if (tool === 'details') {
      return <div className="se-panel se-details">
        <label>Produit associé
          <select value={productId} onChange={chooseProduct}><option value="">Aucun produit</option>{products.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select>
        </label>
        <div className="se-panel-row">
          <label>Prix (facultatif)<input type="number" min="0" step="0.01" inputMode="decimal" value={priceAmount} onChange={event => setPriceAmount(event.target.value)} placeholder="Ex. 25000" /></label>
          <label>Devise<select value={priceCurrency} onChange={event => setPriceCurrency(event.target.value)}><option value="FC">FC</option><option value="USD">$ USD</option></select></label>
        </div>
      </div>;
    }
    return null;
  }

  const tools = [
    { id: 'crop', label: 'Rogner', icon: faCropSimple },
    { id: 'filter', label: 'Filtres', icon: faWandMagicSparkles },
    { id: 'text', label: 'Texte', icon: faFont },
    { id: 'draw', label: 'Dessin', icon: faPaintbrush },
    ...(kind === 'video' ? [{ id: 'trim', label: 'Couper', icon: faScissors }] : [])
  ];

  return <div className="se-root" role="dialog" aria-modal="true" aria-label="Nouvelle story">
    {!media
      ? <div className="se-picker">
        <header className="se-topbar">
          <button className="se-icon" type="button" onClick={requestClose} aria-label="Fermer"><FontAwesomeIcon icon={faXmark} /></button>
          <strong>Nouvelle story</strong>
          <span />
        </header>
        <div className="se-picker-body">
          <span className="se-picker-icon"><FontAwesomeIcon icon={faCamera} /></span>
          <h2>Partagez une nouveauté</h2>
          <p>Choisissez une photo ou une vidéo. Vous pourrez la rogner, ajouter du texte, dessiner et appliquer un filtre avant de publier.</p>
          <div className="se-picker-actions">
            <label className="se-picker-button primary"><FontAwesomeIcon icon={faImages} /> Galerie<input type="file" accept="image/*,video/*" onChange={chooseFile} disabled={loadingMedia} /></label>
            <label className="se-picker-button"><FontAwesomeIcon icon={faCamera} /> Appareil photo<input type="file" accept="image/*,video/*" capture="environment" onChange={chooseFile} disabled={loadingMedia} /></label>
          </div>
          {loadingMedia && <p className="se-picker-status" role="status">Ouverture du média…</p>}
          {error && <p className="se-error" role="alert">{error}</p>}
          <small>Photos jusqu’à 25 Mo · vidéos raccourcies à {MAX_VIDEO_SECONDS} secondes · visible 24 heures</small>
        </div>
      </div>
      : <div className="se-editor">
        <header className="se-topbar">
          <button className="se-icon" type="button" onClick={requestClose} aria-label="Fermer" disabled={working}><FontAwesomeIcon icon={faXmark} /></button>
          <div className="se-tools" role="toolbar" aria-label="Outils de retouche">
            {tools.map(item => <button type="button" key={item.id} className={`se-icon${tool === item.id ? ' active' : ''}`} aria-pressed={tool === item.id} aria-label={item.label} title={item.label} disabled={working}
              onClick={() => (item.id === 'text' ? openNewText() : setTool(current => (current === item.id ? '' : item.id)))}><FontAwesomeIcon icon={item.icon} /><small>{item.label}</small></button>)}
            {kind === 'video' && <button type="button" className={`se-icon${soundOn ? '' : ' active'}`} aria-pressed={!soundOn} aria-label={soundOn ? 'Couper le son' : 'Activer le son'} title={soundOn ? 'Son activé' : 'Son coupé'} disabled={working} onClick={() => setSoundOn(value => !value)}><FontAwesomeIcon icon={soundOn ? faVolumeHigh : faVolumeXmark} /><small>Son</small></button>}
          </div>
          <button className="se-icon" type="button" onClick={changeMedia} disabled={working} aria-label="Changer de média" title="Changer de média"><FontAwesomeIcon icon={faImages} /></button>
        </header>

        <div className="se-stage-box" ref={stageBoxRef}>
          <div
            className={`se-stage${tool === 'draw' ? ' drawing' : ''}`}
            ref={stageRef}
            style={{ width: STAGE_W * stageScale, height: STAGE_H * stageScale }}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onPointerCancel={onStagePointerUp}
          >
            <div className="se-canvas" style={{ transform: `scale(${stageScale})` }}>{renderMediaLayer()}</div>
            {(caption || pricePreview) && !editingText && <div className="se-overlay-info">
              {caption && <p>{caption}</p>}
              {pricePreview && <span>{pricePreview}{selectedProduct ? ` · ${selectedProduct.name}` : ''}</span>}
            </div>}
            {draggingText && <div className={`se-trash${overTrash ? ' over' : ''}`}><FontAwesomeIcon icon={faTrash} /></div>}
            {selectedTextId && !draggingText && !editingText && <button className="se-delete-text" type="button" onPointerDown={event => event.stopPropagation()} onClick={deleteSelectedText}><FontAwesomeIcon icon={faTrash} /> Supprimer le texte</button>}
            {editingText && <div className="se-text-editor" onPointerDown={event => event.stopPropagation()}>
              <div className="se-text-editor-bar">
                <button type="button" className="se-text-style" onClick={() => setEditingText(current => ({ ...current, style: current.style === 'box' ? 'plain' : 'box' }))} aria-label="Changer le style du texte" title="Fond du texte">
                  <span className={editingText.style === 'box' ? 'boxed' : ''}>A</span>
                </button>
                <input type="range" min="40" max="160" value={editingText.size} onChange={event => setEditingText(current => ({ ...current, size: Number(event.target.value) }))} aria-label="Taille du texte" />
                <button type="button" className="se-done" onClick={finishText}><FontAwesomeIcon icon={faCheck} /> OK</button>
              </div>
              <textarea
                autoFocus
                maxLength="160"
                value={editingText.text}
                placeholder="Écrivez…"
                onChange={event => setEditingText(current => ({ ...current, text: event.target.value }))}
                style={{
                  fontSize: Math.max(18, editingText.size * stageScale),
                  color: editingText.style === 'box' ? contrastColor(editingText.color) : editingText.color,
                  background: editingText.style === 'box' ? editingText.color : 'transparent'
                }}
              />
              <div className="se-colors" role="group" aria-label="Couleur du texte">
                {TEXT_COLORS.map(color => <button type="button" key={color} className={editingText.color === color ? 'active' : ''} style={{ background: color }} aria-label={`Couleur ${color}`} onClick={() => setEditingText(current => ({ ...current, color }))} />)}
              </div>
            </div>}
            {working && <div className="se-working" role="status">
              <span className="se-spinner" />
              <strong>{exportProgress !== null ? (kind === 'video' ? `Préparation de la vidéo… ${Math.round(exportProgress * 100)} %` : 'Préparation de la photo…') : 'Publication en cours…'}</strong>
              {exportProgress !== null && kind === 'video' && <small>Gardez cette page ouverte.</small>}
            </div>}
          </div>
        </div>

        <footer className="se-bottom">
          {renderToolPanel()}
          {error && <p className="se-error" role="alert">{error}</p>}
          <div className="se-send-row">
            <button className={`se-icon${tool === 'details' || productId || pricePreview ? ' active' : ''}`} type="button" onClick={() => setTool(current => (current === 'details' ? '' : 'details'))} aria-label="Produit et prix" title="Produit et prix" disabled={working}><FontAwesomeIcon icon={faTag} /></button>
            <input className="se-caption" type="text" maxLength="120" value={caption} onChange={event => setCaption(event.target.value)} placeholder="Ajouter une légende…" disabled={working} />
            <button className="se-send" type="button" onClick={() => void send()} disabled={working} aria-label="Publier la story"><FontAwesomeIcon icon={faPaperPlane} /></button>
          </div>
        </footer>
      </div>}
  </div>;
}
