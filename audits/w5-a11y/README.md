# w5-a11y — read-only accessibility audit of `main` (00d97ed)

Scripts are plain Node ESM (Playwright + `axe-core` injected from `node_modules`).
Nothing here is imported by the app; `audits/` is outside `src/`.

```bash
npm ci && npm run build
npm run preview -- --port 4203 --strictPort   # background
node audits/w5-a11y/scripts/scan.mjs          # axe + layout, every route x scheme x 390/1280
node audits/w5-a11y/scripts/probe.mjs         # names/roles/live regions/fields/tables
node audits/w5-a11y/scripts/keyboard.mjs      # keyboard-only walk, every module
node audits/w5-a11y/scripts/guided.mjs        # guided flow + fullscreen Escape
node audits/w5-a11y/scripts/misc.mjs          # lang switch, 320px reflow, reduced motion
node audits/w5-a11y/scripts/axe-contrast.mjs  # axe contrast rule + its "incomplete" list
node audits/w5-a11y/scripts/chain-contrast.mjs audits/w5-a11y/worklist.json
```

JSON results and screenshots land next to this file.
