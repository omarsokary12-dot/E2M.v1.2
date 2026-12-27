"""Standalone Chromium smoke checks for shared glass authentication on mobile widths."""
from __future__ import annotations

import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_harness import render_page

AUTH_PAGES = ["login", "signup", "forgot-password", "reset-password"]
VIEWPORTS = [320, 360, 390]


def main() -> int:
    options = {"headless": True}
    executable = os.environ.get("E2M_CHROMIUM_EXECUTABLE") or shutil.which("chromium") or shutil.which("chromium-browser")
    if executable:
        options["executable_path"] = executable
    if os.name != "nt":
        options["args"] = ["--no-sandbox"]

    checks = 0
    failures: list[str] = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(**options)
        try:
            for page_name in AUTH_PAGES:
                for width in VIEWPORTS:
                    page = browser.new_page(viewport={"width": width, "height": 844})
                    try:
                        errors = render_page(page, page_name)
                        dimensions = page.evaluate("({document:document.documentElement.scrollWidth, body:document.body.scrollWidth, viewport:innerWidth})")
                        assert not errors, f"browser errors: {errors}"
                        assert dimensions["document"] <= width + 1 and dimensions["body"] <= width + 1, dimensions
                        card = page.locator(".auth-card, .auth-login-card").first
                        assert card.count() == 1 and card.is_visible(), "glass form is missing"
                        blur = card.evaluate("e=>getComputedStyle(e).backdropFilter || getComputedStyle(e).webkitBackdropFilter")
                        assert "blur(" in blur, f"glass blur missing: {blur}"
                        assert page.locator('input[type="email"], input[type="password"]').count() >= 1, "auth fields are missing"
                        if page_name == "signup":
                            assert page.locator(".auth-preview, .auth-preview-chart").count() == 0, "legacy AI-looking preview remains"
                        checks += 1
                    except Exception as exc:
                        failures.append(f"{page_name}@{width}px: {exc}")
                    finally:
                        page.close()
        finally:
            browser.close()

    if failures:
        print(f"Mobile auth checks: {checks}/12 passed; {len(failures)} failed")
        for failure in failures:
            print(f" - {failure}")
        return 1
    print(f"Mobile auth checks: {checks}/12 passed (320px, 360px, 390px × 4 auth pages)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
