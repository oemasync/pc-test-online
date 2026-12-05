import { describe, expect, it } from 'vitest'
import {
  ALL_KNOWN_CODES,
  applyLayoutMap,
  buildLayout,
  comboComplete,
  comboProgress,
  keyCount,
  LAYOUT_PRESETS,
  presetLabel,
  ROLLOVER_COMBOS,
  unitsFor,
} from './layout'

describe('keyboard layout', () => {
  it('full ANSI has 104 keys', () => {
    const l = buildLayout('full', 'ansi')
    expect(l.keys.length).toBe(104)
    // Win/Cmd (2) and Print Screen are OS-reserved
    expect(l.scannable.length).toBe(101)
  })

  it('full ISO adds one key (105)', () => {
    const ansi = buildLayout('full', 'ansi')
    const iso = buildLayout('full', 'iso')
    expect(iso.keys.length).toBe(ansi.keys.length + 1)
    expect(iso.keys.some((k) => k.code === 'IntlRo')).toBe(true)
    // the tall Enter is 2u high
    const enter = iso.keys.find((k) => k.code === 'Enter')
    expect(enter?.h).toBe(2)
  })

  it('TKL drops the numpad (87 keys)', () => {
    const tkl = buildLayout('tkl', 'ansi')
    expect(tkl.keys.length).toBe(87)
    expect(tkl.keys.some((k) => k.code.startsWith('Numpad'))).toBe(false)
    expect(tkl.keys.some((k) => k.code === 'ArrowUp')).toBe(true)
  })

  it('75% keeps arrows but drops numpad and function row gaps', () => {
    const l = buildLayout('75', 'ansi')
    expect(l.keys.some((k) => k.code === 'Numpad1')).toBe(false)
    expect(l.keys.some((k) => k.code === 'ArrowLeft')).toBe(true)
    expect(l.keys.some((k) => k.code === 'F12')).toBe(true)
    expect(l.keys.length).toBeLessThan(buildLayout('full', 'ansi').keys.length)
  })

  it('60% has no function row, nav cluster or numpad', () => {
    const l = buildLayout('60', 'ansi')
    expect(l.keys.some((k) => k.code === 'F1')).toBe(false)
    expect(l.keys.some((k) => k.code === 'ArrowUp')).toBe(false)
    expect(l.keys.some((k) => k.code.startsWith('Numpad'))).toBe(false)
    expect(l.keys.some((k) => k.code === 'Space')).toBe(true)
  })

  it('key widths match the brief', () => {
    const l = buildLayout('full', 'ansi')
    const byCode = new Map(l.keys.map((k) => [k.code, k]))
    expect(byCode.get('Tab')?.w).toBe(1.5)
    expect(byCode.get('CapsLock')?.w).toBe(1.75)
    expect(byCode.get('ShiftLeft')?.w).toBe(2.25)
    expect(byCode.get('ShiftRight')?.w).toBe(2.75)
    expect(byCode.get('Enter')?.w).toBe(2.25)
    expect(byCode.get('Backspace')?.w).toBe(2)
    expect(byCode.get('Space')?.w).toBe(6.25)
  })

  it('OS-reserved keys are flagged and excluded from coverage', () => {
    const l = buildLayout('full', 'ansi')
    expect(l.keys.find((k) => k.code === 'MetaLeft')?.os).toBe('win')
    expect(l.keys.find((k) => k.code === 'PrintScreen')?.os).toBe('printscreen')
    expect(l.scannable.every((k) => !k.os)).toBe(true)
  })

  it('preset labels are the four required', () => {
    expect(LAYOUT_PRESETS).toEqual(['full', 'tkl', '75', '60'])
    expect(presetLabel('full')).toBe('Full (104)')
    expect(presetLabel('tkl')).toBe('TKL (87)')
    expect(presetLabel('75')).toBe('75%')
    expect(presetLabel('60')).toBe('60%')
  })

  it('keyCount matches the layout', () => {
    for (const p of LAYOUT_PRESETS) {
      expect(keyCount(p, 'ansi')).toBe(buildLayout(p, 'ansi').scannable.length)
    }
  })

  it('applyLayoutMap overrides legends without changing geometry', () => {
    const l = buildLayout('tkl', 'ansi')
    const mapped = applyLayoutMap(l, { KeyA: 'q', KeyQ: 'a' })
    const a = mapped.keys.find((k) => k.code === 'KeyA')
    expect(a?.display).toBe('q')
    expect(a?.w).toBe(1)
    expect(mapped.keys.length).toBe(l.keys.length)
  })

  it('applyLayoutMap with an empty map is a no-op', () => {
    const l = buildLayout('tkl', 'ansi')
    expect(applyLayoutMap(l, {})).toBe(l)
  })

  it('every known code is unique', () => {
    expect(new Set(ALL_KNOWN_CODES).size).toBe(ALL_KNOWN_CODES.length)
  })

  it('no two keys on a layout overlap', () => {
    for (const p of LAYOUT_PRESETS) {
      for (const phys of ['ansi', 'iso'] as const) {
        const l = buildLayout(p, phys)
        for (let i = 0; i < l.keys.length; i += 1) {
          for (let j = i + 1; j < l.keys.length; j += 1) {
            const a = l.keys[i]!
            const b = l.keys[j]!
            const overlapX = a.x < b.x + b.w && b.x < a.x + a.w
            const overlapY = a.y < b.y + b.h && b.y < a.y + a.h
            expect(overlapX && overlapY, `${a.code} overlaps ${b.code} on ${p}/${phys}`).toBe(false)
          }
        }
      }
    }
  })

  it('full-size board is 22.5 units wide and every key fits inside it', () => {
    for (const phys of ['ansi', 'iso'] as const) {
      const l = buildLayout('full', phys)
      expect(l.units).toBe(22.5)
      for (const k of l.keys) {
        expect(k.x, `${k.code} starts left of the board`).toBeGreaterThanOrEqual(0)
        expect(k.x + k.w, `${k.code} runs past the ${l.units}u board`).toBeLessThanOrEqual(l.units)
      }
    }
  })

  it('preset widths in units are 22.5 / 21.5 / 15', () => {
    expect(unitsFor('full')).toBe(22.5)
    expect(unitsFor('tkl')).toBe(21.5)
    expect(unitsFor('75')).toBe(21.5)
    expect(unitsFor('60')).toBe(15)
  })

  it('function row clusters align above the nav cluster', () => {
    const l = buildLayout('full', 'ansi')
    const byCode = new Map(l.keys.map((k) => [k.code, k]))
    const pitch = 1.05
    // Esc, then F1-F4 / F5-F8 / F9-F12 in three groups of four.
    expect(byCode.get('Escape')?.x).toBe(0)
    expect(byCode.get('F1')?.x).toBe(1.3)
    expect(byCode.get('F4')?.x).toBeCloseTo(1.3 + 3 * pitch, 5)
    expect(byCode.get('F5')?.x).toBeGreaterThan(byCode.get('F4')!.x + byCode.get('F4')!.w)
    expect(byCode.get('F9')?.x).toBeGreaterThan(byCode.get('F8')!.x + byCode.get('F8')!.w)
    // PrtSc/ScrLk/Pause sit above the nav cluster, each 1u wide.
    const nav = l.keys.filter((k) => k.y === 0 && k.x >= 15.25 && k.x < 18.25)
    const prt = byCode.get('PrintScreen')!
    expect(prt.w).toBe(1)
    expect(prt.x).toBeGreaterThanOrEqual(15.25)
    expect(prt.x + prt.w).toBeLessThanOrEqual(18.25)
    expect(nav.length).toBe(3)
    // The last function key ends before the nav cluster starts.
    expect(byCode.get('F12')!.x + 1).toBeLessThan(prt.x)
  })
})

describe('rollover combos', () => {
  it('progress counts held keys', () => {
    const combo = ROLLOVER_COMBOS[0]!
    expect(comboProgress(combo, new Set(['KeyW']))).toEqual(['KeyW'])
    expect(comboComplete(combo, new Set(['KeyW']))).toBe(false)
    expect(comboComplete(combo, new Set(combo.codes))).toBe(true)
  })

  it('every combo has a distinct id and at least two keys', () => {
    const ids = ROLLOVER_COMBOS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of ROLLOVER_COMBOS) expect(c.codes.length).toBeGreaterThanOrEqual(2)
  })
})
