// Physical keyboard layout definitions for the keyboard test module.
// Pure data + pure helpers: no Vue, no DOM, no imports from src/core.
//
// Geometry is expressed in "units" (1u = one 1x1 key). Every key carries an
// absolute x/y/w/h in units, so the board can be drawn as an absolutely
// positioned grid whose 1u is containerWidth / layout.units. Nothing is
// auto-flowed, so no key is ever squeezed narrower than its real width.
//
// Full-size ANSI board (22.5u × 6u):
//
//   main alpha block   0 .. 15      (15u)
//   cluster gap        15 .. 15.25  (0.25u)
//   navigation cluster 15.25 .. 18.25 (3u)
//   cluster gap        18.25 .. 18.5 (0.25u)
//   numpad             18.5 .. 22.5 (4u)
//
// The function row spans the main block plus the navigation cluster, with the
// PrtSc/ScrLk/Pause trio sitting directly above the nav cluster.

export type LayoutPreset = 'full' | 'tkl' | '75' | '60'
export type PhysicalLayout = 'ansi' | 'iso'

/** A key that can never be delivered to a web page (the OS keeps it). */
export type OsKeyKind = 'win' | 'fn' | 'printscreen'

export interface LayoutKey {
  code: string
  /** Short legend that always fits the keycap (never ellipsised). */
  label: string
  /** Legend actually drawn: the layout-map character when one is known. */
  display?: string
  /** Width in units (1u = 1). */
  w: number
  /** Height in units; only the ISO Enter is taller than 1u. */
  h: number
  /** Left edge in units. */
  x: number
  /** Top edge in units. */
  y: number
  /** Present on this physical layout. */
  os?: OsKeyKind
}

export interface LayoutRow {
  /** Row name, for grouping/aria only. */
  id: string
  y: number
  keys: LayoutKey[]
}

export interface KeyboardLayout {
  preset: LayoutPreset
  physical: PhysicalLayout
  /** Board width in units. */
  units: number
  /** Board height in units. */
  unitHeight: number
  rows: LayoutRow[]
  /** Every key in reading order. */
  keys: LayoutKey[]
  /** Keys that count towards coverage (OS-reserved keys excluded). */
  scannable: LayoutKey[]
}

interface KeyOpts {
  w?: number
  h?: number
  os?: OsKeyKind
  display?: string
}

function key(code: string, label: string, x: number, y: number, opts: KeyOpts = {}): LayoutKey {
  const k: LayoutKey = { code, label, w: opts.w ?? 1, h: opts.h ?? 1, x, y }
  if (opts.os) k.os = opts.os
  if (opts.display) k.display = opts.display
  return k
}

// ---------- cluster geometry ----------

/** Left edge of the navigation cluster. */
export const NAV_X = 15.25
/** Left edge of the numpad. */
export const NUM_X = 18.5
/** Total board width of a full-size board. */
export const FULL_UNITS = 22.5
/** Total board height: function row + 5 alpha rows. */
export const BOARD_UNITS_H = 6

// ---------- the ANSI alpha block (rows 1..5, 15u wide) ----------

const NUMBER_ROW: LayoutKey[] = [
  key('Backquote', '`', 0, 1),
  key('Digit1', '1', 1, 1),
  key('Digit2', '2', 2, 1),
  key('Digit3', '3', 3, 1),
  key('Digit4', '4', 4, 1),
  key('Digit5', '5', 5, 1),
  key('Digit6', '6', 6, 1),
  key('Digit7', '7', 7, 1),
  key('Digit8', '8', 8, 1),
  key('Digit9', '9', 9, 1),
  key('Digit0', '0', 10, 1),
  key('Minus', '-', 11, 1),
  key('Equal', '=', 12, 1),
  // 2u wide, so the legend fits; the glyph is used for the narrow fallback.
  key('Backspace', '⌫', 13, 1, { w: 2 }),
]

