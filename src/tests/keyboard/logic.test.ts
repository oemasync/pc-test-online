import { describe, expect, it } from 'vitest'
import {
  avgPressMs,
  chatterSuspect,
  clearEvents,
  computeMetrics,
  createKeyboardState,
  MAX_EVENTS,
  pressKey,
  releaseKey,
  shouldPreventDefault,
  stepEscape,
} from './logic'
import { buildLayout } from './layout'

const layout = buildLayout('tkl', 'ansi')
const codes = new Set(layout.keys.map((k) => k.code))

function press(state: ReturnType<typeof createKeyboardState>, code: string, t: number, key = code) {
  return pressKey(state, code, key, t, codes)
}

describe('keyboard logic', () => {
  it('press marks tested, tracks held and counts rollover', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1)
    s = press(s, 'KeyB', 2)
    expect(s.pressed.has('KeyA')).toBe(true)
    expect(s.tested.has('KeyA')).toBe(true)
    expect(s.maxSimultaneous).toBe(2)
  })

  it('release removes from held but keeps tested', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1)
    s = releaseKey(s, 'KeyA', 'a', 5)
    expect(s.pressed.has('KeyA')).toBe(false)
    expect(s.tested.has('KeyA')).toBe(true)
  })

  it('records the hold duration on release', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 100)
    s = releaseKey(s, 'KeyA', 'a', 160)
    expect(s.pressDurations).toEqual([60])
    expect(avgPressMs(s)).toBe(60)
  })

  it('avgPressMs is null with no completed presses', () => {
    expect(avgPressMs(createKeyboardState())).toBeNull()
  })

  it('caps the event log', () => {
    let s = createKeyboardState()
    for (let i = 0; i < 25; i += 1) s = press(s, `Key${i}`, i)
    expect(s.recentEvents.length).toBe(MAX_EVENTS)
  })

  it('clearEvents empties only the log', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1)
    const cleared = clearEvents(s)
    expect(cleared.recentEvents).toEqual([])
    expect(cleared.tested.has('KeyA')).toBe(true)
  })

  it('buckets off-layout codes into extra', () => {
    let s = createKeyboardState()
    s = press(s, 'MediaPlayPause', 1, 'MediaPlayPause')
    expect(s.extra.has('MediaPlayPause')).toBe(true)
    expect(s.tested.has('MediaPlayPause')).toBe(true)
    // back on-layout clears the flag
    s = press(s, 'KeyA', 2)
    expect(s.extra.has('MediaPlayPause')).toBe(true)
  })

  it('tracks the fastest repeat and flags chatter under 30 ms', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1000)
    s = releaseKey(s, 'KeyA', 'a', 1010)
    s = press(s, 'KeyA', 1015)
    expect(s.fastestRepeatMs).toBe(15)
    expect(chatterSuspect(s)).toBe(true)
  })

  it('a slow repeat is not chatter', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1000)
    s = releaseKey(s, 'KeyA', 'a', 1100)
    s = press(s, 'KeyA', 1200)
    expect(s.fastestRepeatMs).toBe(200)
    expect(chatterSuspect(s)).toBe(false)
  })

  it('the fastest repeat only ever decreases', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 0)
    s = press(s, 'KeyA', 500)
    s = press(s, 'KeyA', 520)
    expect(s.fastestRepeatMs).toBe(20)
    s = press(s, 'KeyA', 900)
    expect(s.fastestRepeatMs).toBe(20)
  })

  it('computeMetrics reports coverage against scannable keys', () => {
    let s = createKeyboardState()
    s = press(s, 'KeyA', 1)
    const m = computeMetrics(s, layout)
    expect(m.tested).toBe(1)
    expect(m.total).toBe(layout.scannable.length)
    expect(m.coverage).toBeCloseTo((1 / layout.scannable.length) * 100, 5)
  })

  it('shouldPreventDefault covers scroll keys but not OS-reserved ones', () => {
    expect(shouldPreventDefault('Space')).toBe(true)
    expect(shouldPreventDefault('ArrowDown')).toBe(true)
    expect(shouldPreventDefault('Tab')).toBe(true)
    expect(shouldPreventDefault('Slash')).toBe(true)
    expect(shouldPreventDefault('KeyA')).toBe(false)
    expect(shouldPreventDefault('MetaLeft')).toBe(false)
    expect(shouldPreventDefault('PrintScreen')).toBe(false)
  })
})

describe('escape focus handling', () => {
  it('first Esc arms, second within 1 s escapes', () => {
    let r = stepEscape('idle', 1000, null)
    expect(r.state).toBe('armed')
    expect(r.escaped).toBe(false)
    r = stepEscape(r.state, 1500, r.armedAt)
    expect(r.escaped).toBe(true)
    expect(r.state).toBe('idle')
  })

  it('a slow second Esc re-arms instead of escaping', () => {
    let r = stepEscape('idle', 1000, null)
    r = stepEscape(r.state, 3000, r.armedAt)
    expect(r.escaped).toBe(false)
    expect(r.state).toBe('armed')
    expect(r.armedAt).toBe(3000)
  })
})
