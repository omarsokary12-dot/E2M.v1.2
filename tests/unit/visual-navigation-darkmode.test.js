const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');

function luminance(hex) {
  const values = hex.replace('#', '').match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
  const linear = values.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(a, b) {
  const pair = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (pair[0] + 0.05) / (pair[1] + 0.05);
}

test('cross-document View Transitions are enabled with a reduced-motion fallback', () => {
  const css = read('public/styles/premium.css');
  assert.match(css, /@view-transition\s*\{\s*navigation:\s*auto;/);
  assert.match(css, /::view-transition-new\(e2m-page-content\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?::view-transition-new\(root\)[\s\S]*?animation:\s*none\s*!important/);
});

test('authenticated navigation preloads route modules on intent without replacing the document', () => {
  const js = read('public/shared/router.js');
  assert.match(js, /function warmAnchor\(event\)/);
  assert.match(js, /document\.addEventListener\('pointerover', warmAnchor/);
  assert.match(js, /document\.addEventListener\('focusin', warmAnchor/);
  assert.match(js, /ensurePageAssets\(routeFor\(url\)\)/);
  assert.doesNotMatch(js, /DOMParser|fetchDocument|fetch\(/);
  assert.match(js, /history\.pushState/);
});

test('light mode only: primary button pair is readable and no dark theme ships', () => {
  const css = read('public/styles/premium.css') + read('public/styles/lumina-theme.css');
  assert.ok(contrast('#FFF7EC', '#A63E2B') >= 4.5, 'coral primary button contrast must meet WCAG AA for normal text');
  assert.match(css, /color-scheme:\s*light/);
  assert.doesNotMatch(read('public/styles/premium.css'), /\[data-theme="dark"\]/, 'premium.css must not ship dark-theme rules');
});

test('data-theme="dark" is neutralised: tokens stay light regardless of attribute', () => {
  const css = read('public/styles/lumina-theme.css');
  assert.match(css, /:root\[data-theme="dark"\][\s\S]*?--color-bg:\s*var\(--e2m-cream\)/);
  assert.match(css, /\[data-theme-toggle\]\s*\{\s*display:\s*none/);
  for (const file of ['tokens.css','components.css','layout.css','landing-2026.css','features/features.css']) {
    assert.doesNotMatch(read(`public/styles/${file}`), /\[data-theme="dark"\]/, `${file} must not ship dark-theme rules`);
  }
});

test('all authenticated app pages load the shared premium transition and theme layer', () => {
  const pages = ['dashboard','tasks','team','messages','reports','analytics','organization','notifications','settings','profile','task','review'];
  for (const page of pages) {
    const html = read(`public/${page}.html`);
    assert.match(html, /\/styles\/premium\.css/, `${page}.html must include premium.css`);
  }
});
