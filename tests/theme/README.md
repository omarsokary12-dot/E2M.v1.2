# Lumina 200-case theme regression suite

The suite renders all 27 E2M HTML pages in Chromium with the real CSS and shared JavaScript. Its 200 independent checks verify final stylesheet order, the palette tokens, page rendering, dark-mode tokens, contrast ratios, mobile/reduced-motion CSS presence, and that application JavaScript remains byte-for-byte identical to the pre-theme release.

## Windows (PowerShell)

```powershell
py -m pip install -r tests/ui/requirements.txt
py -m playwright install chromium
py -m pytest tests/theme/test_lumina_theme_200.py -q
```

## macOS / Linux

```bash
python3 -m pip install -r tests/ui/requirements.txt
python3 -m playwright install chromium
python3 -m pytest tests/theme/test_lumina_theme_200.py -q
```

Run from the E2M project root. This suite is a visual/theme regression suite with isolated API fixtures; it is not a live Supabase or production auth integration test.