const QWERTY_ROW: LayoutKey[] = [
  key('Tab', 'Tab', 0, 2, { w: 1.5 }),
  key('KeyQ', 'Q', 1.5, 2),
  key('KeyW', 'W', 2.5, 2),
  key('KeyE', 'E', 3.5, 2),
  key('KeyR', 'R', 4.5, 2),
  key('KeyT', 'T', 5.5, 2),
  key('KeyY', 'Y', 6.5, 2),
  key('KeyU', 'U', 7.5, 2),
  key('KeyI', 'I', 8.5, 2),
  key('KeyO', 'O', 9.5, 2),
  key('KeyP', 'P', 10.5, 2),
  key('BracketLeft', '[', 11.5, 2),
  key('BracketRight', ']', 12.5, 2),
  key('Backslash', '\\', 13.5, 2, { w: 1.5 }),
]

const HOME_ROW_ANSI: LayoutKey[] = [
  key('CapsLock', 'Caps', 0, 3, { w: 1.75 }),
  key('KeyA', 'A', 1.75, 3),
  key('KeyS', 'S', 2.75, 3),
  key('KeyD', 'D', 3.75, 3),
  key('KeyF', 'F', 4.75, 3),
  key('KeyG', 'G', 5.75, 3),
  key('KeyH', 'H', 6.75, 3),
  key('KeyJ', 'J', 7.75, 3),
  key('KeyK', 'K', 8.75, 3),
  key('KeyL', 'L', 9.75, 3),
  key('Semicolon', ';', 10.75, 3),
  key('Quote', "'", 11.75, 3),
  key('Enter', 'Enter', 12.75, 3, { w: 2.25 }),
]

// ISO: the Enter is tall (2u) and narrow (1.5u), so the right Shift gives up
// the width underneath it. The home row therefore ends 0.75u short of the
// Enter, which is exactly how a real ISO board looks.
const HOME_ROW_ISO: LayoutKey[] = [
  key('CapsLock', 'Caps', 0, 3, { w: 1.75 }),
  key('KeyA', 'A', 1.75, 3),
  key('KeyS', 'S', 2.75, 3),
  key('KeyD', 'D', 3.75, 3),
  key('KeyF', 'F', 4.75, 3),
  key('KeyG', 'G', 5.75, 3),
  key('KeyH', 'H', 6.75, 3),
  key('KeyJ', 'J', 7.75, 3),
  key('KeyK', 'K', 8.75, 3),
  key('KeyL', 'L', 9.75, 3),
  key('Semicolon', ';', 10.75, 3),
  key('Quote', "'", 11.75, 3),
  key('Enter', 'Enter', 13.5, 3, { w: 1.5, h: 2 }),
]

const SHIFT_ROW_ANSI: LayoutKey[] = [
  key('ShiftLeft', 'Shift', 0, 4, { w: 2.25 }),
  key('KeyZ', 'Z', 2.25, 4),
  key('KeyX', 'X', 3.25, 4),
  key('KeyC', 'C', 4.25, 4),
  key('KeyV', 'V', 5.25, 4),
  key('KeyB', 'B', 6.25, 4),
  key('KeyN', 'N', 7.25, 4),
  key('KeyM', 'M', 8.25, 4),
  key('Comma', ',', 9.25, 4),
  key('Period', '.', 10.25, 4),
  key('Slash', '/', 11.25, 4),
  key('ShiftRight', 'Shift', 12.25, 4, { w: 2.75 }),
]

const SHIFT_ROW_ISO: LayoutKey[] = [
  key('ShiftLeft', 'Shift', 0, 4, { w: 1.25 }),
  // The extra ISO key next to the left shift.
  key('IntlRo', 'Ro', 1.25, 4, { w: 1 }),
  key('KeyZ', 'Z', 2.25, 4),
  key('KeyX', 'X', 3.25, 4),
  key('KeyC', 'C', 4.25, 4),
  key('KeyV', 'V', 5.25, 4),
  key('KeyB', 'B', 6.25, 4),
  key('KeyN', 'N', 7.25, 4),
  key('KeyM', 'M', 8.25, 4),
  key('Comma', ',', 9.25, 4),
  key('Period', '.', 10.25, 4),
  key('Slash', '/', 11.25, 4),
  // Shortened so the tall Enter's lower half owns 13.5..15.
  key('ShiftRight', 'Shift', 12.25, 4, { w: 1.25 }),
]

