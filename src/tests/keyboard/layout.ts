// Physical keyboard layout definitions for the keyboard test module.
// Pure data + pure helpers: no Vue, no DOM, no imports from src/core.
//
// Geometry is expressed in "units" (1u = one 1x1 key). Rows are laid out on a
// 22.5u board (the classic 15u ANSI alpha block + 3u nav gap + 4.5u numpad);
// a TKL/75% board is the same 22.5u with the numpad clipped off.

export type LayoutPreset = 'full' | 'tkl' | '75' | '60'
export type PhysicalLayout = 'ansi' | 'iso'

/** A key that can never be delivered to a web page (the OS keeps it). */
export type OsKeyKind = 'win' | 'fn' | 'printscreen'

export interface LayoutKey {
  code: string
  /** US-ANSI legend, used whenever the real layout map is unavailable. */
  label: string
  /** Legend actually drawn: the layout-map character when one is known. */
  display?: string
  /** Width in units (1u = 1). */
  w: number
  /** Height in units; only the ISO Enter is taller than 1u. */
  h: number
  /** Column offset in units. */
  x: number
  /** Row offset in units. */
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
  /** Board size in units. */
  units: number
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
  key('Backspace', 'Backspace', 13, 1, { w: 2 }),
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
  // ISO: the Enter is tall (2u) and the right Shift gives up the width.
  key('Enter', 'Enter', 13.25, 3, { w: 1.75, h: 2 }),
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
  key('IntlRo', 'Ro', 1.25, 4),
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
  key('ShiftRight', 'Shift', 12.25, 4, { w: 1.0 }),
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

const BOTTOM_ROW_ISO: LayoutKey[] = [
  key('ControlLeft', 'Ctrl', 0, 5, { w: 1.25 }),
  key('MetaLeft', 'Win', 1.25, 5, { w: 1.25, os: 'win' }),
  key('AltLeft', 'Alt', 2.5, 5, { w: 1.25 }),
  key('Space', 'Space', 3.75, 5, { w: 6.25 }),
  key('AltRight', 'Alt', 10, 5, { w: 1.25 }),
  key('MetaRight', 'Win', 11.25, 5, { w: 1.25, os: 'win' }),
  key('ContextMenu', 'Menu', 12.5, 5, { w: 1.25 }),
  key('ControlRight', 'Ctrl', 13.75, 5, { w: 1.25 }),
]

// ---------- function row (16 keys over 15u + 3u nav gap) ----------

const FUNCTION_ROW: LayoutKey[] = [
  key('Escape', 'Esc', 0, 0),
  // 12 F-keys at 1u on a 1.1u pitch, then PrtSc/ScrLk/Pause at 0.5u each.
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n, i) =>
    key(`F${n}`, `F${n}`, 1.1 + i * 1.1, 0),
  ),
  key('PrintScreen', 'PrtSc', 14.3, 0, { w: 0.5, os: 'printscreen' }),
  key('ScrollLock', 'ScrLk', 14.8, 0, { w: 0.5 }),
  key('Pause', 'Pause', 15.3, 0, { w: 0.5 }),
]

// ---------- navigation cluster (3u) and numpad (4.5u) ----------

const NAV_KEYS: LayoutKey[] = [
  key('Insert', 'Ins', 15, 1.5),
  key('Home', 'Home', 16, 1.5),
  key('PageUp', 'PgUp', 17, 1.5),
  key('Delete', 'Del', 15, 2.5),
  key('End', 'End', 16, 2.5),
  key('PageDown', 'PgDn', 17, 2.5),
  key('ArrowUp', '↑', 16, 3.5),
  key('ArrowLeft', '←', 15, 4.5),
  key('ArrowDown', '↓', 16, 4.5),
  key('ArrowRight', '→', 17, 4.5),
]

const NUMPAD_KEYS: LayoutKey[] = [
  key('NumLock', 'Num', 18.5, 1.5),
  key('NumpadDivide', '/', 19.5, 1.5),
  key('NumpadMultiply', '*', 20.5, 1.5),
  key('NumpadSubtract', '−', 21.5, 1.5),
  key('Numpad7', '7', 18.5, 2.5),
  key('Numpad8', '8', 19.5, 2.5),
  key('Numpad9', '9', 20.5, 2.5),
  key('NumpadAdd', '+', 21.5, 2.5, { h: 2 }),
  key('Numpad4', '4', 18.5, 3.5),
  key('Numpad5', '5', 19.5, 3.5),
  key('Numpad6', '6', 20.5, 3.5),
  key('Numpad1', '1', 18.5, 4.5),
  key('Numpad2', '2', 19.5, 4.5),
  key('Numpad3', '3', 20.5, 4.5),
  key('NumpadEnter', 'Enter', 21.5, 4.5, { h: 2 }),
  key('Numpad0', '0', 18.5, 5.5, { w: 2 }),
  key('NumpadDecimal', '.', 20.5, 5.5),
]

/** Navigation cluster for the 75% preset: the numpad columns, arrows only. */
const NAV_KEYS_75: LayoutKey[] = [
  key('Insert', 'Ins', 18.5, 1.5),
  key('Home', 'Home', 19.5, 1.5),
  key('PageUp', 'PgUp', 20.5, 1.5),
  key('Delete', 'Del', 18.5, 2.5),
  key('End', 'End', 19.5, 2.5),
  key('PageDown', 'PgDn', 20.5, 2.5),
  key('ArrowUp', '↑', 19.5, 3.5),
  key('ArrowLeft', '←', 18.5, 4.5),
  key('ArrowDown', '↓', 19.5, 4.5),
  key('ArrowRight', '→', 20.5, 4.5),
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
  const keys = rows.flatMap((r) => r.keys).map((k) =>
    k.display === undefined && ISO_EXTRA_LABELS[k.code] ? { ...k, display: ISO_EXTRA_LABELS[k.code] } : k,
  )
  const scannable = keys.filter((k) => !k.os)
  const units = preset === '60' ? 15 : preset === '75' ? 21.5 : 22.5
  const finalRows = rows.map((r) => ({ ...r, keys: r.keys.map((k) => keys.find((x) => x.code === k.code) ?? k) }))
  return { preset, physical, units, rows: finalRows, keys, scannable }
}

/** Distinct physical key count, for the "87 / 104" readout. */
export function keyCount(preset: LayoutPreset, physical: PhysicalLayout): number {
  return buildLayout(preset, physical).scannable.length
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
export function applyLayoutMap(layout: KeyboardLayout, map: Record<string, string>): KeyboardLayout {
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