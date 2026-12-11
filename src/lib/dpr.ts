// Framework-free device-pixel-ratio helpers shared by core and test modules.
// No Vue imports and no src/core or src/tests imports: this is the neutral
// layer both sides may depend on, so neither core nor a test module needs to
// depend on the other for a DPR label.

/** A finite positive ratio passes through; anything else means unscaled (1). */
export function normalizeDevicePixelRatio(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1
}

/**
 * The one DPR formatter. A phone reports 2.5999999046325684, not 2.6, so
 * printing the raw value puts a float tail in the UI. Round to at most two
 * decimals and drop trailing zeros: 3 → "3x", 2.5 → "2.5x", 2.6 → "2.6x".
 */
export function formatDpr(dpr: number): string {
  const ratio = normalizeDevicePixelRatio(dpr)
  const rounded = Math.round(ratio * 100) / 100
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}x`
}