const BOTTOM_ROW_ANSI: LayoutKey[] = [
  key('ControlLeft', 'Ctrl', 0, 5, { w: 1.25 }),
  key('MetaLeft', 'Win', 1.25, 5, { w: 1.25, os: 'win' }),
  key('AltLeft', 'Alt', 2.5, 5, { w: 1.25 }),
  key('Space', 'Space', 3.75, 5, { w: 6.25 }),
  key('AltRight', 'Alt', 10, 5, { w: 1.25 }),
  key('MetaRight', 'Win', 11.25, 5, { w: 1.25, os: 'win' }),
  key('ContextMenu', 'Menu', 12.5, 5, { w: 1.25 }),
  key('ControlRight', 'Ctrl', 13.75, 5, { w: 1.25 }),
]

const BOTTOM_ROW_ISO: LayoutKey[] = BOTTOM_ROW_ANSI

// ---------- function row ----------
//
// Esc, 1u gap, F1-F4, 0.5u gap, F5-F8, 0.5u gap, F9-F12 (ends at 15u, the
// right edge of the main block), then PrtSc/ScrLk/Pause above the nav cluster.

const FUNCTION_ROW: LayoutKey[] = [
  key('Escape', 'Esc', 0, 0),
  // Three clusters of four, each 1u wide on a 1.05u pitch, with a real gap
  // between clusters so no two function keys ever touch.
  ...[1, 2, 3, 4].map((n) => key(`F${n}`, `F${n}`, 1.3 + (n - 1) * 1.05, 0)),
  ...[5, 6, 7, 8].map((n) => key(`F${n}`, `F${n}`, 5.85 + (n - 5) * 1.05, 0)),
  ...[9, 10, 11, 12].map((n) => key(`F${n}`, `F${n}`, 10.4 + (n - 9) * 1.05, 0)),
  key('PrintScreen', 'PrtSc', NAV_X, 0, { os: 'printscreen' }),
  key('ScrollLock', 'ScrLk', NAV_X + 1, 0),
  key('Pause', 'Pause', NAV_X + 2, 0),
]

// ---------- navigation cluster (3u) and numpad (4u) ----------

const NAV_KEYS: LayoutKey[] = [
  key('Insert', 'Ins', NAV_X, 1),
  key('Home', 'Home', NAV_X + 1, 1),
  key('PageUp', 'PgUp', NAV_X + 2, 1),
  key('Delete', 'Del', NAV_X, 2),
  key('End', 'End', NAV_X + 1, 2),
  key('PageDown', 'PgDn', NAV_X + 2, 2),
  key('ArrowUp', '↑', NAV_X + 1, 3),
  key('ArrowLeft', '←', NAV_X, 4),
  key('ArrowDown', '↓', NAV_X + 1, 4),
  key('ArrowRight', '→', NAV_X + 2, 4),
]

const NUMPAD_KEYS: LayoutKey[] = [
  key('NumLock', 'Num', NUM_X, 1),
  key('NumpadDivide', '/', NUM_X + 1, 1),
  key('NumpadMultiply', '*', NUM_X + 2, 1),
  key('NumpadSubtract', '−', NUM_X + 3, 1),
  key('Numpad7', '7', NUM_X, 2),
  key('Numpad8', '8', NUM_X + 1, 2),
  key('Numpad9', '9', NUM_X + 2, 2),
  key('NumpadAdd', '+', NUM_X + 3, 2, { h: 2 }),
  key('Numpad4', '4', NUM_X, 3),
  key('Numpad5', '5', NUM_X + 1, 3),
  key('Numpad6', '6', NUM_X + 2, 3),
  key('Numpad1', '1', NUM_X, 4),
  key('Numpad2', '2', NUM_X + 1, 4),
  key('Numpad3', '3', NUM_X + 2, 4),
  key('NumpadEnter', 'Ent', NUM_X + 3, 4, { h: 2 }),
  key('Numpad0', '0', NUM_X, 5, { w: 2 }),
  key('NumpadDecimal', '.', NUM_X + 2, 5),
]

