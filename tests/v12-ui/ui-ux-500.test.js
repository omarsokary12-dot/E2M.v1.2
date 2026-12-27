// E2M v1.2 — UI/UX automated checks (static, local only).
// Parameterized over every page / link / form control / button / image in
// public/*.html. App-shell pages render their nav/main via JS, so for those
// the static contract is: boot status region + <noscript> h1/main fallback +
// app-shell.js wired. Run: node --test tests/v12-ui/
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const PUBLIC = path.join(ROOT, 'public');
const pageNames = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.html')).sort();
const pages = pageNames.map((name) => ({
  name,
  html: fs.readFileSync(path.join(PUBLIC, name), 'utf8'),
}));
const byName = Object.fromEntries(pages.map((p) => [p.name, p.html]));
const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

const PUBLIC_PAGES = new Set(['index.html', 'security.html', 'acceptable-use.html', 'cookies.html',
  'copyright.html', 'dpa.html', 'privacy.html', 'terms.html']);
const APP_SHELL = new Set(['analytics.html', 'dashboard.html', 'messages.html', 'notifications.html',
  'organization.html', 'profile.html', 'reports.html', 'review.html', 'settings.html',
  'task.html', 'tasks.html', 'team.html']);
// auth/onboarding/admin = the rest
const FOOTER_LINKS = ['./', './#workflow', './#product', './signup.html', './signup.html?as=employee',
  './security.html', './dpa.html', './privacy.html', './terms.html', './acceptable-use.html',
  './cookies.html', './copyright.html'];

const stripTags = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const attr = (attrs, name) => {
  const m = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
};

describe('inventory', () => {
  test('exactly 27 HTML pages in public/', () => assert.equal(pageNames.length, 27));
  for (const n of [...PUBLIC_PAGES, ...APP_SHELL]) {
    test(`classified page exists: ${n}`, () => assert.ok(byName[n], n));
  }
});

