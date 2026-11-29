// Framework-free logic for the display test module.
// No Vue imports, no src/core imports.

export const STANDARD_REFRESH_RATES: readonly number[] = [
    24, 30, 48, 50, 60, 75, 90, 100, 120, 144, 165, 170, 180, 200, 240, 280, 360, 480,
]

/** 5 s measurement window for the refresh-rate probe. */
export const REFRESH_WINDOW_MS = 5000

export const GAMUT_RAMPS = {
    horizontal: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
    vertical: 'linear-gradient(180deg, #000000 0%, #ffffff 100%)',
    radial: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #000000 100%)',
} as const

export const UNIFORMITY_BLACK = '#000000'
export const SHARPNESS_COLORS = { background: '#ffffff', foreground: '#000000' }

export interface DisplayColor {
    name: string
    value: string
}

/** Fullscreen colour cycle for the dead/stuck pixel test. */
export const DISPLAY_COLORS: readonly DisplayColor[] = [
    { name: 'black', value: '#000000' },
    { name: 'white', value: '#ffffff' },
    { name: 'red', value: '#ff0000' },
    { name: 'green', value: '#00ff00' },
    { name: 'blue', value: '#0000ff' },
    { name: 'gray50', value: '#808080' },
    { name: 'cyan', value: '#00ffff' },
    { name: 'magenta', value: '#ff00ff' },
    { name: 'yellow', value: '#ffff00' },
]

export interface UniformityScreen {
    name: string
    value: string
}

/** Flat fields for the uniformity test. */
export const UNIFORMITY_SCREENS: readonly UniformityScreen[] = [
    { name: 'black', value: '#000000' },
    { name: 'darkGray10', value: '#1a1a1a' },
    { name: 'midGray50', value: '#808080' },
]

export interface GradientScreen {
    name: string
    value: string
    stepped?: boolean
}

/** 8-bit ramps plus a stepped 32-band ramp shown side by side. */
export const GRADIENT_SCREENS: readonly GradientScreen[] = [
    { name: 'grayscale', value: 'linear-gradient(90deg, #000 0%, #fff 100%)' },
    { name: 'red', value: 'linear-gradient(90deg, #000 0%, #f00 100%)' },
    { name: 'green', value: 'linear-gradient(90deg, #000 0%, #0f0 100%)' },
    { name: 'blue', value: 'linear-gradient(90deg, #000 0%, #00f 100%)' },
    { name: 'stepped32', value: 'linear-gradient(90deg, #000 0%, #fff 100%)', stepped: true },
]

export interface SharpnessScreen {
    name: string
}

export const SHARPNESS_PATTERNS: readonly SharpnessScreen[] = [
    { name: 'checkerboard' },
    { name: 'lines' },
    { name: 'text' },
]

export type DefectKind = 'deadPixel' | 'uniformity' | 'banding' | 'sharpness'

export interface DefectMark {
    screen: string
    kind: DefectKind
}

export interface ColorSequenceState {
    index: number
}

export type ColorSequenceEvent =
    | { type: 'next' }
    | { type: 'previous' }
    | { type: 'select'; index: number }

export function createColorSequenceState(index: number): ColorSequenceState {
    const clamped = index < 0 ? 0 : index >= DISPLAY_COLORS.length ? DISPLAY_COLORS.length - 1 : index
    return { index: clamped }
}

export function nextColorIndex(current: number): number {
    return (current + 1) % DISPLAY_COLORS.length
}

export function previousColorIndex(current: number): number {
    return (current - 1 + DISPLAY_COLORS.length) % DISPLAY_COLORS.length
}

export function selectColorIndex(index: number): number {
    if (index < 0) return 0
    if (index > DISPLAY_COLORS.length - 1) return DISPLAY_COLORS.length - 1
    return index
}

export function advanceColorSequence(
    state: ColorSequenceState,
    event: ColorSequenceEvent,
): ColorSequenceState {
    switch (event.type) {
        case 'next':
            return { index: nextColorIndex(state.index) }
        case 'previous':
            return { index: previousColorIndex(state.index) }
        case 'select':
            return { index: selectColorIndex(event.index) }
        default: {
            const _exhaustive: never = event
            throw new Error(`Unhandled event: ${String(_exhaustive)}`)
        }
    }
}

