// E2M v1.2 — frontend/design automated checks (static, local only).
// HTML validity markers, meta/SEO/OG, broken assets, script/CSS loading,
// CSS custom-property consistency, WCAG contrast ratios computed from the
// Lumina tokens, and size budgets. Run: node --test tests/v12-frontend/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const PUBLIC = path.join(ROOT, 'public');
const pageNames = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.html')).sort();
const pages = pageNames.map((name) => ({
  name, html: fs.readFileSync(path.join(PUBLIC, name), 'utf8'),
}));
const PUBLIC_PAGES = new Set(['index.html', 'security.html', 'acceptable-use.html', 'cookies.html',
  'copyright.html', 'dpa.html', 'privacy.html', 'terms.html']);
const attr = (attrs, n) => { const m = attrs.match(new RegExp(`\\b${n}="([^"]*)"`)); return m ? m[1] : null; };
const localPath = (url) => url.split('#')[0].split('?')[0].replace(/^\//, '');

function cssFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? cssFiles(p) : e.name.endsWith('.css') ? [p] : [];
  });
}
const cssPaths = cssFiles(path.join(PUBLIC, 'styles')).sort();
const cssText = Object.fromEntries(cssPaths.map((p) => [path.relative(PUBLIC, p), fs.readFileSync(p, 'utf8')]));
const allCss = Object.values(cssText).join('\n');

/* ---------- per-page document / meta / SEO ---------- */
for (const { name, html } of pages) {
  describe(`document ${name}`, () => {
    test('doctype html first', () => assert.match(html, /^<!doctype html>/i));
    test('charset utf-8 declared in head, before title', () => {
      const c = html.search(/<meta charset="utf-8" \/>/i);
      assert.ok(c > -1 && c < html.indexOf('<title>') && c < 1024, `charset@${c}`);
    });
    test('html/head/body opened and closed once', () => {
      for (const t of ['html', 'head', 'body']) {
        assert.equal((html.match(new RegExp(`<${t}[\\s>]`, 'g')) || []).length, 1, `<${t}`);
        assert.equal((html.match(new RegExp(`</${t}>`, 'g')) || []).length, 1, `</${t}>`);
      }
    });
    test('head before body, body content non-empty', () => {
      assert.ok(html.indexOf('</head>') < html.indexOf('<body'));
      assert.ok(html.replace(/[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*/, '').trim().length > 50);
    });
    test('title 8-80 chars, unique across site (checked globally too)', () => {
      const t = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
      assert.ok(t.length >= 8 && t.length <= 80, t);
    });
    test('meta description 20-200 chars', () => {
      const d = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || '';
      assert.ok(d.length >= 20 && d.length <= 200, `${d.length}`);
    });
    test('OG core: type/site_name/title/description', () => {
      for (const p of ['og:type', 'og:site_name', 'og:title', 'og:description']) {
        assert.match(html, new RegExp(`property="${p}" content="[^"]+"`), p);
      }
    });
    test('robots policy matches page class', () => {
      const r = (html.match(/<meta name="robots" content="([^"]+)"/) || [])[1] || '';
      if (PUBLIC_PAGES.has(name)) assert.match(r, /index,follow/);
      else assert.match(r, /noindex/);
    });
    test('favicon declared and file exists', () => {
      const m = html.match(/<link rel="icon" href="([^"]+)"/);
      assert.ok(m && fs.existsSync(path.join(PUBLIC, localPath(m[1]))));
    });
    test('theme-color is Lumina navy', () =>
      assert.match(html, /<meta name="theme-color" content="#17243A" \/>/));
    test('no mixed content / protocol-relative URLs', () => {
      assert.doesNotMatch(html, /(src|href)="http:\/\//);
      assert.doesNotMatch(html, /(src|href)="\/\//);
    });
    test('no inline event handlers', () =>
      assert.doesNotMatch(html, /\son(click|submit|change|input|load|error|mouseover)=/i));
    test('no javascript: URLs', () => assert.doesNotMatch(html, /href="javascript:/i));
    test('duplicate ids: none', () => {
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, ids.join(','));
    });
    test('aria references resolve to ids on page', () => {
      const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const a of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
        for (const m of html.matchAll(new RegExp(`${a}="([^"]+)"`, 'g'))) {
          for (const ref of m[1].split(/\s+/)) assert.ok(ids.has(ref), `${a}=${ref}`);
        }
      }
    });
    test('HTML size budget <= 25 KB', () =>
      assert.ok(Buffer.byteLength(html) <= 25 * 1024, `${Buffer.byteLength(html)}`));
    test('no duplicate stylesheet links', () => {
      const hrefs = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(hrefs).size, hrefs.length, hrefs.join(','));
    });
    test('referenced CSS total <= 280 KB uncompressed (documented debt)', () => {
      let total = 0;
      for (const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) {
        const p = path.join(PUBLIC, localPath(m[1]));
        if (fs.existsSync(p)) total += fs.statSync(p).size;
      }
      assert.ok(total <= 280 * 1024, `${name} css=${total}`);
    });
    test('canonical/OG-url only via __APP_ORIGIN__ placeholder when present', () => {
      for (const m of html.matchAll(/(?:rel="canonical" href|property="og:url" content)="([^"]+)"/g)) {
        assert.ok(m[1].startsWith('__APP_ORIGIN__/'), m[1]);
      }
    });
    test('public pages carry full social card', () => {
      if (!PUBLIC_PAGES.has(name)) return;
      for (const p of ['og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt']) {
        assert.match(html, new RegExp(`property="${p}" content="[^"]+"`), p);
      }
      assert.match(html, /name="twitter:card" content="summary_large_image"/);
      assert.match(html, /rel="canonical"/);
    });
  });

  /* ---------- every referenced asset ---------- */
  [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].forEach((m, i) => {
    test(`${name} stylesheet[${i}] ${m[1]} exists locally`, () => {
      assert.ok(fs.existsSync(path.join(PUBLIC, localPath(m[1]))), m[1]);
    });
  });
  [...html.matchAll(/<script\b([^>]*)>/g)].forEach((m, i) => {
    const src = attr(m[1], 'src');
    test(`${name} script[${i}] ${src || '(inline)'} exists / no inline JS`, () => {
      assert.ok(src, 'inline script block not allowed in static pages');
      assert.ok(fs.existsSync(path.join(PUBLIC, localPath(src))), src);
    });
    test(`${name} script[${i}] ${src} non-blocking (defer/async/module)`, () => {
      assert.ok(/\bdefer\b|\basync\b|type="module"/.test(m[1]), m[1]);
    });
  });
  [...html.matchAll(/<img\b([^>]*)>/g)].forEach((m, i) => {
    const src = attr(m[1], 'src') || '';
    test(`${name} img[${i}] ${src} exists, sized, asset <= 200 KB`, () => {
      const p = path.join(PUBLIC, localPath(src));
      assert.ok(fs.existsSync(p), src);
      assert.ok(attr(m[1], 'width') && attr(m[1], 'height'), 'dimensions');
      assert.ok(fs.statSync(p).size <= 200 * 1024, `${src} ${fs.statSync(p).size}B`);
    });
  });
}

