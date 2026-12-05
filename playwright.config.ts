import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 4173)

export default defineConfig({
  // One budget locally and in CI, on purpose. The loaded machine is the
  // developer's own, which may be heavily loaded, not the GitHub runner, so the
  // old 30s/5s local split against CI's 90s/15s made the same commit red here
  // and green there.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  testDir: './e2e',
  fullyParallel: true,
  // Worker counts are unchanged: 4 local, 2 in CI.
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  // Retries are CI-only: a local retry hides the flake you are trying to
  // reproduce, and the CI job is the one that has to be deterministic.
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
        },
      },
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    // Same webServer budget locally and in CI: the build is the same work
    // either way, and a cold local build on a loaded host is the slow case.
    timeout: 600000,
  },
})
