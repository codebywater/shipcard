/* ShipCard — local-first project announcement editor. No network calls. */
(function () {
  'use strict';

  const FORMATS = Object.freeze({ square: { width: 1080, height: 1080 }, wide: { width: 1200, height: 630 } });
  const THEMES = Object.freeze({
    ocean: { bg: '#101a35', bg2: '#233a63', fg: '#f1f5ff', muted: '#bccce8', accent: '#a3caff', line: '#57769f', type: 'ocean' },
    terminal: { bg: '#10251e', bg2: '#19392d', fg: '#eaf7eb', muted: '#b2cbbb', accent: '#a7e6a3', line: '#4d7b60', type: 'terminal' },
    paper: { bg: '#f1eee9', bg2: '#dce4db', fg: '#26332d', muted: '#4c6258', accent: '#a64835', line: '#acb9ae', type: 'paper' }
  });
  const STATUS = Object.freeze({
    ru: { release: 'Релиз', building: 'В разработке', 'open-source': 'Открытый код', update: 'Обновление' },
    en: { release: 'Release', building: 'In development', 'open-source': 'Open source', update: 'Update' }
  });
  const SAMPLE = Object.freeze({ title: 'ShipCard', description: 'Карточки релизов и готовые тексты анонсов для разработчиков. Без аккаунта, сервера и лишних действий.', tags: 'JavaScript, Canvas, Local-first', url: '', version: 'v0.1.0', status: 'open-source', language: 'ru', theme: 'ocean', format: 'square' });
  const LIMITS = Object.freeze({ title: 60, description: 180, tags: 90, url: 220, version: 18 });
  const STORAGE_KEY = 'shipcard:draft:v1';
  const textFields = Object.keys(LIMITS);
  const segments = (s) => typeof Intl !== 'undefined' && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), x => x.segment) : Array.from(s);
  const truncate = (s, n) => segments(s).slice(0, n).join('');
  const normalizedText = (value, limit) => truncate(typeof value === 'string' ? value.trim() : '', limit);
  const own = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);

  function safeUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return '';
    try {
      const url = new URL(value.trim());
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return '';
      return url.href;
    } catch { return ''; }
  }

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {};
    const state = {};
    for (const field of textFields) state[field] = normalizedText(source[field], LIMITS[field]);
    state.theme = own(THEMES, source.theme) ? source.theme : 'ocean';
    state.format = own(FORMATS, source.format) ? source.format : 'square';
    state.language = own(STATUS, source.language) ? source.language : 'ru';
    state.status = own(STATUS[state.language], source.status) ? source.status : 'release';
    return state;
  }
  function splitTags(tags) {
    return [...new Set(tags.split(/[,;\n]+/).map(x => truncate(x.trim(), 24)).filter(Boolean))].slice(0, 5);
  }
  function createPost(input) {
    const s = normalize(input);
    const title = s.title || (s.language === 'en' ? 'Untitled project' : 'Новый проект');
    const caption = `${STATUS[s.language][s.status]}: ${title}${s.version ? ' ' + s.version : ''}`;
    const tags = splitTags(s.tags);
    const link = safeUrl(s.url);
    return [caption, s.description, tags.length ? `${s.language === 'en' ? 'Stack' : 'Стек'}: ${tags.join(' · ')}` : '', link ? `${s.language === 'en' ? 'Project' : 'Проект'}: ${link}` : ''].filter(Boolean).join('\n\n');
  }
  function filename(input) {
    const s = normalize(input);
    let slug = s.title.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    slug = truncate(slug, 50).replace(/-+$/g, '');
    if (!slug || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(slug)) slug = 'shipcard';
    return `${slug}-${s.format}.png`;
  }

  // Greedy wrapping with hard breaks for long words, preserving emoji graphemes.
  function wrapLines(ctx, text, maxWidth, maxLines) {
    if (!text || maxLines < 1 || maxWidth <= 0) return [];
    const lines = [];
    const fits = s => ctx.measureText(s).width <= maxWidth;
    for (const paragraph of String(text).split('\n')) {
      const words = paragraph.trim().split(/\s+/).filter(Boolean);
      let line = '';
      if (!words.length) { lines.push(''); continue; }
      for (const word of words) {
        if (line && fits(`${line} ${word}`)) { line += ` ${word}`; continue; }
        if (line) { lines.push(line); line = ''; }
        if (fits(word)) { line = word; continue; }
        for (const char of segments(word)) {
          if (line && !fits(line + char)) { lines.push(line); line = ''; }
          line += char;
        }
      }
      if (line) lines.push(line);
    }
    if (lines.length <= maxLines) return lines;
    const clipped = lines.slice(0, maxLines);
    let last = segments(clipped[clipped.length - 1]);
    while (last.length && !fits(last.join('') + '…')) last.pop();
    clipped[clipped.length - 1] = last.join('').trimEnd() + '…';
    return clipped;
  }

  function fitText(ctx, text, width, maxLines, maxSize, minSize, fontPrefix, fontFamily) {
    for (let size = maxSize; size >= minSize; size -= 2) {
      ctx.font = `${fontPrefix} ${size}px ${fontFamily}`;
      const lines = wrapLines(ctx, text, width, maxLines);
      if (!lines.at(-1)?.endsWith('…') || size <= minSize + 1) return { size, lines };
    }
    return { size: minSize, lines: [] };
  }
  const sans = 'Arial, Helvetica, sans-serif';
  const mono = 'Menlo, Monaco, Consolas, monospace';
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, Math.min(r, w/2, h/2));
    else { ctx.rect(x, y, w, h); }
  }
  function labelPill(ctx, x, y, value, theme, scale = 1) {
    ctx.font = `600 ${Math.round(22 * scale)}px ${mono}`;
    const width = ctx.measureText(value).width + 34 * scale;
    const height = 41 * scale;
    ctx.fillStyle = theme.accent;
    roundRect(ctx, x, y, width, height, 6 * scale); ctx.fill();
    ctx.fillStyle = theme.bg;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x + 17 * scale, y + height / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    return width;
  }
  function background(ctx, t, w, h, wide) {
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, t.bg); gradient.addColorStop(1, t.bg2);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
    ctx.save();
    if (t.type === 'ocean') {
      // A restrained contour motif: a visual metaphor for shipping a project.
      ctx.strokeStyle = t.line;
      ctx.lineWidth = 1.65;
      ctx.globalAlpha = .36;
      const originX = w * .84, originY = h * .11;
      for (let i = 0; i < 13; i++) {
        const offset = i * (wide ? 23 : 27);
        ctx.beginPath();
        ctx.moveTo(originX - offset * 1.15, -90);
        ctx.bezierCurveTo(originX - 160 - offset * .65, originY + 45 + offset * .4, w * .91 + offset * .1, originY + 80 + offset * .66, w + 110, h * .42 + offset * .58);
        ctx.stroke();
      }
    } else if (t.type === 'terminal') {
      ctx.strokeStyle = t.line; ctx.lineWidth = 1; ctx.globalAlpha = .21;
      for (let x = w * .62; x <= w + 32; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(w * .62, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = .42; ctx.font = `500 ${wide ? 132 : 155}px ${mono}`; ctx.fillStyle = t.line; ctx.textAlign = 'right'; ctx.fillText('>_', w - 76, wide ? 172 : 226); ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = t.accent; ctx.globalAlpha = .10;
      ctx.beginPath(); ctx.arc(w * .95, h * .08, wide ? 245 : 330, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = t.accent; ctx.lineWidth = 1.5; ctx.globalAlpha = .28;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(w * .95, h * .08, (wide ? 208 : 290) - 25 * i, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.restore();
    ctx.strokeStyle = t.line; ctx.globalAlpha = .52; ctx.lineWidth = 1;
    ctx.strokeRect(34, 34, w - 68, h - 68); ctx.globalAlpha = 1;
  }
  function renderCanvas(canvas, input) {
    const s = normalize(input), t = THEMES[s.theme], { width: w, height: h } = FORMATS[s.format], wide = s.format === 'wide';
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    background(ctx, t, w, h, wide);
    const pad = wide ? 76 : 80;
    const contentWidth = w - pad * 2;
    ctx.textBaseline = 'alphabetic';
    const status = STATUS[s.language][s.status];
    const pillW = labelPill(ctx, pad, wide ? 68 : 82, status, t, wide ? .85 : 1);
    if (s.version) {
      ctx.fillStyle = t.muted; ctx.font = `500 ${wide ? 19 : 23}px ${mono}`; ctx.textBaseline = 'middle';
      ctx.fillText(s.version, pad + pillW + 22, wide ? 85.5 : 103, Math.max(50, contentWidth - pillW - 25)); ctx.textBaseline = 'alphabetic';
    }
    const title = s.title || (s.language === 'en' ? 'Your project' : 'Твой проект');
    const titleFont = t.type === 'paper' ? 'Georgia, Times New Roman, serif' : sans;
    const titleWidth = wide ? contentWidth * .90 : contentWidth * .94;
    const titleFit = fitText(ctx, title, titleWidth, 2, wide ? 94 : 120, wide ? 52 : 70, '700', titleFont);
    ctx.fillStyle = t.fg; ctx.font = `700 ${titleFit.size}px ${titleFont}`;
    const titleY = wide ? 215 : 310;
    const titleLine = titleFit.size * 1.07;
    titleFit.lines.forEach((line, i) => ctx.fillText(line, pad, titleY + i * titleLine));
    const desc = s.description || (s.language === 'en' ? 'Add a short description of your project.' : 'Добавь короткое описание своего проекта.');
    const descriptionY = titleY + (titleFit.lines.length - 1) * titleLine + (wide ? 58 : 76);
    const tagY = wide ? h - 150 : h - 232;
    const descSize = wide ? 28 : 35;
    const descLineHeight = wide ? 37 : 47;
    const maxDescLines = Math.max(1, Math.min(wide ? 3 : 4, Math.floor((tagY - descriptionY - 5) / descLineHeight) + 1));
    ctx.font = `400 ${descSize}px ${sans}`; ctx.fillStyle = t.muted;
    wrapLines(ctx, desc, contentWidth * (wide ? .85 : .90), maxDescLines).forEach((line, i) => ctx.fillText(line, pad, descriptionY + i * descLineHeight));
    const tags = splitTags(s.tags);
    let x = pad, y = tagY;
    const tagSize = wide ? 19 : 23, tagHeight = wide ? 36 : 42;
    ctx.font = `500 ${tagSize}px ${mono}`;
    for (const item of tags) {
      const tagText = wrapLines(ctx, item, contentWidth - 28, 1)[0] || '';
      const tw = ctx.measureText(tagText).width + 28;
      if (x + tw > w - pad) { x = pad; y += tagHeight + 10; }
      if (y + tagHeight > h - 91) break;
      ctx.strokeStyle = t.line; ctx.lineWidth = 1.5; roundRect(ctx, x, y, tw, tagHeight, 5); ctx.stroke();
      ctx.textBaseline = 'middle'; ctx.fillStyle = t.fg; ctx.fillText(tagText, x + 14, y + tagHeight / 2 + 1); ctx.textBaseline = 'alphabetic';
      x += tw + 10;
    }
    const footerY = h - (wide ? 82 : 103);
    ctx.strokeStyle = t.line; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.moveTo(pad, footerY); ctx.lineTo(w - pad, footerY); ctx.stroke();
    const link = safeUrl(s.url);
    const displayUrl = link ? link.replace(/^https?:\/\//, '').replace(/\/$/, '') : (s.language === 'en' ? 'Project announcement' : 'Анонс проекта');
    ctx.fillStyle = t.muted; ctx.font = `500 ${wide ? 18 : 23}px ${mono}`;
    const footerText = wrapLines(ctx, displayUrl, contentWidth - 150, 1)[0] || '';
    ctx.fillText(footerText, pad, h - (wide ? 52 : 66));
    ctx.fillStyle = t.accent; ctx.font = `700 ${wide ? 18 : 23}px ${sans}`; ctx.textAlign = 'right';
    ctx.fillText('ShipCard', w - pad, h - (wide ? 52 : 66)); ctx.textAlign = 'left';
    return true;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalize, createPost, safeUrl, filename, FORMATS, THEMES, wrapLines, renderCanvas };
  }
  if (typeof document === 'undefined') return;

  const $ = id => document.getElementById(id);
  const editor = $('editor'), canvas = $('preview'), feedback = $('feedback');
  if (!editor || !canvas || !feedback) return;
  let state = normalize(SAMPLE);
  try { const saved = localStorage.getItem(STORAGE_KEY); if (saved) state = normalize(JSON.parse(saved)); } catch { /* storage may be disabled */ }
  let noteTimer;
  function notice(message, kind = 'success') {
    window.clearTimeout(noteTimer);
    feedback.textContent = message;
    feedback.dataset.kind = kind;
    noteTimer = window.setTimeout(() => { feedback.textContent = ''; delete feedback.dataset.kind; }, 5500);
  }
  function fillInputs() {
    for (const key of [...textFields, 'status', 'language']) if ($(key)) $(key).value = state[key];
  }
  function sync() {
    const link = $('url');
    const invalid = !!state.url && !safeUrl(state.url);
    if (link) {
      link.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      link.setCustomValidity(invalid ? 'Укажи полный URL с http:// или https://' : '');
    }
    const linkError = $('url-error');
    if (linkError) linkError.textContent = invalid ? 'Укажи полный URL: https://… (ссылка пока не попадёт в анонс).' : '';
    document.querySelectorAll('[data-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.theme === state.theme)));
    document.querySelectorAll('[data-format]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.format === state.format)));
    const size = FORMATS[state.format];
    if ($('dimensions')) $('dimensions').textContent = `${size.width} × ${size.height} px`;
    if ($('char-count')) $('char-count').textContent = `${segments(state.description).length}/${LIMITS.description}`;
    renderCanvas(canvas, state);
    canvas.setAttribute('aria-label', `${STATUS[state.language][state.status]}: ${state.title || 'Новый проект'}. ${state.description}`);
    if ($('post')) $('post').value = createPost(state);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* still works without storage */ }
  }
  function onInput(event) {
    const key = event.target.id;
    if (![...textFields, 'status', 'language'].includes(key)) return;
    state = normalize({ ...state, [key]: event.target.value });
    sync();
  }
  for (const key of textFields) if ($(key)) $(key).maxLength = LIMITS[key];
  editor.addEventListener('input', onInput);
  editor.addEventListener('change', onInput);
  $('language')?.addEventListener('change', onInput);
  editor.addEventListener('submit', event => event.preventDefault());
  document.querySelectorAll('[data-theme]').forEach(button => button.addEventListener('click', () => { state = normalize({ ...state, theme: button.dataset.theme }); sync(); }));
  document.querySelectorAll('[data-format]').forEach(button => button.addEventListener('click', () => { state = normalize({ ...state, format: button.dataset.format }); sync(); }));
  $('sample')?.addEventListener('click', () => { state = normalize(SAMPLE); fillInputs(); sync(); notice('Пример загружен.'); });
  $('reset')?.addEventListener('click', () => { state = normalize({ theme: state.theme, format: state.format, language: state.language, status: state.status }); fillInputs(); sync(); $('title')?.focus(); notice('Поля очищены.'); });
  $('download')?.addEventListener('click', () => {
    if (!state.title) { $('title')?.focus(); notice('Сначала введи название проекта.', 'error'); return; }
    $('download').disabled = true;
    const fail = () => { $('download').disabled = false; notice('Не удалось создать PNG. Попробуй обновить страницу.', 'error'); };
    try {
      canvas.toBlob(blob => {
        if (!blob) { fail(); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = filename(state); document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        $('download').disabled = false;
        notice('PNG готов.');
      }, 'image/png');
    } catch { fail(); }
  });
  $('copy')?.addEventListener('click', async () => {
    const post = $('post');
    if (!state.title) { $('title')?.focus(); notice('Сначала введи название проекта.', 'error'); return; }
    try { if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable'); await navigator.clipboard.writeText(post.value); notice('Текст скопирован.'); }
    catch {
      post.focus(); post.select();
      let copied = false; try { copied = document.execCommand('copy'); } catch { /* command denied */ }
      notice(copied ? 'Текст скопирован.' : 'Текст выделен — скопируй его через Ctrl+C или ⌘C.', copied ? 'success' : 'error');
    }
  });
  fillInputs(); sync();
})();
