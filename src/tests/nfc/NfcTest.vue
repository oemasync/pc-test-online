<template>
  <TestLayout
    test-id="nfc"
    :title="t('tests.nfc.title')"
    :details="details"
    :can-pass="canPass"
    :metrics="metrics"
  >
    <template #instructions>
      {{ t('tests.nfc.instructions') }}
    </template>

    <template #visual>
      <div v-if="!isSupported" class="stage">
        <KitEmptyState
          :icon="Nfc"
          :title="t('tests.nfc.unsupportedTitle')"
          :body="t('tests.nfc.unsupportedMessage')"
          data-testid="nfc-unsupported"
        />
      </div>

      <div v-else class="stage stage--nfc">
        <p class="nfc__privacy" data-testid="nfc-privacy">
          <strong>{{ t('tests.nfc.privacyTitle') }}</strong>
          {{ t('tests.nfc.privacyBody') }}
        </p>

        <div class="nfc__pad" :class="{ 'nfc__pad--live': state.phase === 'scanning' }">
          <Nfc :size="56" :stroke-width="1.5" aria-hidden="true" />
        </div>

        <KitButton
          v-if="state.phase === 'idle' || state.phase === 'error' || state.phase === 'read'"
          variant="primary"
          block
          data-testid="nfc-scan"
          @click="scan"
        >
          <template #leading>
            <Nfc :size="16" />
          </template>
          {{ state.phase === 'idle' ? t('tests.nfc.scan') : t('tests.nfc.retry') }}
        </KitButton>

        <p v-if="state.phase === 'scanning'" class="nfc__scanning" data-testid="nfc-scanning">
          {{ t('tests.nfc.scanning') }}
          <span class="nfc__hint">{{ t('tests.nfc.scanningHint') }}</span>
        </p>

        <KitCallout v-if="state.phase === 'error'" tone="warning" data-testid="nfc-error">
          <strong>{{ t('tests.nfc.errorTitle') }}</strong>
          {{ errorText }}
        </KitCallout>

        <KitCard v-if="state.tag" padding="md" data-testid="nfc-result">
          <p class="nfc__label">{{ t('tests.nfc.serial') }}</p>
          <p class="nfc__value" data-testid="nfc-serial">{{ serialTail }}</p>
          <p class="nfc__label">{{ t('tests.nfc.recordTypes') }}</p>
          <p class="nfc__value nfc__value--sm" data-testid="nfc-record-types">
            {{ formatRecordTypes(state.tag.recordTypes) }}
          </p>
          <p class="nfc__label">{{ t('tests.nfc.reads') }}</p>
          <p class="nfc__value nfc__value--sm" data-testid="nfc-reads">{{ state.reads }}</p>
        </KitCard>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import TestLayout from '@/ui/TestLayout.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitCard from '@/ui/kit/KitCard.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import { Nfc } from 'lucide-vue-next'
import { suggest } from '@/core/results'
import {
  canPassNfc,
  formatRecordTypes,
  initialNfcState,
  isNfcSupported,
  nfcDetails,
  nfcErrorMessage,
  reduceNfc,
  truncateSerial,
  type NfcEvent,
  type NfcState,
} from './logic'
import type { Metric } from '@/core/types'

const { t } = useI18n()

const isSupported = isNfcSupported()

const state = reactive<NfcState>({ ...initialNfcState })
let controller: AbortController | null = null

const canPass = computed(() => canPassNfc(state))
/** The stored message is a key: 'permission' | 'hardware' | 'read'. */
const errorText = computed(() => {
  switch (state.error) {
    case 'permission':
      return t('tests.nfc.errorPermission')
    case 'hardware':
      return t('tests.nfc.errorHardware')
    default:
      return t('tests.nfc.errorBody')
  }
})
const serialTail = computed(() => (state.tag ? truncateSerial(state.tag.serial) : ''))

const details = computed(() => nfcDetails(state))

const metrics = computed<Metric[]>(() => [
  {
    key: 'reads',
    labelKey: 'tests.nfc.metrics.reads',
    value: state.reads,
    tone: state.reads > 0 ? 'success' : 'neutral',
  },
  {
    key: 'recordTypes',
    labelKey: 'tests.nfc.metrics.recordTypes',
    value: state.tag ? state.tag.recordTypes : null,
    tone: 'neutral',
  },
])

