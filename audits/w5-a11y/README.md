# w5-a11y — read-only accessibility audit of `main`

Audited `origin/main` @ `6b922dc`, merged into this branch as `7939279`.
**Read the findings in [REPORT.md](REPORT.md).**

Scripts are plain Node ESM (Playwright + `axe-core` injected from `node_modules`).
Nothing here is imported by the app; `audits/` is outside `src/`.

```bash
npm ci && npm run build
npm run preview -- --port 4203 --strictPort   # background

# full axe sweep, every route x scheme x 390/1280  -> scan-results.json
node audits/w5-a11y/scripts/scan.mjs

# the same sweep at 390/320 on the final base + all five manual findings
# -> recheck-results.json
node audits/w5-a11y/scripts/recheck.mjs

# pixel-measured contrast inside the translucent dock (axe's composited value is wrong)
node audits/w5-a11y/scripts/fail-pixels.mjs   # -> fail-label-pixels.json

# lang switch, reduced motion, 320px reflow, Escape from fullscreen, target sizes
node audits/w5-a11y/scripts/loose-ends2.mjs   # -> loose-ends2.json
node audits/w5-a11y/scripts/escape-check.mjs  # -> escape-check.json

# route-change focus, sampled (finding 3)
node audits/w5-a11y/scripts/focus-probe.mjs   # -> focus-probe.json
node audits/w5-a11y/scripts/focus-cause.mjs   # -> focus-cause.json

# earlier passes kept for provenance
node audits/w5-a11y/scripts/probe.mjs         # names/roles/live regions/fields/tables
node audits/w5-a11y/scripts/manual.mjs        # 14 tab stops per module, ring + names
node audits/w5-a11y/scripts/misc.mjs          # lang, 320px reflow, reduced motion
```

The host is heavily loaded, so run browser passes as:

```bash
systemd-run --scope -q -p MemoryMax=8G -p MemorySwapMax=0 --nice=19 \
  node audits/w5-a11y/scripts/<script>.mjs
```

`prlimit --as=8589934592` does **not** work here: Node's undici fails to allocate WASM
memory under that address-space cap. Use the `systemd-run` form above.

JSON results and screenshots land next to this file (`shots/`).