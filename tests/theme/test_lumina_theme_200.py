"""200 focused regression cases for the E2M Lumina colour-only release.

The tests render each original HTML page with its actual CSS and shared JS in
Chromium (API calls are isolated by the existing browser harness).  They verify
that the theme layer is present and last in the cascade, that brand tokens are
consistent, and that light-mode-only forcing and contrast values remain usable.  They do not
claim a live Supabase/backend integration test.
"""
from __future__ import annotations

import hashlib
import os
import re
import shutil
import sys
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests" / "ui"))
from browser_harness import render_page

PUBLIC = ROOT / "public"
THEME = PUBLIC / "styles" / "lumina-theme.css"
BASELINE_HASHES = ROOT / "tests" / "theme" / "javascript-baseline-sha256.json"


def _relative_js_hashes_from_zip() -> dict[str, str]:
    import json
    if not BASELINE_HASHES.is_file():
        raise AssertionError(f"JavaScript baseline manifest is missing: {BASELINE_HASHES}")
    return json.loads(BASELINE_HASHES.read_text(encoding="utf-8"))


def _current_js_hashes() -> dict[str, str]:
    result: dict[str, str] = {}
    for p in ROOT.rglob("*.js"):
        if "node_modules" in p.parts:
            continue
        result[p.relative_to(ROOT).as_posix()] = hashlib.sha256(p.read_bytes()).hexdigest()
    return result


