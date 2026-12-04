<template>
  <TestLayout
    test-id="system"
    :title="t('tests.system.title')"
    :details="details"
    :can-pass="ready"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.system.instructions') }}
    </template>

    <template #visual>
      <div class="stage">
        <div
          v-if="!ready"
          class="stage__loading"
        >
          <KitEmptyState
            :icon="Cpu"
            :title="t('tests.system.heroLabel')"
            :body="t('tests.system.instructions')"
          />
        </div>

        <template v-else>
          <div class="stage__hero">
            <KitCard
              class="hero"
              padding="lg"
            >
              <template #header>
                <div class="group__head">
                  <span class="group__title">{{ t('tests.system.heroLabel') }}</span>
                  <!-- P2: the copy action lives in the card header, not floating
                       outside the card. -->
                  <KitButton
                    variant="secondary"
                    size="sm"
                    data-testid="copy-all"
                    @click="copyAll"
                  >
                    <template #leading>
                      <Copy :size="15" />
                    </template>
                    {{ copied ? t('tests.system.copied') : t('tests.system.copySpecs') }}
                  </KitButton>
                </div>
              </template>
              <div class="hero__grid">
                <div class="hero__cell">
                  <span class="hero__label">{{ t('tests.system.coresLabel') }}</span>
                  <span class="hero__value">{{ cores }}</span>
                </div>
                <div class="hero__cell">
                  <span class="hero__label">{{ t('tests.system.deviceMemoryLabel') }}</span>
                  <span class="hero__value">{{ deviceMemoryText }}</span>
                  <span
                    v-if="deviceMemory !== null && deviceMemory >= 8"
                    class="hero__hint"
                  >{{ t('tests.system.deviceMemoryHint') }}</span>
                </div>
                <div class="hero__cell hero__cell--wide">
                  <span class="hero__label">{{ t('tests.system.gpuRendererLabel') }}</span>
                  <span class="hero__value hero__value--gpu">{{ gpuRenderer }}</span>
                </div>
                <div class="hero__cell">
                  <span class="hero__label">{{ t('tests.system.osLabel') }}</span>
                  <span class="hero__value">{{ osText }}</span>
                </div>
                <div class="hero__cell">
                  <span class="hero__label">{{ t('tests.system.browserLabel') }}</span>
                  <span class="hero__value">{{ browserText }}</span>
                </div>
              </div>
            </KitCard>
          </div>

          <div class="groups">
            <KitCard
              v-for="group in groups"
              :key="group.id"
              padding="sm"
            >
              <template #header>
                <span class="group__title">{{ group.title }}</span>
              </template>
              <!-- Y5: the copy button sits next to the label, so it never crowds
                   a wrapped value. -->
              <dl class="rows">
                <div
                  v-for="row in group.rows.filter((r) => !isEmptyValue(r.value))"
                  :key="row.label"
                  class="rows__row"
                >
                  <dt class="rows__label">
                    <span>{{ row.label }}</span>
                    <KitButton
                      v-if="row.copy"
                      variant="ghost"
                      size="sm"
                      icon-only
                      :aria-label="t('tests.system.copyLabel')"
                      :data-testid="`copy-${row.id}`"
                      @click="copyValue(row.value)"
                    >
                      <template #leading>
                        <Copy :size="14" />
                      </template>
                    </KitButton>
                  </dt>
                  <dd class="rows__value">
                    <span class="rows__text">{{ row.value }}</span>
                  </dd>
                </div>
              </dl>
            </KitCard>
          </div>

          <KitCard padding="sm">
            <template #header>
              <div class="group__head">
                <span class="group__title">{{ t('tests.system.sectionFeatures') }}</span>
                <span class="group__count">{{ supportedCount }}/{{ features.length }}</span>
              </div>
            </template>
            <ul class="features">
              <li
                v-for="f in features"
                :key="f.id"
                class="features__item"
              >
                <span class="features__name">{{ t(f.labelKey) }}</span>
                <KitBadge
                  :tone="f.state === 'supported' ? 'success' : 'neutral'"
                  size="sm"
                  dot
                >
                  {{
                    f.state === 'supported'
                      ? t(f.supportedKey)
                      : t('tests.system.notAvailableShort')
                  }}
                </KitBadge>
              </li>
            </ul>
          </KitCard>
        </template>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import TestLayout from '@/ui/TestLayout.vue';
