# PLAN — theme switch

Agreed in direction 2026-12-02 (maintainer); not urgent. To be adopted by the music portfolio and sonatum.ai.

## Intent

A site's light and dark themes (or more), switched by the visitor and remembered, as a built-in beside the language
switch (`tools.i18n.switchScript`, `arrivalScript`). statico gives the scripts; the site gives the CSS.

## Proposed

1. **One stylesheet, colour variables** (maintainer): the common rules use variables (`color: var(--text)`); each
   theme redefines them under `[data-theme="<name>"]` on `<html>`. A switch is one attribute change: no stylesheet
   swapped, no extra request, no flash of an unstyled page.
2. **A head script** (`tools.theme.headScript(themes, options)`), inline at the top of `<head>`: it sets
   `data-theme` from the stored choice, else from the system's (`prefers-color-scheme`), before the first paint, so
   a dark-theme visitor never sees a light flash.
3. **A switch script** (`tools.theme.switchScript(themes, options)`): a click on an element marked
   `data-theme-switch="<name>"` stores the choice and applies it at once; `"system"` clears the stored choice and
   follows the system again, also when the system's preference changes while the page is open.
4. **Stored in `localStorage` by default** (no server reads it on a static site); a cookie as an option, as the
   language switch uses. Names (storage key, attribute) options, plain words only.
5. Tested as the language scripts are, against a stand-in browser (`vm`); mutants.

## Open

- The scripts' exact options, when the first site adopts them.
- Each site's dark palette is its own work: the portfolio's (it already copes with forced dark mode on mobile) and
  sonatum.ai's (dark by design: its light theme would be the new one).