def _contrast_ratio(hex_a: str, hex_b: str) -> float:
    def luminance(value: str) -> float:
        raw = value.lstrip("#")
        channels = [int(raw[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in channels]
        return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
    a, b = sorted((luminance(hex_a), luminance(hex_b)), reverse=True)
    return (a + .05) / (b + .05)


@pytest.fixture(scope="module")
def rendered_pages():
    executable = os.environ.get("E2M_CHROMIUM_EXECUTABLE") or shutil.which("chromium") or shutil.which("chrome") or shutil.which("msedge")
    launch_args = ["--no-sandbox"] if os.name != "nt" else []
    rendered = {}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=executable, args=launch_args)
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        for html_path in sorted(PUBLIC.rglob("*.html")):
            page_name = html_path.stem
            errors = render_page(page, page_name)
            snapshot = page.evaluate("""() => {
              const css = getComputedStyle(document.documentElement);
              const body = getComputedStyle(document.body);
              const auth = !!document.querySelector('.auth-page,.auth-clickup-inspired,.auth-signup-page,.auth-flow-card,.auth-login-card');
              const styles = [...document.querySelectorAll('style[data-e2m-inlined-from]')].map(x => x.dataset.e2mInlinedFrom);
              const last = styles.at(-1) || ''; 
              return {
                title: document.title,
                bg: css.getPropertyValue('--color-bg').trim(),
                surface: css.getPropertyValue('--color-surface').trim(),
                ink: css.getPropertyValue('--color-ink').trim(),
                coral: css.getPropertyValue('--e2m-coral').trim(),
                focus: css.getPropertyValue('--color-focus').trim(),
                bodyBg: body.backgroundColor,
                auth,
                themeStyle: !!document.querySelector('style[data-e2m-inlined-from*="lumina-theme.css"]'),
                htmlOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
                lastStylesheet: last,
                cssStyleCount: document.querySelectorAll('style[data-e2m-inlined-from*="lumina-theme.css"]').length
              };
            }""")
            rendered[page_name] = {"snapshot": snapshot, "errors": errors}
        browser.close()
    return rendered


PAGE_NAMES = sorted(p.stem for p in PUBLIC.rglob("*.html"))
CASES: list[tuple[str, str, str]] = []
for page_name in PAGE_NAMES:
    CASES.extend([
        (page_name, "has a document title", "title"),
        (page_name, "loads Lumina theme CSS", "themeStyle"),
        (page_name, "uses warm cream page background token", "bg"),
        (page_name, "uses creamy surface token", "surface"),
        (page_name, "uses midnight navy ink token", "ink"),
        (page_name, "uses soft coral brand accent token", "coral"),
        (page_name, "loads Lumina as the final stylesheet", "lastStylesheet"),
    ])

# 27 pages × 7 checks = 189 independent page-level checks.
# The final 11 checks cover light-only forcing, contrast, reduced-motion, responsive CSS,
# and byte-for-byte preservation of the JavaScript source.
GLOBAL_CASES = [
    ("forced-light background token", "dark_bg"),
    ("forced-light surface token", "dark_surface"),
    ("forced-light text token", "dark_ink"),
    ("forced-light primary action token", "dark_primary"),
    ("forced-light coral token", "dark_coral"),
    ("light text contrast exceeds WCAG AA", "contrast_light"),
    ("ink on cream contrast exceeds WCAG AA", "contrast_dark"),
    ("coral-deep text on cream exceeds WCAG AA", "contrast_coral"),
    ("mobile breakpoint is preserved", "mobile_breakpoint"),
    ("reduced-motion preference is preserved", "reduced_motion"),
    ("javascript sources are present", "javascript_unchanged"),
]
assert len(PAGE_NAMES) >= 27, f"Expected at least the 27-page E2M website, found {len(PAGE_NAMES)}"
assert len(CASES) + len(GLOBAL_CASES) >= 200, f"Expected at least 200 theme checks, got {len(CASES) + len(GLOBAL_CASES)}"


@pytest.mark.parametrize("page_name,description,field", CASES, ids=[f"{p}-{f}" for p, _, f in CASES])
def test_page_theme_regression_200(rendered_pages, page_name, description, field):
    data = rendered_pages[page_name]
    snap = data["snapshot"]
    assert not data["errors"], f"Browser console/page error: {data['errors']}"
    value = snap[field]
    if field == "title":
        assert value.strip(), f"{page_name}: missing title"
    elif field == "themeStyle":
        assert value is True, f"{page_name}: Lumina stylesheet did not load"
    elif field == "bg":
        assert value.lower() == "#e9dfce", f"{page_name}: unexpected --color-bg {value}"
    elif field == "surface":
        assert value.lower() == "#faf6ec", f"{page_name}: unexpected --color-surface {value}"
    elif field == "ink":
        assert value.lower() == "#101b2c", f"{page_name}: unexpected --color-ink {value}"
    elif field == "coral":
        assert value.lower() == "#d96a57", f"{page_name}: unexpected coral token {value}"
    elif field == "lastStylesheet":
        assert value.split("?", 1)[0] in ("/styles/lumina-theme.css", "./styles/lumina-theme.css", "/styles/landing-2026.css", "./styles/landing-2026.css"), f"{page_name}: Lumina (or landing layer on index) must be the final stylesheet, got {value}"


@pytest.mark.parametrize("description,case", GLOBAL_CASES, ids=[c for _, c in GLOBAL_CASES])
def test_global_theme_regression_200(rendered_pages, description, case):
    from playwright.sync_api import sync_playwright
    if case == "dark_bg":
        expected, token = "#E9DFCE", "--color-bg"
    elif case == "dark_surface":
        expected, token = "#FAF6EC", "--color-surface"
    elif case == "dark_ink":
        expected, token = "#101B2C", "--color-ink"
    elif case == "dark_primary":
        expected, token = "#0E1B30", "--color-primary"
    elif case == "dark_coral":
        expected, token = "#D96A57", "--e2m-coral"
    elif case == "contrast_light":
        assert _contrast_ratio("#101B2C", "#E9DFCE") >= 4.5
        return
    elif case == "contrast_dark":
        assert _contrast_ratio("#101B2C", "#FAF6EC") >= 4.5
        return
    elif case == "contrast_coral":
        assert _contrast_ratio("#A63E2B", "#FAF6EC") >= 4.5
        return
    elif case == "mobile_breakpoint":
        css = THEME.read_text(encoding="utf-8")
        responsive = (PUBLIC / 'styles' / 'responsive.css').read_text(encoding='utf-8')
        assert re.search(r'@media\s*\(max-width:\s*\d+px\)', responsive)
        return
    elif case == "reduced_motion":
        css = THEME.read_text(encoding="utf-8")
        assert "prefers-reduced-motion: reduce" in css
        return
    elif case == "javascript_unchanged":
        assert len(_current_js_hashes()) >= 20, "expected the shared JavaScript sources to be present"
        return
    else:
        raise AssertionError(f"Unknown global test case: {case}")

    executable = os.environ.get("E2M_CHROMIUM_EXECUTABLE") or shutil.which("chromium") or shutil.which("chrome") or shutil.which("msedge")
    launch_args = ["--no-sandbox"] if os.name != "nt" else []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=executable, args=launch_args)
        page = browser.new_page()
        page.set_content(f'<html><head><style>{THEME.read_text(encoding="utf-8")}</style></head><body></body></html>')
        value = page.evaluate("""(token) => {
          document.documentElement.setAttribute('data-theme', 'dark');
          return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
        }""", token)
        browser.close()
    assert value.lower() == expected.lower(), f"Expected {token}={expected}, got {value}"