import KitBadge from '@/ui/kit/KitBadge.vue';
import KitButton from '@/ui/kit/KitButton.vue';
import KitCard from '@/ui/kit/KitCard.vue';
import KitEmptyState from '@/ui/kit/KitEmptyState.vue';
import { Copy, Cpu } from 'lucide-vue-next';
import { showToast } from '@/ui/toast';
import { suggest, setLive } from '@/core/results';
import {
  parseUserAgent,
  isWindows11,
  parseGpu,
  formatBytes,
  physicalPixelCount,
  detectFeatures,
  formatGamut,
  specSummary,
  type FeatureResult,
} from './logic';
import { formatDeviceMemory } from '@/core/environment';
import type { Metric } from '@/core/types';

interface NavigatorWithHints {
  deviceMemory?: number;
  userAgentData?: {
    getHighEntropyValues: (keys: string[]) => Promise<Record<string, string>>;
  };
  gpu?: {
    requestAdapter: () => Promise<{
      info?: { vendor?: string; architecture?: string; device?: string; description?: string };
    } | null>;
  };
  connection?: { effectiveType?: string; downlink?: number; rtt?: number };
}

const { t } = useI18n();

const na = () => t('tests.system.notAvailable');

// A row whose value is empty, the unknown placeholder or the not-available
// placeholder carries no information, so the group hides it.
function isEmptyValue(value: string): boolean {
  return value === '' || value === t('tests.system.unknown') || value === na();
}

const ready = ref(false);
const cores = ref<number>(navigator.hardwareConcurrency ?? 0);
const deviceMemory = ref<number | null>(
  (navigator as NavigatorWithHints).deviceMemory ?? null,
);
const platform = ref(t('tests.system.unknown'));
const platformVersion = ref(t('tests.system.unknown'));
const architecture = ref(t('tests.system.unknown'));
const bitness = ref(t('tests.system.unknown'));
const model = ref(t('tests.system.unknown'));

const gpuVendor = ref(t('tests.system.unknown'));
const gpuRenderer = ref(t('tests.system.unknown'));
const webgpuInfo = ref(na());

const screenWidth = ref(0);
const screenHeight = ref(0);
const dpr = ref(1);
const colorDepth = ref(0);
const colorGamut = ref(t('tests.system.unknown'));
const dynamicRange = ref(t('tests.system.unknown'));

const storageUsage = ref('0 B');
const storageQuota = ref('0 B');
const storageUsageBytes = ref(0);
const storageQuotaBytes = ref(0);

const connectionType = ref(na());
const downlink = ref(na());
const rtt = ref(na());

const languages = ref(navigator.languages?.join(', ') ?? t('tests.system.unknown'));
const timezone = ref(t('tests.system.unknown'));
const browserName = ref(t('tests.system.unknown'));

const features = ref<FeatureResult[]>([]);
const copied = ref(false);

let copyTimer: ReturnType<typeof setTimeout> | null = null;
let glContext: WebGLRenderingContext | null = null;
// collect() awaits several APIs; without this the `then` published a live
// reading and a pass suggestion for a page the user had already left.
let disposed = false;

const supportedCount = computed(() => features.value.filter((f) => f.state === 'supported').length);

const deviceMemoryText = computed(() =>
  formatDeviceMemory(
    deviceMemory.value,
    t('tests.system.deviceMemoryCapped'),
    na(),
  ),
);