export function colorAt(index: number): DisplayColor {
    return DISPLAY_COLORS[index] ?? DISPLAY_COLORS[0]!
}

export function frameIntervalsFromTimestamps(timestamps: readonly number[]): number[] {
    const intervals: number[] = []
    for (let i = 1; i < timestamps.length; i += 1) {
        const prev = timestamps[i - 1]
        const cur = timestamps[i]
        if (prev === undefined || cur === undefined) continue
        const d = cur - prev
        if (d > 0 && Number.isFinite(d)) intervals.push(d)
    }
    return intervals
}

export function removeOutlierIntervals(intervals: readonly number[]): number[] {
    if (intervals.length < 3) return [...intervals]
    const sorted = [...intervals].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const median =
        sorted.length % 2 === 1
            ? (sorted[mid] ?? 0)
            : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
    const kept = intervals.filter((v) => Math.abs(v - median) <= median * 0.5)
    return kept.length >= 2 ? kept : [...intervals]
}

export interface RefreshRateEstimate {
    medianIntervalMs: number
    estimatedHz: number
    nearestStandardHz: number
    sampleCount: number
    rejectedCount: number
    /** Dropped frames: intervals longer than 1.5x the median. */
    droppedFrames: number
    frameJitterMs: number
    windowMs: number
}

export function estimateRefreshRate(intervals: readonly number[]): RefreshRateEstimate {
    const cleaned = intervals
    const sorted = [...cleaned].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const medianIntervalMs =
        sorted.length === 0
            ? 0
            : sorted.length % 2 === 1
              ? (sorted[mid] ?? 0)
              : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
    const estimatedHz = medianIntervalMs > 0 ? 1000 / medianIntervalMs : 0
    const stats = jitterStats(cleaned)
    // Dropped frames are counted on the raw stream: a doubled frame is exactly
    // the event the technician needs to see, even though the median rejects it.
    const droppedFrames =
        medianIntervalMs > 0
            ? intervals.filter((v) => v > medianIntervalMs * 1.5).length
            : 0
    const span = cleaned.length > 1 ? cleaned.reduce((a, b) => a + b, 0) : 0
    return {
        medianIntervalMs,
        estimatedHz,
        nearestStandardHz: nearestStandardRate(estimatedHz),
        sampleCount: intervals.length,
        rejectedCount: intervals.length - removeOutlierIntervals(intervals).length,
        droppedFrames,
        frameJitterMs: stats.standardDeviationMs,
        windowMs: span,
    }
}

export function nearestStandardRate(hz: number): number {
    let best = STANDARD_REFRESH_RATES[0] ?? 60
    let bestDiff = Infinity
    for (const r of STANDARD_REFRESH_RATES) {
        const d = Math.abs(r - hz)
        if (d < bestDiff) {
            bestDiff = d
            best = r
        }
    }
    return best
}

export interface JitterStats {
    count: number
    averageMs: number
    standardDeviationMs: number
    minMs: number
    maxMs: number
}

export function jitterStats(intervals: readonly number[]): JitterStats {
    if (intervals.length === 0) {
        return { count: 0, averageMs: 0, standardDeviationMs: 0, minMs: 0, maxMs: 0 }
    }
    const sum = intervals.reduce((a, b) => a + b, 0)
    const avg = sum / intervals.length
    const variance =
        intervals.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / intervals.length
    return {
        count: intervals.length,
        averageMs: avg,
        standardDeviationMs: Math.sqrt(variance),
        minMs: Math.min(...intervals),
        maxMs: Math.max(...intervals),
    }
}

export type ColorGamut = 'srgb' | 'p3' | 'rec2020'
export type DynamicRange = 'standard' | 'high'

export interface DisplayCapability {
    dynamicRange: DynamicRange
    colorGamut: ColorGamut
}

