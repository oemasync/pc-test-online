// Framework-free logic for the system module. No Vue, no src/core imports.

export type SystemPhase = 'idle' | 'collecting' | 'ready' | 'error';

export type SystemEvent =
    { type: 'start' } | { type: 'success' } | { type: 'failure' } | { type: 'reset' };

export interface ParsedUserAgent {
    browser: string;
    os: string;
    architecture: string;
}

export interface GpuInfo {
    vendor: string;
    renderer: string;
}

// maxTouchPoints helps distinguish iPadOS 13+ (reports a Mac UA) from macOS.
export function parseUserAgent(ua: string, maxTouchPoints: number = 0): ParsedUserAgent {
    let browser = 'unknown';
    if (/EdgiOS\//.test(ua) || /Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\//.test(ua)) browser = 'Opera';
    else if (/CriOS\//.test(ua) || /Chrome\//.test(ua)) browser = 'Chrome';
    else if (/FxiOS\//.test(ua) || /Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Safari\//.test(ua)) browser = 'Safari';

    let os = 'unknown';
    if (/Windows NT/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
    else if (/CrOS/.test(ua)) os = 'ChromeOS';
    else if (/Mac OS X/.test(ua)) {
        if (maxTouchPoints > 1) os = 'iPadOS';
        else os = 'macOS';
    } else if (/Linux/.test(ua)) os = 'Linux';

    let architecture = 'unknown';
    // macOS UAs always say 'Intel Mac OS X' even on Apple Silicon; do not trust.
    if (os === 'macOS') {
        architecture = 'unknown';
    } else if (/WOW64|Win64|x86_64|amd64/i.test(ua)) {
        architecture = 'x64';
    } else if (/i386|i686|x86\b/i.test(ua)) {
        architecture = 'x86';
    } else if (/aarch64|arm64/i.test(ua)) {
        architecture = 'arm64';
    } else if (/armv7|arm/i.test(ua)) {
        architecture = 'arm';
    }

    return { browser, os, architecture };
}

// OS version from UA is unreliable (Chrome freezes 'Windows NT 10.0').
// Use userAgentData.platformVersion: >= 13 means Windows 11.
export function isWindows11(platform: string, platformVersion: string): boolean {
    if (platform !== 'Windows') return false;
    const major = Number.parseInt(platformVersion.split('.')[0] ?? '0', 10);
    return Number.isFinite(major) && major >= 13;
}

export function parseGpu(raw: string): GpuInfo {
    const trimmed = raw.trim();
    const angleMatch = trimmed.match(/^ANGLE\s*\((.*)\)$/i);
    if (!angleMatch) {
        return { vendor: 'unknown', renderer: trimmed };
    }
    const inner = angleMatch[1]!.trim();
    const parts = inner
        .split(',')
        .map(p => p.trim())
        .filter(p => p.length > 0);
    const vendor = parts.length >= 1 ? parts[0]! : 'unknown';
    const rawRenderer = parts.length >= 2 ? parts[1]! : '';

    let renderer = rawRenderer;
    // Metal renderer: 'ANGLE Metal Renderer: Apple M2'
    const metalMatch = renderer.match(/Metal Renderer:\s*(.+)$/i);
    if (metalMatch) renderer = metalMatch[1]!.trim();
    // Remove parenthesized device ids like (0x00005917).
    renderer = renderer.replace(/\s*\(\s*0x[0-9a-fA-F]+\s*\)/g, '');
    // Remove trailing API / shader-model tokens.
    renderer = renderer.replace(/\s+(Direct3D.*|OpenGL.*|Vulkan.*|Metal.*)$/i, '');
    // Remove /PCIe/SSE2 style suffixes.
    renderer = renderer.replace(/\/PCIe\/SSE2/gi, '');
    renderer = renderer.replace(/\s+/g, ' ').trim();
    if (renderer.length === 0) renderer = trimmed;

    return { vendor: vendor.trim(), renderer };
}

// Base 1000 with KB/MB/GB labels.
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1000)));
    const value = bytes / Math.pow(1000, i);
    return `${value.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export function physicalPixelCount(
    width: number,
    height: number,
    devicePixelRatio: number
): number {
    return Math.round(width * devicePixelRatio * height * devicePixelRatio);
}

export function reduceSystemPhase(phase: SystemPhase, event: SystemEvent): SystemPhase {
    switch (event.type) {
        case 'start':
            return 'collecting';
        case 'success':
            return 'ready';
        case 'failure':
            return 'error';
        case 'reset':
            return 'idle';
        default: {
            const _exhaustive: never = event;
            throw new Error(`unhandled system event: ${JSON.stringify(_exhaustive)}`);
        }
    }
}

/* ------------------------------------------------------------------ *
 * Wave 3 additions: feature-detection catalogue + spec formatting.
 * ------------------------------------------------------------------ */

export type FeatureState = 'supported' | 'unavailable';

export interface FeatureDef {
    id: string;
    /** i18n key for the feature label. */
    labelKey: string;
    /** Feature detection probe; must never prompt for permission. */
    probe: () => boolean;
}

function hasNavigator(): boolean {
    return typeof navigator !== 'undefined';
}

function hasWindow(): boolean {
    return typeof window !== 'undefined';
}

export const FEATURE_CATALOGUE: readonly FeatureDef[] = [
    { id: 'webgl2', labelKey: 'tests.system.features.webgl2', probe: () => hasWindow() && 'WebGL2RenderingContext' in window },
    {
        id: 'webgpu',
        labelKey: 'tests.system.features.webgpu',
        probe: () => hasNavigator() && 'gpu' in navigator,
    },
    {
        id: 'wasmSimd',
        labelKey: 'tests.system.features.wasmSimd',
        probe: () => hasWindow() && 'WebAssembly' in window,
    },
    {
        id: 'wasmThreads',
        labelKey: 'tests.system.features.wasmThreads',
        probe: () => hasWindow() && 'SharedArrayBuffer' in window,
    },
    {
        id: 'sharedArrayBuffer',
        labelKey: 'tests.system.features.sharedArrayBuffer',
        probe: () => hasWindow() && 'SharedArrayBuffer' in window,
    },
    { id: 'workers', labelKey: 'tests.system.features.workers', probe: () => typeof Worker === 'function' },
    {
        id: 'serviceWorker',
        labelKey: 'tests.system.features.serviceWorker',
        probe: () => hasNavigator() && 'serviceWorker' in navigator,
    },
    { id: 'webcodecs', labelKey: 'tests.system.features.webcodecs', probe: () => hasWindow() && 'VideoEncoder' in window },
    { id: 'webhid', labelKey: 'tests.system.features.webhid', probe: () => hasNavigator() && 'hid' in navigator },
    { id: 'webusb', labelKey: 'tests.system.features.webusb', probe: () => hasNavigator() && 'usb' in navigator },
    { id: 'webserial', labelKey: 'tests.system.features.webserial', probe: () => hasNavigator() && 'serial' in navigator },
    { id: 'webbluetooth', labelKey: 'tests.system.features.webbluetooth', probe: () => hasNavigator() && 'bluetooth' in navigator },
    {
        id: 'gamepad',
        labelKey: 'tests.system.features.gamepad',
        probe: () => hasNavigator() && 'getGamepads' in navigator,
    },
    {
        id: 'battery',
        labelKey: 'tests.system.features.battery',
        probe: () => hasNavigator() && 'getBattery' in navigator,
    },
    {
        id: 'sensors',
        labelKey: 'tests.system.features.sensors',
        probe: () =>
            hasWindow() &&
            ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window),
    },
    {
        id: 'fullscreen',
        labelKey: 'tests.system.features.fullscreen',
        probe: () => typeof document !== 'undefined' && document.fullscreenEnabled,
    },
    {
        id: 'wakeLock',
        labelKey: 'tests.system.features.wakeLock',
        probe: () => hasNavigator() && 'wakeLock' in navigator,
    },
    {
        id: 'clipboard',
        labelKey: 'tests.system.features.clipboard',
        probe: () => hasNavigator() && 'clipboard' in navigator,
    },
    { id: 'share', labelKey: 'tests.system.features.share', probe: () => hasNavigator() && 'share' in navigator },
];

export interface FeatureResult {
    id: string;
    labelKey: string;
    state: FeatureState;
    /** i18n key for the state word. Y3: the battery row is about the API, not the hardware. */
    supportedKey: string;
}

/** Y3: the battery entry is about the Battery Status API being present, not about
 *  this machine having a battery, so its word is "available", never "supported". */
const API_PRESENCE_FEATURES: ReadonlySet<string> = new Set(['battery']);

export function detectFeatures(
    catalogue: readonly FeatureDef[] = FEATURE_CATALOGUE,
): FeatureResult[] {
    return catalogue.map((def) => {
        let ok: boolean;
        try {
            ok = def.probe();
        } catch {
            ok = false;
        }
        const supportedKey = API_PRESENCE_FEATURES.has(def.id)
            ? 'tests.system.available'
            : 'tests.system.supported';
        return { id: def.id, labelKey: def.labelKey, state: ok ? 'supported' : 'unavailable', supportedKey };
    });
}

/** Y4: CSS reports the gamut as `srgb` / `p3` / `rec2020`; the label is the
 *  standard name. */
export function formatGamut(gamut: string): string {
    switch (gamut) {
        case 'p3':
            return 'Display P3';
        case 'rec2020':
            return 'Rec. 2020';
        default:
            return 'sRGB';
    }
}

/** Plain-text spec summary for "Copy all as text". */
export function specSummary(
    rows: ReadonlyArray<{ label: string; value: string }>,
    heading: string,
): string {
    const lines = [heading, ''];
    for (const r of rows) {
        lines.push(`${r.label}: ${r.value}`);
    }
    return lines.join('\n');
}
