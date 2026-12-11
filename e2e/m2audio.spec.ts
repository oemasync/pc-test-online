import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

// M2-audio: the phone/tablet flow for microphone and speakers, driven through
// real device emulation, the same descriptors e2e/profiles.spec.ts uses.
// Android/iOS share the gestures and viewports here; the branch under test is
// the detected profile (useDeviceProfile), not the platform. Descriptors are
// spelled out because `devices[...]` carries `defaultBrowserType`, which
// test.use refuses inside a describe group.
const IPHONE_15 = {
  viewport: { width: 393, height: 852 },
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
}
const PIXEL_7 = {
  viewport: { width: 412, height: 915 },
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2.6,
}

const BASE = process.env.E2E_BASE_PATH ?? '/'

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, 'horizontal overflow').toBeLessThanOrEqual(1)
}

for (const [name, device] of [
  ['iPhone 15', IPHONE_15],
  ['Pixel 7', PIXEL_7],
] as const) {
  test.describe(`microphone on ${name}`, () => {
    test.use(device)

    test('gesture permission, readable meter, touch record then play back', async ({ page }) => {
      const errors: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })

      await page.goto(`${BASE}test/microphone`)
      await expect(
        page.getByRole('heading', { name: 'Microphone Test', exact: true }),
      ).toBeVisible()

      // The phone permission copy is up BEFORE any tap, and nothing has
      // requested the microphone yet — the prompt comes from the gesture.
      const allow = page.getByTestId('allow-mic-button')
      await expect(allow).toBeVisible()
      await expect(page.locator('.kit-empty')).toContainText(
        'will ask for microphone access when you tap',
      )
      const big = await allow.boundingBox()
      expect(big?.height ?? 0, 'phone allow button height').toBeGreaterThanOrEqual(42)

      // The tap is the user gesture that carries getUserMedia (iOS).
      await allow.tap()
      await expect(page.locator('.mic__controls--touch')).toBeVisible()
      await expect(page.locator('.mic__scope .kit-segmented')).toHaveCount(0)
      await expectNoHorizontalScroll(page)

      // Deterministic level feed, same invariant as e2e/microphone.spec.ts:
      // the readout and the lit cells must agree, at phone width.
      await page.evaluate(() => {
        let frame = 0
        AnalyserNode.prototype.getFloatTimeDomainData = (array: Float32Array): void => {
          const loud = frame % 5 === 0
          frame += 1
          const amplitude = loud ? 0.355 : 0.001414
          for (let i = 0; i < array.length; i += 1) {
            array[i] = amplitude * Math.sin((2 * Math.PI * 997 * i) / 48000)
          }
        }
      })

      const meter = page.locator('.level-meter__readout')
      await expect(meter).toBeVisible()
      await expect
        .poll(
          async () => {
            const text = (await meter.textContent()) ?? ''
            const match = text.match(/-?\d+(?:\.\d+)?/)
            return match ? Number(match[0]) : -Infinity
          },
          { timeout: 20000, intervals: [100] },
        )
        .toBeGreaterThan(-60)
      await expect(page.locator('.vu__scale')).toBeHidden()

      const reading = () =>
        page.evaluate(() => {
          const text = document.querySelector('.level-meter__readout')?.textContent ?? ''
          const match = text.match(/-?\d+(?:\.\d+)?/)
          const on = document.querySelector('.kit-meter__cell--on')
          const off = document.querySelector('.kit-meter__cell:not(.kit-meter__cell--on)')
          return {
            dbfs: match ? Number(match[0]) : -Infinity,
            on: document.querySelectorAll('.kit-meter__cell--on').length,
            lit: on ? getComputedStyle(on).backgroundColor : '',
            unlit: off ? getComputedStyle(off).backgroundColor : '',
          }
        })
      let loudFrames = 0
      let darkLoudFrames = 0
      const deadline = Date.now() + 8000
      while (Date.now() < deadline) {
        await page.waitForTimeout(100)
        const r = await reading()
        if (r.dbfs > -20) {
          loudFrames += 1
          if (r.on < 20 || (r.on > 0 && r.lit === r.unlit)) darkLoudFrames += 1
        }
      }
      expect(loudFrames, 'the feed must produce frames above -20 dBFS').toBeGreaterThan(0)
      expect(darkLoudFrames, 'a loud frame must light cells in the lit colour').toBe(0)

      // Touch record → stop → play back, one column of big targets.
      await expect(page.locator('.recorder__touch-hint')).toContainText('Tap Record')
      const record = page.getByTestId('record-button')
      await record.scrollIntoViewIfNeeded()
      const recordBox = await record.boundingBox()
      expect(recordBox?.height ?? 0, 'phone record button height').toBeGreaterThanOrEqual(48)
      await record.tap()
      await expect(page.getByTestId('record-timer')).toBeVisible()
      await page.waitForTimeout(1200)
      await page.getByTestId('stop-button').tap()
      await expect(page.getByTestId('play-button')).toBeEnabled()
      const playBox = await page.getByTestId('play-button').boundingBox()
      expect(playBox?.height ?? 0, 'phone play button height').toBeGreaterThanOrEqual(48)
      await expect(page.locator('.recorder__touch-hint')).toContainText('Tap Play to listen back')
      await page.getByTestId('play-button').tap()
      await expectNoHorizontalScroll(page)

      const suggestion = page.locator('.tl__suggestion-text').first()
      await expect(suggestion).toContainText(/clearly/i, { timeout: 20000 })
      await page.getByRole('button', { name: 'Accept' }).scrollIntoViewIfNeeded()
      await page.getByRole('button', { name: 'Accept' }).tap()
      // The rail's status light is a drawer on a phone, so assert the pass on
      // the test page header badge instead (status.passed = "Passed").
      await expect(page.getByTestId('test-status')).toContainText('Passed')
      expect(errors).toEqual([])
    })
  })

  test.describe(`speakers on ${name}`, () => {
    test.use(device)

    test('one-column big play buttons, weak-stereo copy, scales kept', async ({ page }) => {
      const errors: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text())
      })

      await page.goto(`${BASE}test/speakers`)
      await expect(page.getByRole('heading', { name: 'Speakers Test', exact: true })).toBeVisible()

      // Advisory volume notice first, unchanged, and nothing is gated on it.
      await expect(page.getByTestId('lower-volume')).toBeVisible()
      await expect(page.getByTestId('play-left')).toBeEnabled()

      // Phone copy: left/right are still offered, with the weak-separation note.
      await expect(page.getByTestId('phone-stereo-note')).toBeVisible()
      await expect(page.getByTestId('phone-stereo-note')).toContainText(
        'Stereo separation may be weak on phones',
      )
      await expect(page.locator('.panel__hint').first()).toContainText(
        'separation may be weak. Play each side',
      )
      await expectNoHorizontalScroll(page)

      // One column of big targets: each play button is full width and tall.
      for (const id of ['play-left', 'play-right', 'play-both']) {
        const box = await page.getByTestId(id).boundingBox()
        expect(box?.height ?? 0, `${id} height`).toBeGreaterThanOrEqual(48)
        expect(box?.width ?? 0, `${id} width`).toBeGreaterThan(200)
      }

      // The existing scales still play: left, right, then both. tap() lands
      // quickly on a loaded host, so re-tap until the live label catches up
      // (the previous scale ends and re-pressing restarts it).
      const playAndPoll = async (id: string, label: string) => {
        for (let attempt = 0; attempt < 4; attempt += 1) {
          if ((await page.getByTestId('channel-playing').textContent()) === label) return
          await page.getByTestId(id).scrollIntoViewIfNeeded()
          await page.getByTestId(id).tap()
          await page.waitForTimeout(400)
        }
        await expect
          .poll(() => page.getByTestId('channel-playing').textContent(), { timeout: 20_000 })
          .toBe(label)
      }
      await playAndPoll('play-left', 'Playing left')
      await playAndPoll('play-right', 'Playing right')
      await playAndPoll('play-both', 'Playing both')

      await page.getByTestId('heard-left').scrollIntoViewIfNeeded()
      await page.getByTestId('heard-left').tap()
      await page.getByTestId('heard-right').tap()
      await expect(page.getByTestId('pass-button')).toBeEnabled()
      await page.getByTestId('pass-button').scrollIntoViewIfNeeded()
      await page.getByTestId('pass-button').tap()
      // Rail status light is drawer-only on a phone; use the header badge.
      await expect(page.getByTestId('test-status')).toContainText('Passed')
      expect(errors).toEqual([])
    })
  })
}