export interface MediaQuerySnapshot {
    dynamicRangeHigh: boolean
    colorGamutP3: boolean
    colorGamutRec2020: boolean
}

export function displayCapabilityFromMediaQueries(snapshot: MediaQuerySnapshot): DisplayCapability {
    let colorGamut: ColorGamut = 'srgb'
    if (snapshot.colorGamutP3) colorGamut = 'p3'
    if (snapshot.colorGamutRec2020) colorGamut = 'rec2020'
    return {
        dynamicRange: snapshot.dynamicRangeHigh ? 'high' : 'standard',
        colorGamut,
    }
}

export function normalizeDevicePixelRatio(value: number): number {
    return Number.isFinite(value) && value > 0 ? value : 1
}

/** Human label such as "2560×1440 @1.5x". */
export function formatResolution(width: number, height: number, dpr: number): string {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return '—'
    const ratio = normalizeDevicePixelRatio(dpr)
    const dprLabel = Number.isInteger(ratio) ? `${ratio}x` : `${ratio.toFixed(2)}x`
    return `${Math.round(width)}×${Math.round(height)} @${dprLabel}`
}

export interface DisplayDetailsInput {
    colorsTested: number
    defectsFound: number
    defectColors: readonly DisplayColor[]
    refresh?: RefreshRateEstimate
    jitter?: JitterStats
    capability?: DisplayCapability
    devicePixelRatio: number
    fullscreenSupported: boolean
    gradientBandingObserved: boolean
    backlightBleedObserved: boolean
    sharpnessDefectObserved: boolean
    resolution: string
    hdr: boolean
    gamut: ColorGamut
}

export function buildDisplayDetails(
    input: DisplayDetailsInput,
): Record<string, string | number | boolean> {
    return {
        colorsTested: input.colorsTested,
        defectsFound: input.defectsFound,
        defectColors: input.defectColors.map((c) => c.name).join(', '),
        refreshRateHz: input.refresh?.estimatedHz ?? 0,
        nearestStandardRefreshRateHz: input.refresh?.nearestStandardHz ?? 0,
        frameSampleCount: input.refresh?.sampleCount ?? 0,
        rejectedFrameCount: input.refresh?.rejectedCount ?? 0,
        medianFrameIntervalMs: input.refresh?.medianIntervalMs ?? 0,
        jitterMs: input.refresh?.frameJitterMs ?? input.jitter?.standardDeviationMs ?? 0,
        droppedFrames: input.refresh?.droppedFrames ?? 0,
        minFrameIntervalMs: input.jitter?.minMs ?? 0,
        maxFrameIntervalMs: input.jitter?.maxMs ?? 0,
        dynamicRange: input.capability?.dynamicRange ?? 'standard',
        colorGamut: input.gamut,
        hdr: input.hdr,
        resolution: input.resolution,
        devicePixelRatio: input.devicePixelRatio,
        fullscreenSupported: input.fullscreenSupported,
        gradientBandingObserved: input.gradientBandingObserved,
        backlightBleedObserved: input.backlightBleedObserved,
        sharpnessDefectObserved: input.sharpnessDefectObserved,
    }
}

/** Format a refresh estimate for the metric value, or an em dash. */
export function formatRefresh(hz: number | null | undefined): string {
    if (hz === null || hz === undefined || !Number.isFinite(hz) || hz <= 0) return '—'
    return hz.toFixed(1)
}

export function formatMs(ms: number | null | undefined): string {
    if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
    return ms.toFixed(2)
}

/** Build a CSS `linear-gradient` for the stepped banding ramp (hard-edged bands). */
export function steppedRampGradient(steps: number): string {
    const n = Math.max(2, Math.round(steps))
    const stops: string[] = []
    for (let i = 0; i < n; i += 1) {
        const level = Math.round((i / (n - 1)) * 255)
        const start = (i / n) * 100
        const end = ((i + 1) / n) * 100
        const colour = `rgb(${level} ${level} ${level})`
        stops.push(`${colour} ${start}% ${end}%`)
    }
    return `linear-gradient(90deg, ${stops.join(', ')})`
}