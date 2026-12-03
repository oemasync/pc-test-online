// W5 perf audit: second static server instance on PERF_PORT+1 so the PWA deploy
// phase can use a fresh origin (the browser caches a 404 for a script URL with
// no revalidation headers, which would otherwise poison a later register()).
import './serve.mjs'