import { test, expect } from '@playwright/test'

/**
 * Offline + service-worker update behaviour.
 *
 * The worker's strategy is "clean activate, network-first navigations" and is
 * documented at the top of public/sw.js. These tests pin the properties that
 * strategy promises:
 *
 *   1. A returning user can reload / and open module routes with the network
 *      gone (the precache is the fallback).
 *   2. A new deploy activates cleanly: the old precache is deleted on activate
 *      and only the new build's cache remains, so a returning user is not stuck
 *      on the old build and does not accumulate one cache per deploy.
 */

test('app works offline after service worker install', async ({ page, context }) => {
  await page.goto('/')
  await page.waitForFunction(() => 'serviceWorker' in navigator)
  await page.evaluate(() => navigator.serviceWorker.ready)

  // Allow the activated worker to take control of this page.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, {
    timeout: 15000,
  })

  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.overview')).toBeVisible()

  await page.goto('/test/keyboard')
  await expect(page).toHaveURL(/\/test\/keyboard/)
  await expect(page.getByTestId('pass-button')).toBeVisible()
})

test('offline reload works for two module routes', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, { timeout: 15000 })

  // Warm the module chunks into the runtime cache while the network is up.
  await page.goto('/test/keyboard')
  await expect(page.getByTestId('pass-button')).toBeVisible()
  await page.goto('/report')
  await page.locator('h1').first().waitFor({ state: 'visible' })

  await context.setOffline(true)
  for (const route of ['/test/keyboard', '/report']) {
    await page.goto(route)
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 15000 })
    await expect(page.locator('#app')).not.toBeEmpty()
  }
  await expect(page).toHaveURL(/\/report$/)
})

test('a new precache build id replaces the old caches', async ({ page }) => {
  await page.goto('/')
  const first = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    return caches.keys()
  })
  const firstBuild = first.find((k) => k.includes('precache-'))?.split('precache-')[1]
  expect(firstBuild, 'a precache exists after the first install').toBeTruthy()
  expect(first.filter((k) => k.includes('precache-'))).toHaveLength(1)

  // Simulate a new deploy: rewrite sw.js's build id and serve the patched body
  // for /sw.js. A blob: URL cannot register a worker, so the request is routed.
  const served = await page.evaluate(async () => (await fetch('/sw.js', { cache: 'reload' })).text())
  const bumped = served.replace(
    new RegExp(`pc-test-online-(precache|runtime)-${firstBuild}`, 'g'),
    (_m, kind: string) => `pc-test-online-${kind}-deadbeef`,
  )
  expect(bumped, 'the patched worker carries the new build id').toContain('deadbeef')

  await page.route('**/sw.js', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: bumped,
      headers: { 'Service-Worker-Allowed': '/' },
    }),
  )

  // The new worker installs and activates; activate deletes every other cache.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    await reg?.update()
  })
  await page.waitForTimeout(3000)

  const after = await page.evaluate(() => caches.keys())
  const precaches = after.filter((k) => k.includes('precache-'))
  expect(precaches, `only the new precache remains (was ${first.join(', ')})`).toEqual([
    'pc-test-online-precache-deadbeef',
  ])
})