function dispatch(event: NfcEvent): void {
  Object.assign(state, reduceNfc(state, event))
  syncSuggestion()
}

function syncSuggestion(): void {
  if (!isSupported) {
    suggest('nfc', null)
    return
  }
  suggest(
    'nfc',
    canPass.value
      ? { verdict: 'pass', reasonKey: 'tests.nfc.suggestOk' }
      : { verdict: 'fail', reasonKey: 'tests.nfc.suggestPending' },
  )
}

/**
 * The reader is constructed per scan and its reading handler is the only thing
 * that can move the module to "read". Nothing is scanned on load.
 *
 * One AbortController owns every scan: a new scan aborts the previous reader
 * first, so "Scan again" can never leave two live readers counting the same
 * tag, and leaving the module aborts the current one.
 */
async function scan(): Promise<void> {
  if (!isSupported) return
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal
  dispatch({ type: 'scan' })
  try {
    const Reader = (window as unknown as { NDEFReader: new () => NfcReaderLike }).NDEFReader
    const reader = new Reader()
    reader.onreading = (event: NfcReadingLike) => {
      if (signal.aborted) return
      dispatch({
        type: 'read',
        serial: event.serialNumber ?? '',
        recordTypes: (event.message?.records ?? []).map((r) => recordType(r)),
        recordCount: event.message?.records?.length ?? 0,
        at: Date.now(),
      })
    }
    reader.onreadingerror = () => {
      if (signal.aborted) return
      // Store the same key the scan() rejection path stores for a generic
      // failure, never the translated sentence: errorText decides the words
      // from the key, so the message re-localizes with the UI language (and
      // the state can never hold a sentence in one language under another).
      dispatch({ type: 'error', message: nfcErrorMessage('read') })
    }
    await reader.scan({ signal })
  } catch (err) {
    // An abort is the intended path, not a failure to report.
    if (signal.aborted) return
    dispatch({ type: 'error', message: nfcErrorMessage(errorName(err)) })
  }
}

/** The DOMException name, or undefined for anything that is not one. */
function errorName(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'name' in err
    ? String((err as { name?: unknown }).name)
    : undefined
}

/** NDEFRecord.recordType is a string in the spec; keep the read defensive. */
function recordType(record: { recordType?: string }): string {
  return record.recordType ?? 'unknown'
}

interface NfcReadingLike {
  serialNumber?: string
  message?: { records?: { recordType?: string }[] }
}

interface NfcReaderLike {
  onreading: ((event: NfcReadingLike) => void) | null
  onreadingerror: (() => void) | null
  scan: (opts?: { signal?: AbortSignal }) => Promise<void>
}

syncSuggestion()

onUnmounted(() => {
  // Stop the reader: otherwise its onreading would keep calling suggest() after
  // the tester has moved on.
  controller?.abort()
  controller = null
  suggest('nfc', null)
})
</script>

<style scoped>
.stage--nfc {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  /* The verdict dock is fixed at the bottom: nothing important behind it. */
  padding-bottom: var(--sp-12);
}

.nfc__privacy {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  line-height: 1.45;
}

.nfc__pad {
  display: grid;
  place-items: center;
  block-size: 160px;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--r-lg);
  color: var(--color-text-3);
  transition:
    color 0.3s ease,
    border-color 0.3s ease;
}

.nfc__pad--live {
  border-color: var(--color-accent);
  color: var(--color-accent);
  animation: nfc-pulse 1.4s ease-in-out infinite;
}

@keyframes nfc-pulse {
  50% {
    opacity: 0.45;
  }
}

.nfc__scan {
  min-block-size: 44px;
}

.nfc__scanning,
.nfc__hint {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-sm);
  text-align: center;
}

.nfc__hint {
  display: block;
  color: var(--color-text-2);
}

.nfc__label {
  margin: 0;
  color: var(--color-text-3);
  font-size: var(--fs-xs);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.nfc__value {
  margin: 0 0 var(--sp-2);
  font-size: var(--fs-xl);
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
}

.nfc__value--sm {
  font-size: var(--fs-base);
  letter-spacing: 0;
}
</style>