describe('site-wide document', () => {
  test('titles unique across 27 pages', () => {
    const titles = pages.map(({ html }) => (html.match(/<title>([^<]+)<\/title>/) || [])[1]);
    assert.equal(new Set(titles).size, titles.length);
  });
  test('OG image asset is 1200x630 PNG on disk', () => {
    const buf = fs.readFileSync(path.join(PUBLIC, 'assets/og-image-1200x630.png'));
    assert.equal(buf.readUInt32BE(16), 1200);
    assert.equal(buf.readUInt32BE(20), 630);
  });
  test('logo asset <= 200 KB (displayed at 40-42px)', () => {
    const s = fs.statSync(path.join(PUBLIC, 'assets/e2m-logo.png')).size;
    assert.ok(s <= 200 * 1024, `${s}B`);
  });
});

/* ---------- CSS files ---------- */
for (const [rel, css] of Object.entries(cssText)) {
  describe(`css ${rel}`, () => {
    test('balanced braces', () =>
      assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length));
    test('no broken var() syntax', () => {
      assert.doesNotMatch(css, /var\(\s*\)/);
      assert.doesNotMatch(css, /var\(--[a-z-]*\s*;/);
    });
    test('no empty declarations / double semicolons in values', () =>
      assert.doesNotMatch(css, /:\s*;/));
    test('size budget <= 120 KB per file', () =>
      assert.ok(Buffer.byteLength(css) <= 120 * 1024, `${Buffer.byteLength(css)}`));
    test('no @import (render-blocking chains)', () => assert.doesNotMatch(css, /@import/));
    test('no http:// asset URLs', () => assert.doesNotMatch(css, /url\(\s*['"]?http:\/\//));
    test('url() assets exist', () => {
      for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
        if (/^(data:|https?:|#)/.test(m[1])) continue;
        const p = m[1].startsWith('/')
          ? path.join(PUBLIC, localPath(m[1]))
          : path.join(PUBLIC, path.dirname(rel), m[1]);
        assert.ok(fs.existsSync(p), `${rel} -> ${m[1]}`);
      }
    });
  });
}

/* ---------- CSS custom properties ---------- */
const defined = new Map();
for (const m of allCss.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g)) {
  if (!defined.has(m[1])) defined.set(m[1], m[2].trim());
}
// vars set from JS at runtime (inline style props) are legitimate dynamic tokens
const jsText = ['shared', 'js'].flatMap((d) => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith('.js') ? [fs.readFileSync(p, 'utf8')] : [];
  });
  return walk(path.join(PUBLIC, d));
}).join('\n');

describe('css custom properties', () => {
  test('at least 100 tokens defined', () => assert.ok(defined.size >= 100, `${defined.size}`));
  for (const [name, value] of defined) {
    test(`token ${name} has a sane value`, () => {
      assert.ok(value.length > 0 && !/undefined|null|NaN/.test(value), value);
      if (/^#/.test(value)) assert.match(value, /^#[0-9a-fA-F]{3,8}$/);
    });
  }
  const used = new Map(); // name -> hasFallbackEverywhere
  for (const m of allCss.matchAll(/var\((--[a-zA-Z0-9-]+)(\s*,)?/g)) {
    used.set(m[1], (used.get(m[1]) ?? true) && Boolean(m[2]));
  }
  for (const [name, alwaysFallback] of used) {
    test(`var(${name}) defined, has fallback, or set from JS`, () => {
      assert.ok(defined.has(name) || alwaysFallback || jsText.includes(name),
        `${name} fallback=${alwaysFallback}`);
    });
  }
});

/* ---------- WCAG contrast from Lumina tokens ---------- */
const lumina = cssText['styles/lumina-theme.css'];
function tokenBlock(selectorRe) {
  const block = (lumina.match(selectorRe) || [])[1] || '';
  const map = {};
  for (const m of block.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) map[m[1]] = m[2];
  return map;
}
const light = tokenBlock(/:root\s*{([\s\S]*?)\n}/);
const dark = { ...light, ...tokenBlock(/\[data-theme="dark"\]\s*{([\s\S]*?)\n}/) };
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// [fgToken, bgToken, minRatio, label] — 4.5 = AA normal text, 3 = AA large/UI
const PAIRS = [
  ['--color-ink', '--color-bg', 4.5], ['--color-ink', '--color-surface', 4.5],
  ['--color-ink', '--color-surface-2', 4.5], ['--color-ink-soft', '--color-surface', 4.5],
  ['--color-muted', '--color-surface', 4.5], ['--color-muted', '--color-bg', 4.5],
  ['--color-subtle', '--color-surface', 4.5], ['--color-subtle', '--color-bg', 4.5],
  // primary button ink on primary bg (light: white/navy, dark: navy/coral)
  ['--color-on-navy', '--color-primary', 4.5],
  ['--color-success', '--color-success-bg', 4.5],
  ['--color-warning', '--color-warning-bg', 4.5],
  ['--color-danger', '--color-danger-bg', 4.5],
  ['--color-info', '--color-info-bg', 4.5],
  ['--color-neutral-ink', '--color-neutral-bg', 4.5],
  ['--color-accent-hover', '--color-surface', 4.5],
  ['--color-focus', '--color-surface', 3],
  ['--color-border-strong', '--color-surface', 1.5],
];
for (const [mode, tokens] of [['light', light], ['dark', dark]]) {
  for (const [fg, bg, min] of PAIRS) {
    test(`contrast ${mode} ${fg} on ${bg} >= ${min}:1`, () => {
      assert.ok(tokens[fg] && tokens[bg], `${fg}=${tokens[fg]} ${bg}=${tokens[bg]}`);
      const r = ratio(tokens[fg], tokens[bg]);
      assert.ok(r >= min, `${tokens[fg]} on ${tokens[bg]} = ${r.toFixed(2)}:1`);
    });
  }
}
// Accent button: navy ink on coral gradient stops (hardcoded in lumina layer)
for (const stop of ['#D9796D', '#E49388']) {
  test(`contrast accent button ink #17243A on coral ${stop} >= 4.5:1`, () => {
    assert.ok(ratio('#17243A', stop) >= 4.5, ratio('#17243A', stop).toFixed(2));
  });
}
test('accent button hover keeps AA ink contrast (no darker-than-base hover)', () => {
  const hover = (lumina.match(/\.btn-accent:hover[^{]*{[^}]*background:\s*(#[0-9a-fA-F]{6})/) || [])[1];
  assert.ok(hover, 'hover background found');
  assert.ok(ratio('#17243A', hover) >= 4.5, `${hover} = ${ratio('#17243A', hover).toFixed(2)}:1`);
});

describe('responsive / motion / focus foundations in CSS', () => {
  test('media queries exist across stylesheets (>= 40)', () =>
    assert.ok((allCss.match(/@media/g) || []).length >= 40));
  test('small-screen breakpoints present (<=640px)', () =>
    assert.match(allCss, /@media[^{]*max-width:\s*(480|560|600|640|720)px/));
  test('prefers-reduced-motion respected somewhere global', () =>
    assert.match(cssText['styles/motion.css'] + cssText['styles/lumina-theme.css'],
      /prefers-reduced-motion/));
  test(':focus-visible styling exists', () => assert.match(allCss, /:focus-visible/));
  test('touch target token >= 44px', () => {
    const m = cssText['styles/tokens.css'].match(/--touch-min:\s*(\d+)px/);
    assert.ok(m && Number(m[1]) >= 44);
  });
  test('dark theme block exists in lumina + tokens', () => {
    assert.match(lumina, /\[data-theme="dark"\]/);
    assert.match(cssText['styles/tokens.css'], /\[data-theme="dark"\]/);
  });
});
