import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Offline + service-worker update behaviour.
 *
 * The worker's strategy is "clean activate, network-first navigations" and is
 * documented at the top of public/sw.js. These tests pin the properties that
 * strategy promises:
 *
 *   1. A returning user can reload / and open module routes with the network
 *      gone (the precache is the fallback).
 *   2. theme-boot.js and the manifest are precached, so the first paint is
 *      already themed and the PWA is installable offline.
 *   3. A new deploy activates cleanly: the old precache is deleted on activate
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

test('theme-boot.js and the manifest are precached', async ({ page }) => {
  await page.goto('/')
  const precached = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    const names = await caches.keys()
    const precache = names.find((n) => n.includes('precache-'))
    if (!precache) return [] as string[]
    const cache = await caches.open(precache)
    const keys = await cache.keys()
    return keys.map((r) => new URL(r.url).pathname)
  })
  expect(precached).toContain('/theme-boot.js')
  expect(precached).toContain('/manifest.webmanifest')
  expect(precached).toContain('/index.html')
})

test('a new worker activation deletes the old build caches', async ({ page }) => {
  await page.goto('/')
  const first = await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    return caches.keys()
  })
  const firstBuild = first.find((k) => k.includes('precache-'))?.split('precache-')[1]
  expect(firstBuild, 'a precache exists after the first install').toBeTruthy()
  expect(first.filter((k) => k.includes('precache-'))).toHaveLength(1)

  // Seed a decoy cache that looks like a previous deploy's precache.
  await page.evaluate(async () => {
    const decoy = await caches.open('pc-test-online-precache-0000stale')
    await decoy.put('/index.html', new Response('old build'))
  })
  expect(await page.evaluate(() => caches.keys())).toContain('pc-test-online-precache-0000stale')

  // Simulate a new deploy: write a worker whose build id differs from the
  // installed one into dist/ (served by the preview server, gitignored, and
  // rebuilt before every run) and register it. Registering byte-identical
  // content at a new URL installs no new worker, so the bytes must differ.
  const served = await page.evaluate(async () =>
    (await fetch('/sw.js', { cache: 'reload' })).text(),
  )
  const bumped = served.replace(
    new RegExp(`pc-test-online-(precache|runtime)-${firstBuild}`, 'g'),
    (_m, kind: string) => `pc-test-online-${kind}-deadbeef`,
  )
  expect(bumped, 'the new worker carries a different build id').toContain('deadbeef')
  expect(bumped).not.toContain(`precache-${firstBuild}`)
  // skipWaiting() makes the new worker activate immediately instead of waiting
  // behind the old one (which a page load would otherwise keep registered).
  fs.writeFileSync(path.join('dist', 'sw-new.js'), `${bumped}\nself.skipWaiting()\n`)

  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw-new.js', { scope: '/' })
    await navigator.serviceWorker.ready
  })

  // The new worker's `activate` deletes every cache that is not one of ITS two
  // names: the decoy and the previous build's precache both go.
  await expect
    .poll(() => page.evaluate(() => caches.keys()), { timeout: 20000 })
    .not.toContain('pc-test-online-precache-0000stale')

  const after = await page.evaluate(() => caches.keys())
  expect(after).not.toContain('pc-test-online-precache-0000stale')
  expect(after).not.toContain(`pc-test-online-precache-${firstBuild}`)
  // The only precache left is the new build's.
  expect(after.filter((k) => k.includes('precache-'))).toEqual(['pc-test-online-precache-deadbeef'])
})
