'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalize,
  createPost,
  safeUrl,
  filename,
  FORMATS,
  THEMES,
  wrapLines,
} = require('../app.js');

const fields = ['title', 'description', 'tags', 'url', 'version'];

function state(overrides = {}) {
  return normalize({
    title: 'ShipCard',
    description: 'Create beautiful project launch cards.',
    tags: 'JavaScript, Canvas, CSS',
    url: 'https://github.com/example/shipcard',
    version: 'v1.0',
    ...overrides,
  });
}

// A deterministic Canvas-like context makes wrapping tests independent of fonts,
// graphics drivers and browser installations.
const fakeCtx = { measureText: (text) => ({ width: [...String(text)].length }) };

test('export formats support the promised Telegram and landscape sizes', () => {
  assert.deepEqual([FORMATS.square.width, FORMATS.square.height], [1080, 1080]);
  assert.deepEqual([FORMATS.wide.width, FORMATS.wide.height], [1200, 630]);
  for (const theme of ['ocean', 'terminal', 'paper']) {
    assert.ok(Object.hasOwn(THEMES, theme), `missing theme: ${theme}`);
  }
});

test('normalization trims ordinary fields and supplies safe enum defaults', () => {
  const normalized = normalize({
    title: '  Привет, мир!  ',
    description: '  A short pitch.  ',
    tags: '  JS, CSS  ',
    version: '  v2.0  ',
    url: '  https://example.com/project  ',
    theme: 'constructor',
    format: 'huge',
    language: 'xx',
    status: 'invalid',
  });
  assert.equal(normalized.title, 'Привет, мир!');
  assert.equal(normalized.description, 'A short pitch.');
  assert.equal(normalized.tags, 'JS, CSS');
  assert.equal(normalized.version, 'v2.0');
  assert.equal(normalized.url, 'https://example.com/project');
  assert.equal(normalized.theme, 'ocean');
  assert.equal(normalized.format, 'square');
  assert.equal(normalized.language, 'ru');
  assert.equal(normalized.status, 'release');
});

test('normalization preserves supported theme, format, language and status', () => {
  const normalized = state({ theme: 'paper', format: 'wide', language: 'en', status: 'update' });
  assert.equal(normalized.theme, 'paper');
  assert.equal(normalized.format, 'wide');
  assert.equal(normalized.language, 'en');
  assert.equal(normalized.status, 'update');
});

test('missing text fields have string defaults and oversized input is capped', () => {
  const defaults = normalize({});
  for (const field of fields) assert.equal(typeof defaults[field], 'string', field);
  const oversized = 'x'.repeat(12000);
  const normalized = normalize({ title: oversized, description: oversized, tags: oversized, version: oversized });
  for (const field of ['title', 'description', 'tags', 'version']) {
    assert.ok(normalized[field].length > 0 && normalized[field].length < oversized.length, field);
  }
});

test('safe URL canonicalizes permitted HTTP(S) links', () => {
  assert.equal(safeUrl('  https://github.com/example/shipcard  '), 'https://github.com/example/shipcard');
  assert.equal(safeUrl('http://example.org/hello?q=world#top'), 'http://example.org/hello?q=world#top');
  assert.equal(safeUrl('HTTPS://EXAMPLE.COM/hello'), 'https://example.com/hello');
});

test('safe URL rejects unsupported protocols, relative URLs and credentials', () => {
  for (const value of [
    '',
    'not a URL',
    'javascript:alert(1)',
    'data:text/plain,hello',
    'file:///etc/passwd',
    'ftp://example.com/project',
    '//example.com/project',
    'https://alice:secret@example.com/project',
    'http://alice@example.com/project',
  ]) {
    assert.equal(safeUrl(value), '', value);
  }
});

test('post contains user-supplied title, description, tags, version and safe link', () => {
  const post = createPost(state({ language: 'en' }));
  for (const expected of [
    'ShipCard',
    'Create beautiful project launch cards.',
    'JavaScript · Canvas · CSS',
    'v1.0',
    'https://github.com/example/shipcard',
  ]) assert.ok(post.includes(expected), `post missing ${expected}`);
});

test('post localizes surrounding copy but preserves project name and URL', () => {
  const ru = createPost(state({ language: 'ru' }));
  const en = createPost(state({ language: 'en' }));
  assert.notEqual(ru, en);
  assert.match(ru, /[А-Яа-яЁё]/u);
  assert.match(en, /[A-Za-z]/u);
  for (const post of [ru, en]) {
    assert.ok(post.includes('ShipCard'));
    assert.ok(post.includes('https://github.com/example/shipcard'));
  }
});

test('post omits unsafe link and avoids undefined, null or invented social metrics', () => {
  const post = createPost(state({ url: 'javascript:alert(1)', description: '', tags: '', version: '', language: 'en' }));
  assert.doesNotMatch(post, /javascript:|alert\(1\)|\bundefined\b|\bnull\b/i);
  assert.doesNotMatch(post, /\b\d[\d,.]*\s+(stars?|forks?|contributors?|downloads?)\b/i);
  assert.ok(post.includes('ShipCard'));
});

test('download filename is PNG and contains no problematic filesystem characters', () => {
  const name = filename(state({ title: '../Ship:Card? * \\ | «v1»' }));
  assert.match(name, /\.png$/i);
  assert.doesNotMatch(name, /[\\/:*?"<>|\x00-\x1F]/u);
  assert.ok(!name.startsWith('.'), 'download filename should not be hidden or a relative path');
  assert.match(filename(state({ title: '' })), /^shipcard.*\.png$/i);
});

test('wrapLines preserves words that fit and limits every line to measured width', () => {
  const lines = wrapLines(fakeCtx, 'alpha beta gamma', 10, 4);
  assert.deepEqual(lines, ['alpha beta', 'gamma']);
  assert.ok(lines.every((line) => fakeCtx.measureText(line).width <= 10));
});

test('wrapLines limits rows and indicates truncation with an ellipsis', () => {
  const lines = wrapLines(fakeCtx, 'one two three four five six seven eight', 9, 2);
  assert.ok(lines.length > 0 && lines.length <= 2);
  assert.match(lines.at(-1), /(?:…|\.\.\.)$/u);
  assert.ok(lines.every((line) => fakeCtx.measureText(line).width <= 9));
});

test('wrapLines handles long unbroken Cyrillic text without horizontal clipping', () => {
  const lines = wrapLines(fakeCtx, 'длинноесловобезпробеловкотороенепомещается', 8, 3);
  assert.ok(lines.length > 0 && lines.length <= 3);
  assert.ok(lines.every((line) => fakeCtx.measureText(line).width <= 8));
  assert.match(lines.at(-1), /(?:…|\.\.\.)$/u);
});
