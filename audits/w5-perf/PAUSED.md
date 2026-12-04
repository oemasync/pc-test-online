# WIP / PAUSED — audit/w5-perf (second pause)

Paused again: `pve` back at load ~195–255 on 16 cores. All my background work is stopped
(static server on 4204 killed, no Chromium/Lighthouse left running, ports 4204/4205 free).

## State

- `REPORT.md` complete: verdict, chunk/route/Lighthouse/PWA tables, findings F1–F9.
- Everything is under `audits/w5-perf/`; product, test and config files untouched.
- `lh2.mjs` now (a) records `/proc/loadavg` before and after each run and (b) refuses to
  overwrite a good `lh-*.summary.json` with an all-zero failed run (writes `*.failed.json`
  instead). Added after a `NO_FCP` failure at load 240 clobbered a good summary.

## Load sensitivity measured (same build, same route)

| Route                    | Run      | Load    | Perf | LCP   | TBT       | TTI    | Req | KB    |
| ------------------------ | -------- | ------- | ---- | ----- | --------- | ------ | --- | ----- |
| `/` mobile               | original | 170–228 | 59   | 1.8 s | 8 020 ms  | 12.9 s | 48  | 544.7 |
| `/` mobile               | re-run   | 195     | 60   | 1.5 s | 38 790 ms | 45.5 s | 48  | 544.7 |
| `/test/benchmark` mobile | original | 170–228 | 32   | 13.1 s| 13 970 ms | 19.8 s | 60  | 590.8 |
| `/test/benchmark` mobile | re-run   | 212→305 | 25   | 33.9 s| 42 560 ms | 57.5 s | 60  | 590.8 |

Requests, transfer and CLS are **identical** across re-runs; only timing metrics move (up to 4.8×).
This is the evidence for the report's "read TBT/TTI as an upper bound" framing — see
`lh-root-mobile.run2-load195.json`, `lh-_test_benchmark-mobile.run2-load305.json`.

## Left to do on resume

1. Finish the remaining Lighthouse scenarios (`/test/benchmark` desktop, `/kit` mobile, `/kit`
   desktop) on an idle host, recording load per run; prefer the structural findings.
2. Add the load-sensitivity table above to `REPORT.md` §3 (currently only in this file).
3. Run `e2e/a11y.spec.ts` (`npm run e2e`) — the axe gate was not run; the Lighthouse a11y column
   is indicative only.
4. Decide F1's fix (module-scope work in route SFC chunks) and F3's fix (reserve history-section
   height until the `@/core/history` chunk resolves).
5. `modcost.mjs` and `trace.mjs` produced no usable data (REPORT.md §7) — fix or delete before a
   later lane trusts this directory.