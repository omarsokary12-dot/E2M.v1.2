# E2M Lumina — colour-only design system

This release changes the visual palette only. It preserves the existing page structure, components, navigation, forms, authentication flows, API calls, server code, database migrations, and permission logic.

## Brand palette

| Role | Hex | Use |
|---|---|---|
| Midnight Navy | `#17243A` | Primary brand, navigation, headings, main actions |
| Deep Navy | `#101827` | Dark-mode canvas and auth-stage background |
| Slate Navy | `#24344D` | Elevated dark surfaces, hover and secondary depth |
| Warm Cream | `#F2EDE3` | Main light canvas |
| Soft Cream | `#FBF8F2` | Cards, forms and raised surfaces |
| Warm Border | `#E0D8CC` | Borders and dividers |
| Soft Coral | `#D9796D` | Restrained CTA, focus, selected state and small highlights |

Coral is intentionally limited. Success, warning, error and informational states retain separate semantic colours so task status is not confused with branding.

## Accessibility notes

- Midnight Navy on Warm Cream: 13.33:1 contrast.
- Soft Cream text on Deep Navy: 15.65:1 contrast.
- Soft Coral on Deep Navy: 5.84:1 contrast.
- Coral buttons use Midnight Navy text (not white) for readable contrast.

## Implementation

`public/styles/lumina-theme.css` is appended after the existing stylesheets on every HTML page. It overrides design tokens and selected legacy hard-coded colour declarations only. Existing responsive rules, reduced-motion handling, dimensions, spacing, and component behavior remain owned by the original CSS layers.

Dark mode is selected by the existing `[data-theme="dark"]` attribute. The dark palette uses layered navy surfaces and warm off-white text rather than pure black.

## Regression coverage

Run `npm run test:theme-200` (or `py -m pytest tests/theme/test_lumina_theme_200.py -q`) to execute the 200-case browser-based theme regression suite.