for (const { name, html } of pages) {
  describe(`page ${name}`, () => {
    test('title present, branded, <= 80 chars', () => {
      const t = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
      assert.ok(t.length >= 8 && t.length <= 80, t);
      assert.match(t, /E2M|Employee 2 Manager/);
    });
    test('html lang + dir declared', () => {
      assert.match(html, /<html lang="[a-z]{2}(-[A-Z]{2})?" dir="(ltr|rtl)"/);
    });
    test('viewport responsive, zoom not disabled', () => {
      const v = (html.match(/<meta name="viewport" content="([^"]+)"/) || [])[1] || '';
      assert.match(v, /width=device-width/);
      assert.doesNotMatch(v, /user-scalable\s*=\s*no/);
      const max = v.match(/maximum-scale=([\d.]+)/);
      assert.ok(!max || Number(max[1]) >= 2, v);
    });
    test('exactly one h1 (noscript fallback counts for app shell)', () => {
      assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
    });
    test('heading levels never skip', () => {
      const hs = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      for (let i = 1; i < hs.length; i++) assert.ok(hs[i] <= hs[i - 1] + 1, hs.join(','));
    });
    test('main landmark present (noscript main for app shell)', () => {
      assert.match(html, /<main[\s>]/);
    });
    test('entry affordance: skip-link to real id, or app boot status', () => {
      if (APP_SHELL.has(name)) {
        assert.match(html, /role="status" aria-label="Loading/);
        assert.match(html, /<noscript>[\s\S]*<main[\s\S]*<h1/);
      } else {
        const m = html.match(/class="skip-link" href="#([^"]+)"/);
        assert.ok(m, 'skip link');
        assert.ok(idsOf(html).has(m[1]), `skip target #${m[1]}`);
      }
    });
    test('no visible placeholder/lorem/TODO copy', () => {
      const vis = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '').replace(/placeholder="[^"]*"/g, '');
      assert.doesNotMatch(vis, /lorem|TODO|FIXME|coming soon|under construction|placeholder text/i);
    });
    test('no vague link text (click here / here / read more alone)', () => {
      for (const m of html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
        const t = stripTags(m[1]).toLowerCase();
        assert.ok(!['click here', 'here', 'read more', 'link'].includes(t), t);
      }
    });
    test('brand/home entry or app root present', () => {
      if (APP_SHELL.has(name)) assert.match(html, /id="e2m-app"/);
      else assert.match(html, /href="\.\/"[^>]*>[\s\S]{0,200}?(Employee 2 Manager|brand)/);
    });
    test('Lumina theme loaded, after design tokens', () => {
      const tok = html.indexOf('/styles/tokens.css');
      const lum = html.indexOf('/styles/lumina-theme.css');
      assert.ok(tok > -1 && lum > tok, `tokens@${tok} lumina@${lum}`);
    });
    test('responsive layer loaded (responsive.css or feature/premium media)', () => {
      assert.match(html, /responsive\.css|features\/features\.css|premium\.css/);
    });
    test('navigation contract for page class', () => {
      if (PUBLIC_PAGES.has(name)) assert.match(html, /<nav[^>]+aria-label="Primary"/);
      else if (APP_SHELL.has(name)) assert.match(html, /\/shared\/app-shell\.js/);
      // auth pages: header brand bar OR labelled aside brand region
      else assert.match(html, /<header[\s>]|<aside[^>]+aria-label="About E2M"/);
    });
    test('footer contract for page class', () => {
      if (PUBLIC_PAGES.has(name)) {
        const foot = (html.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
        assert.deepEqual([...foot.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), FOOTER_LINKS);
      } else {
        // auth/app pages must not carry the public marketing footer
        assert.doesNotMatch(html, /site-footer/);
      }
    });
    test('meta description present, 20-200 chars', () => {
      const d = (html.match(/<meta name="description" content="([^"]+)"/) || [])[1] || '';
      assert.ok(d.length >= 20 && d.length <= 200, `${name}: ${d.length}`);
    });
    test('theme-color matches Lumina navy #17243A', () => {
      assert.match(html, /<meta name="theme-color" content="#17243A" \/>/);
    });
    test('CTA/link labels are descriptive where button-styled', () => {
      for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
        if (/class="[^"]*\bbtn\b/.test(m[1])) {
          const t = stripTags(m[2]);
          assert.ok(t.length >= 3, `btn link text "${t}"`);
        }
      }
    });
    test('no positive tabindex (natural tab order)', () => {
      for (const m of html.matchAll(/tabindex="(-?\d+)"/g)) assert.ok(Number(m[1]) <= 0);
    });
  });

  // ---- every link: target + fragment must exist ----
  const links = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  links.forEach((m, i) => {
    const href = attr(m[1], 'href') || '';
    test(`${name} link[${i}] ${href} resolves + has accessible name`, () => {
      assert.ok(href && href !== '#', 'empty href');
      const label = stripTags(m[2]) || attr(m[1], 'aria-label') || '';
      assert.ok(label.length > 0, 'link has no accessible name');
      if (/^(https?:|mailto:|tel:)/.test(href)) {
        if (href.startsWith('http')) assert.ok(href.startsWith('https://'), href);
        return;
      }
      const [pathPart, frag] = href.split('#');
      const clean = pathPart.split('?')[0];
      const target = clean === '' ? name : clean === '/' ? 'index.html'
        : clean.replace(/^\//, '');
      assert.ok(fs.existsSync(path.join(PUBLIC, target)), `${href} -> ${target}`);
      if (frag && target.endsWith('.html')) {
        assert.ok(idsOf(byName[path.basename(target)] || '').has(frag), `${href} fragment`);
      }
      if (/target="_blank"/.test(m[1])) assert.match(m[1], /rel="[^"]*noopener/);
    });
  });

  // ---- every button ----
  [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].forEach((m, i) => {
    test(`${name} button[${i}] explicit type`, () => {
      assert.match(m[1], /type="(button|submit|reset)"/);
    });
    test(`${name} button[${i}] accessible name`, () => {
      const label = stripTags(m[2]) || attr(m[1], 'aria-label') || '';
      assert.ok(label.length > 0);
      if (attr(m[1], 'aria-pressed') !== null) assert.match(attr(m[1], 'aria-pressed'), /^(true|false)$/);
      if (attr(m[1], 'aria-expanded') !== null) assert.match(attr(m[1], 'aria-expanded'), /^(true|false)$/);
    });
  });

  // ---- every form control ----
  const labelFors = new Set([...html.matchAll(/<label[^>]+for="([^"]+)"/g)].map((m) => m[1]));
  const labelRanges = [...html.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)]
    .map((m) => [m.index, m.index + m[0].length]);
  [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)].forEach((m, i) => {
    const [, tag, attrs] = m;
    const type = attr(attrs, 'type') || (tag === 'input' ? 'text' : tag);
    const id = attr(attrs, 'id');
    test(`${name} control[${i}] ${tag}/${type} has label`, () => {
      if (['hidden', 'submit', 'button'].includes(type)) return;
      const wrapped = labelRanges.some(([a, b]) => m.index > a && m.index < b);
      assert.ok(wrapped || (id && labelFors.has(id)) || attr(attrs, 'aria-label')
        || attr(attrs, 'aria-labelledby'), attrs.trim());
    });
    test(`${name} control[${i}] ${tag}/${type} type/autocomplete/name sane`, () => {
      assert.ok(attr(attrs, 'name') || id, 'control needs name or id');
      if (type === 'email') assert.equal(attr(attrs, 'autocomplete'), 'email');
      if (type === 'password') assert.match(attr(attrs, 'autocomplete') || '', /^(current|new)-password$/);
      if (id === 'fullName') assert.equal(attr(attrs, 'autocomplete'), 'name');
      if (id === 'companyName') assert.equal(attr(attrs, 'autocomplete'), 'organization');
      if (['radio', 'checkbox'].includes(type)) assert.ok(attr(attrs, 'value'), 'value required');
      if (type === 'file') assert.ok(attr(attrs, 'accept'), 'file accept list');
      const ac = attr(attrs, 'autocomplete');
      if (ac) assert.match(ac, /^[a-z-]+( [a-z-]+)?$/);
    });
  });

  // ---- every form ----
  [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].forEach((m, i) => {
    test(`${name} form[${i}] id + submit control + fieldset/legend for groups`, () => {
      assert.ok(attr(m[1], 'id'), 'form id');
      assert.match(m[2], /<button[^>]+type="submit"|<input[^>]+type="submit"/);
      if (/type="(radio|checkbox)"/.test(m[2])) {
        // grouped choices need a legend or aria-labelled group somewhere in form
        assert.match(m[2], /<legend|role="group"|aria-label=/);
      }
    });
  });

  // ---- every image ----
  [...html.matchAll(/<img\b([^>]*)>/g)].forEach((m, i) => {
    test(`${name} img[${i}] alt + width/height (no CLS)`, () => {
      assert.notEqual(attr(m[1], 'alt'), null, 'alt attribute');
      assert.ok(attr(m[1], 'width') && attr(m[1], 'height'), m[1].trim());
    });
  });

  // ---- every svg icon ----
  [...html.matchAll(/<svg\b([^>]*)>/g)].forEach((m, i) => {
    test(`${name} svg[${i}] decorative-hidden or labelled`, () => {
      assert.ok(/aria-hidden="true"/.test(m[1]) || /role="img"/.test(m[1]) || /aria-label=/.test(m[1]), m[1]);
    });
  });
}