/** Navigation cluster for the 75% preset: the numpad columns, arrows only. */
const NAV_KEYS_75: LayoutKey[] = [
  key('Insert', 'Ins', NUM_X, 1),
  key('Home', 'Home', NUM_X + 1, 1),
  key('PageUp', 'PgUp', NUM_X + 2, 1),
  key('Delete', 'Del', NUM_X, 2),
  key('End', 'End', NUM_X + 1, 2),
  key('PageDown', 'PgDn', NUM_X + 2, 2),
  key('ArrowUp', '↑', NUM_X + 1, 3),
  key('ArrowLeft', '←', NUM_X, 4),
  key('ArrowDown', '↓', NUM_X + 1, 4),
  key('ArrowRight', '→', NUM_X + 2, 4),
]

const PRESET_LABELS: Record<LayoutPreset, string> = {
  full: 'Full (104)',
  tkl: 'TKL (87)',
  '75': '75%',
  '60': '60%',
}

/** US legends for the extra keys ISO adds next to the alpha block. */
const ISO_EXTRA_LABELS: Record<string, string> = {
  IntlRo: 'Ro',
}

export function presetLabel(preset: LayoutPreset): string {
  return PRESET_LABELS[preset]
}

export const LAYOUT_PRESETS: LayoutPreset[] = ['full', 'tkl', '75', '60']

/** Board width in units for a preset. */
export function unitsFor(preset: LayoutPreset): number {
  if (preset === '60') return 15
  if (preset === '75' || preset === 'tkl') return NUM_X + 3
  return FULL_UNITS
}

export function buildLayout(preset: LayoutPreset, physical: PhysicalLayout): KeyboardLayout {
  const iso = physical === 'iso'
  const alpha: LayoutRow[] = [
    { id: 'fn', y: 0, keys: FUNCTION_ROW },
    { id: 'num', y: 1, keys: NUMBER_ROW },
    { id: 'qwerty', y: 2, keys: QWERTY_ROW },
    { id: 'home', y: 3, keys: iso ? HOME_ROW_ISO : HOME_ROW_ANSI },
    { id: 'shift', y: 4, keys: iso ? SHIFT_ROW_ISO : SHIFT_ROW_ANSI },
    { id: 'bottom', y: 5, keys: iso ? BOTTOM_ROW_ISO : BOTTOM_ROW_ANSI },
  ]

  let rows: LayoutRow[]
  if (preset === '60') {
    // Compact: no function row, no nav cluster, no numpad.
    rows = alpha.filter((r) => r.id !== 'fn')
  } else if (preset === '75') {
    rows = [...alpha, { id: 'nav', y: 0, keys: NAV_KEYS_75 }]
  } else {
    rows = [...alpha, { id: 'nav', y: 0, keys: NAV_KEYS }]
    if (preset === 'full') rows.push({ id: 'numpad', y: 0, keys: NUMPAD_KEYS })
  }

  // ISO's extra keys are not in the layout map, so they keep a fixed legend.
  const keys = rows
    .flatMap((r) => r.keys)
    .map((k) =>
      k.display === undefined && ISO_EXTRA_LABELS[k.code]
        ? { ...k, display: ISO_EXTRA_LABELS[k.code] }
        : k,
    )
  const scannable = keys.filter((k) => !k.os)
  const finalRows = rows.map((r) => ({
    ...r,
    keys: r.keys.map((k) => keys.find((x) => x.code === k.code) ?? k),
  }))
  return {
    preset,
    physical,
    units: unitsFor(preset),
    unitHeight: BOARD_UNITS_H,
    rows: finalRows,
    keys,
    scannable,
  }
}

