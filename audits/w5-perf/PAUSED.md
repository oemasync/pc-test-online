# WIP / PAUSED — audit/w5-perf

Paused fleet-wide on host CPU overload (load average 170–390 on 16 cores during the run).
No further probes were run after this point.

## State

- `REPORT.md` is complete: verdict, chunk/route/Lighthouse/PWA tables, findings F1–F9.
- All probe scripts and raw evidence are in this directory.
- Background static servers (ports 4204/4205) stopped; no Lighthouse/Playwright/build left running.
- Product, test and config files untouched — everything is under `audits/w5-perf/`.

## Left to do on resume

1. Re-run the six Lighthouse scenarios on an idle host and replace the TBT/TTI figures, which are
   upper bounds only (see REPORT.md §3).
2. Re-run `e2e/a11y.spec.ts` (`npm run e2e`) — the axe gate was not run in this audit, so the
   Lighthouse a11y column is indicative only.
3. Decide F1's fix (module-scope work in route SFC chunks) and F3's fix (reserve history-section
   height until the `@/core/history` chunk resolves).
4. `modcost.mjs` and `trace.mjs` produced no usable data (REPORT.md §7) — either fix or delete them
   before a later lane trusts this directory.