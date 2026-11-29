# Security Policy

## Supported version

Only the latest release on `main` is supported with security updates.

## Reporting a vulnerability

Please do not open public issues for security vulnerabilities.

Report privately via GitHub's private vulnerability reporting for this repository, or contact the
maintainer. Include steps to reproduce and affected versions.

## Scope

This is a fully client-side application. There is no backend and no data collection; reports about
the hosting infrastructure or third-party dependencies are still welcome.

## Application security properties

- **No outbound traffic.** The app makes no `fetch`/XHR/WebSocket calls and loads no third-party
  assets; fonts and icons are bundled. `npm run csp-check` fails if a page ever violates the policy.
- **Content Security Policy** is defined once in `nginx/security-headers.conf` and included from
  `nginx/default.conf`: `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`,
  `base-uri 'self'`, `form-action 'self'`, with `worker-src`/`media-src` widened only for the
  benchmark workers and local media streams.
- **Permissions** are narrowed by a `Permissions-Policy` header to the capabilities the app actually
  uses (camera, microphone, gamepad, fullscreen, accelerometer, gyroscope, magnetometer).
- **No secrets, no storage of personal data.** Results live in `sessionStorage`; history, theme and
  locale in `localStorage`. Nothing is transmitted.
- **Share links** carry the report in the URL fragment (`#r=…`), which browsers never send to a
  server. Treat a shared link as containing the data it shows.
- **Dependencies** are pinned in `package-lock.json`; CodeQL and dependency review run in CI.