/** Distinct physical key count, for the "87 / 104" readout. */
export function keyCount(preset: LayoutPreset, physical: PhysicalLayout): number {
  return buildLayout(preset, physical).scannable.length
}

/** Bounding box of a key, in units. */
export function keyBox(k: LayoutKey): { x: number; y: number; w: number; h: number } {
  return { x: k.x, y: k.y, w: k.w, h: k.h }
}

/** True when two keys' unit boxes intersect (used by the geometry test). */
export function keysOverlap(a: LayoutKey, b: LayoutKey): boolean {
  const ax2 = a.x + a.w
  const ay2 = a.y + a.h
  const bx2 = b.x + b.w
  const by2 = b.y + b.h
  return a.x < bx2 && b.x < ax2 && a.y < by2 && b.y < ay2
}

/** The rightmost edge any key reaches, in units. */
export function extentUnits(layout: KeyboardLayout): number {
  let max = 0
  for (const k of layout.keys) max = Math.max(max, k.x + k.w)
  return max
}

// ---------- live layout-map labels ----------

interface KeyboardLayoutMapLike {
  get: (code: string) => string | undefined
}

interface NavigatorWithKeyboard {
  keyboard?: { getLayoutMap?: () => Promise<KeyboardLayoutMapLike> }
}

/**
 * Read the user's real legends from `navigator.keyboard.getLayoutMap()`.
 * Returns an empty map when the API is missing or rejects (Firefox/Safari, or a
 * permission denial); callers then fall back to the US legends.
 */
export async function readLayoutMap(): Promise<Record<string, string>> {
  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithKeyboard) : undefined
  const keyboard = nav?.keyboard
  const getLayoutMap = keyboard?.getLayoutMap
  if (!keyboard || typeof getLayoutMap !== 'function') return {}
  try {
    const map = await getLayoutMap.call(keyboard)
    const out: Record<string, string> = {}
    for (const k of ALL_KNOWN_CODES) {
      const label = map.get(k)
      if (typeof label === 'string' && label.length > 0) out[k] = label
    }
    return out
  } catch {
    return {}
  }
}

/** Apply layout-map labels to a layout, returning a new layout. */
export function applyLayoutMap(
  layout: KeyboardLayout,
  map: Record<string, string>,
): KeyboardLayout {
  if (Object.keys(map).length === 0) return layout
  const rows = layout.rows.map((r) => ({
    ...r,
    keys: r.keys.map((k) => {
      const label = map[k.code]
      return label ? { ...k, display: label } : k
    }),
  }))
  const keys = rows.flatMap((r) => r.keys)
  return { ...layout, rows, keys }
}

/** Every code any preset can produce, used to probe the layout map once. */
export const ALL_KNOWN_CODES: string[] = Array.from(
  new Set(
    [...buildLayout('full', 'ansi').keys, ...buildLayout('full', 'iso').keys].map((k) => k.code),
  ),
)

// ---------- rollover check combos ----------

export interface RolloverCombo {
  id: string
  /** i18n key suffix under tests.keyboard.rollover.combos.<id> */
  labelKey: string
  codes: string[]
}

export const ROLLOVER_COMBOS: RolloverCombo[] = [
  {
    id: 'wasd',
    labelKey: 'tests.keyboard.rollover.combos.wasd',
    codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD'],
  },
  {
    id: 'shiftSpace',
    labelKey: 'tests.keyboard.rollover.combos.shiftSpace',
    codes: ['ShiftLeft', 'Space'],
  },
  {
    id: 'qwerAsdf',
    labelKey: 'tests.keyboard.rollover.combos.qwerAsdf',
    codes: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF'],
  },
]

/** Which of a combo's keys are currently held. */
export function comboProgress(combo: RolloverCombo, held: ReadonlySet<string>): string[] {
  return combo.codes.filter((c) => held.has(c))
}

export function comboComplete(combo: RolloverCombo, held: ReadonlySet<string>): boolean {
  return comboProgress(combo, held).length === combo.codes.length
}