const osText = computed(() => {
  const base = platform.value;
  if (base === 'Windows' && platformVersion.value === 'Windows 11') return 'Windows 11';
  return platformVersion.value !== t('tests.system.unknown') && base !== t('tests.system.unknown')
    ? `${base} ${platformVersion.value}`
    : base;
});

const browserText = computed(() => browserName.value);

const screenSize = computed(() => `${screenWidth.value}x${screenHeight.value}`);

interface Row {
  label: string;
  value: string;
  copy?: boolean;
  id?: string;
}
interface Group {
  id: string;
  title: string;
  rows: Row[];
}

const groups = computed<Group[]>(() => [
  {
    id: 'processor',
    title: t('tests.system.sectionProcessor'),
    rows: [
      { label: t('tests.system.coresLabel'), value: String(cores.value) },
      { label: t('tests.system.architectureLabel'), value: architecture.value },
      { label: t('tests.system.bitnessLabel'), value: bitness.value },
      { label: t('tests.system.modelLabel'), value: model.value },
    ],
  },
  {
    id: 'memory',
    title: t('tests.system.sectionMemory'),
    rows: [
      { label: t('tests.system.deviceMemoryLabel'), value: deviceMemoryText.value },
      { label: t('tests.system.storageUsageLabel'), value: storageUsage.value },
      { label: t('tests.system.storageQuotaLabel'), value: storageQuota.value },
    ],
  },
  {
    id: 'graphics',
    title: t('tests.system.sectionGraphics'),
    rows: [
      {
        label: t('tests.system.gpuRendererLabel'),
        value: gpuRenderer.value,
        copy: true,
        id: 'gpu',
      },
      { label: t('tests.system.gpuVendorLabel'), value: gpuVendor.value },
      { label: t('tests.system.webgpuLabel'), value: webgpuInfo.value },
    ],
  },
  {
    id: 'display',
    title: t('tests.system.sectionDisplay'),
    rows: [
      { label: t('tests.system.screenSizeLabel'), value: screenSize.value },
      {
        label: t('tests.system.physicalPixelsLabel'),
        value: physicalPixelCount(screenWidth.value, screenHeight.value, dpr.value).toLocaleString(),
      },
      { label: t('tests.system.colorDepthLabel'), value: `${colorDepth.value}-bit` },
      { label: t('tests.system.colorGamutLabel'), value: colorGamut.value },
      { label: t('tests.system.dynamicRangeLabel'), value: dynamicRange.value },
    ],
  },
  {
    id: 'browser',
    title: t('tests.system.sectionBrowser'),
    rows: [
      { label: t('tests.system.browserLabel'), value: browserName.value },
      { label: t('tests.system.osLabel'), value: osText.value },
      { label: t('tests.system.languagesLabel'), value: languages.value },
      { label: t('tests.system.timezoneLabel'), value: timezone.value },
    ],
  },
  {
    id: 'network',
    title: t('tests.system.sectionNetwork'),
    rows: [
      { label: t('tests.system.connectionTypeLabel'), value: connectionType.value },
      { label: t('tests.system.downlinkLabel'), value: downlink.value },
      { label: t('tests.system.rttLabel'), value: rtt.value },
    ],
  },
]);

// Y1: Readings is a short summary, not a third copy of every detail card. The
// hero and the detail cards carry the full facts; these four rows are the
// at-a-glance summary.
const metrics = computed<Metric[]>(() => [
  {
    key: 'cpuThreads',
    labelKey: 'tests.system.metrics.cpuThreads',
    value: cores.value || null,
    tone: 'neutral',
  },
  {
    key: 'memoryGb',
    labelKey: 'tests.system.metrics.memoryGb',
    value: deviceMemory.value === null ? null : deviceMemoryText.value,
    tone: 'neutral',
  },
  {
    key: 'gpu',
    labelKey: 'tests.system.metrics.gpu',
    value: ready.value ? gpuRenderer.value : null,
    tone: 'neutral',
  },
  {
    key: 'browser',
    labelKey: 'tests.system.metrics.browser',
    value: ready.value ? browserName.value : null,
    tone: 'neutral',
  },
]);

const details = computed(() => ({
  hardwareConcurrency: cores.value,
  deviceMemoryGb: deviceMemory.value ?? 0,
  platform: platform.value,
  platformVersion: platformVersion.value,
  architecture: architecture.value,
  bitness: bitness.value,
  model: model.value,
  gpuRenderer: gpuRenderer.value,
  gpuVendor: gpuVendor.value,
  webgpuAdapterInfo: webgpuInfo.value,
  screenWidth: screenWidth.value,
  screenHeight: screenHeight.value,
  devicePixelRatio: dpr.value,
  colorDepth: colorDepth.value,
  physicalPixels: physicalPixelCount(screenWidth.value, screenHeight.value, dpr.value),
  colorGamut: colorGamut.value,
  dynamicRangeHigh: dynamicRange.value === 'high',
  storageUsageBytes: storageUsageBytes.value,
  storageQuotaBytes: storageQuotaBytes.value,
  connectionEffectiveType: connectionType.value,
  connectionDownlinkMbps: downlink.value,
  connectionRttMs: rtt.value,
  connectionSaveData: false,
  languages: languages.value,
  timeZone: timezone.value,
}));

const allRows = computed<Row[]>(() => groups.value.flatMap((g) => g.rows));

const specText = computed(() =>
  specSummary(
    allRows.value.map((r) => ({ label: r.label, value: r.value })),
    t('tests.system.title'),
  ),
);

async function copyValue(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    showToast(t('tests.system.copied'));
  } catch {
    showToast(t('tests.system.copyFailed'), 'warning');
  }
}

async function copyAll(): Promise<void> {
  try {
    await navigator.clipboard.writeText(specText.value);
    copied.value = true;
    showToast(t('tests.system.copied'));
  } catch {
    showToast(t('tests.system.copyFailed'), 'warning');
  }
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copied.value = false;
  }, 2000);
}

async function collect(): Promise<void> {
  const nav = navigator as NavigatorWithHints;

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const v = await nav.userAgentData.getHighEntropyValues([
        'platform',
        'platformVersion',
        'architecture',
        'bitness',
        'model',
        'fullVersionList',
      ]);
      platform.value = v.platform ?? platform.value;
      platformVersion.value = v.platformVersion ?? platformVersion.value;
      architecture.value = v.architecture ?? architecture.value;
      bitness.value = v.bitness ?? bitness.value;
      model.value = v.model ?? model.value;
      if (isWindows11(platform.value, platformVersion.value)) {
        platformVersion.value = 'Windows 11';
      }
    } catch {
      applyUaFallback();
    }
  } else {
    applyUaFallback();
  }

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl') as WebGLRenderingContext | null;
  if (gl) {
    glContext = gl;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as string;
      const vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) as string;
      const parsed = parseGpu(String(renderer ?? ''));
      gpuRenderer.value = parsed.renderer;
      gpuVendor.value = vendor ? String(vendor) : parsed.vendor;
    }
  }

  if (nav.gpu?.requestAdapter) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter?.info) {
        const i = adapter.info;
        webgpuInfo.value =
          [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' / ') ||
          t('tests.system.available');
      } else {
        webgpuInfo.value = t('tests.system.available');
      }
    } catch {
      webgpuInfo.value = na();
    }
  } else {
    webgpuInfo.value = na();
  }

  screenWidth.value = window.screen?.width ?? 0;
  screenHeight.value = window.screen?.height ?? 0;
  dpr.value = window.devicePixelRatio ?? 1;
  colorDepth.value = window.screen?.colorDepth ?? 0;
  colorGamut.value = formatGamut(
    ['rec2020', 'p3', 'srgb'].find((g) => window.matchMedia(`(color-gamut: ${g})`).matches) ??
    'srgb',
  );
  dynamicRange.value = window.matchMedia('(dynamic-range: high)').matches ? 'high' : 'standard';

  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      storageUsage.value = formatBytes(est.usage ?? 0);
      storageQuota.value = formatBytes(est.quota ?? 0);
      storageUsageBytes.value = est.usage ?? 0;
      storageQuotaBytes.value = est.quota ?? 0;
    } catch {
      storageUsage.value = na();
      storageQuota.value = na();
    }
  } else {
    storageUsage.value = na();
    storageQuota.value = na();
  }

  if (nav.connection) {
    connectionType.value = nav.connection.effectiveType ?? na();
    downlink.value = nav.connection.downlink != null ? `${nav.connection.downlink} Mbps` : na();
    rtt.value = nav.connection.rtt != null ? `${nav.connection.rtt} ms` : na();
  }

  try {
    timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timezone.value = t('tests.system.unknown');
  }

  features.value = detectFeatures();
  ready.value = true;
}

function applyUaFallback(): void {
  const parsed = parseUserAgent(navigator.userAgent);
  platform.value = parsed.os;
  architecture.value = parsed.architecture;
  browserName.value = parsed.browser;
}

onMounted(() => {
  disposed = false;
  applyUaFallback();
  // P2: the header and Readings said "Not started"/"IDLE" while the dock
  // reported the collected device — collection is module activity, so the
  // module is live from the moment it starts until the data is in.
  setLive('system', true);
  void collect().then(() => {
    if (disposed) return;
    setLive('system', false);
    suggest('system', { verdict: 'pass', reasonKey: 'tests.system.suggestOk' });
  });
});

onUnmounted(() => {
  disposed = true;
  if (glContext) {
    const ext = glContext.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    glContext = null;
  }
  if (copyTimer) clearTimeout(copyTimer);
  suggest('system', null);
});
</script>

<style scoped>
.stage {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}
.stage__loading {
  display: grid;
  place-items: center;
  padding: var(--sp-6) 0;
}

/* ---------- hero ---------- */
.stage__hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--sp-3);
  min-width: 0;
}
.hero {
  flex: 1 1 340px;
  min-width: 0;
  background:
    radial-gradient(120% 140% at 0% 0%, var(--color-accent-soft), transparent 60%),
    var(--color-surface-1);
}
.hero__grid {
  display: grid;
  /* P2: every summary field sits on the same two-column grid, so "Operating
     system" and "Device memory" line up instead of landing in different
     columns. */
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-4) var(--sp-5);
}
.hero__cell {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}
.hero__cell--wide {
  grid-column: span 2;
}
.hero__label {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
}
.hero__hint {
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.hero__value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-2xl);
  font-weight: var(--fw-semibold);
  letter-spacing: -0.02em;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.hero__value--gpu {
  font-size: var(--fs-lg);
  color: var(--color-accent-text);
}

/* ---------- groups ---------- */
.groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--sp-3);
  align-items: start;
}
.group__title {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semibold);
  color: var(--color-text);
}
.group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}
.group__count {
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  color: var(--color-text-3);
}
.rows {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1-5);
  margin: 0;
}
.rows__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-3);
}
.rows dt {
  font-size: var(--fs-xs);
  color: var(--color-text-3);
  white-space: nowrap;
}
/* Y5: the copy control lives with the label, so a long wrapped value keeps the
   full row width to itself. */
.rows__label {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  min-width: 0;
}
.rows__value {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  margin: 0;
  min-width: 0;
  text-align: right;
}
.rows__text {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-sm);
  color: var(--color-text);
  overflow-wrap: anywhere;
}

/* ---------- feature grid ---------- */
.features {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--sp-1-5) var(--sp-4);
}
.features__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  padding: var(--sp-1-5) 0;
  border-bottom: 1px solid var(--color-border);
}
.features__name {
  font-size: var(--fs-xs);
  color: var(--color-text-2);
}

@media (max-width: 720px) {
  .hero__cell--wide {
    grid-column: span 1;
  }
}
</style>