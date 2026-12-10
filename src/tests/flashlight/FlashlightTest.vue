<template>
  <TestLayout
    test-id="flashlight"
    :title="t('tests.flashlight.title')"
    :details="details"
    :can-pass="canPass"
  >
    <template #instructions>
      {{ t('tests.flashlight.instructions') }}
    </template>

    <template #visual>
      <KitEmptyState
        v-if="showPermission"
        :icon="Flashlight"
        :title="t('tests.flashlight.allowTitle')"
        :body="t('tests.flashlight.allowBody')"
      >
        <template #actions>
          <KitButton variant="primary" data-testid="allow-flashlight-button" @click="requestAccess">
            <template #leading>
              <Flashlight :size="15" />
            </template>
            {{ t('tests.flashlight.allowAction') }}
          </KitButton>
        </template>
      </KitEmptyState>

      <KitEmptyState
        v-else-if="showUnavailable"
        :icon="FlashlightOff"
        :title="t('tests.flashlight.noTorchTitle')"
        :body="t('tests.flashlight.noTorchBody')"
      />

      <KitEmptyState
        v-else-if="showNoTorch"
        :icon="FlashlightOff"
        :title="t('tests.flashlight.noTorchTitle')"
        :body="t('tests.flashlight.noTorchBody')"
      />

      <KitCallout
        v-else-if="showError"
        tone="danger"
        :title="t('mediaErrors.' + errorKind)"
        assertive
      >
        {{ t('tests.flashlight.reenableBody') }}
        <template #actions>
          <KitButton
            size="sm"
            variant="secondary"
            data-testid="retry-flashlight-button"
            @click="requestAccess"
          >
            {{ t('tests.flashlight.tryAgain') }}
          </KitButton>
        </template>
      </KitCallout>

      <div v-else-if="ready" class="torch">
        <KitButton
          variant="primary"
          size="lg"
          data-testid="torch-toggle"
          :disabled="blinking"
          :aria-pressed="on"
          @click="toggle"
        >
          <template #leading>
            <component :is="on ? Flashlight : FlashlightOff" :size="20" />
          </template>
          {{ on ? t('tests.flashlight.off') : t('tests.flashlight.on') }}
        </KitButton>
        <KitButton
          variant="secondary"
          data-testid="torch-blink"
          :disabled="blinking"
          @click="blink"
        >
          <template #leading>
            <Zap :size="16" />
          </template>
          {{ t('tests.flashlight.blink') }}
        </KitButton>
        <p class="torch__hint" aria-live="polite">{{ hint }}</p>
      </div>
    </template>
  </TestLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Flashlight, FlashlightOff, Zap } from 'lucide-vue-next'
import TestLayout from '@/ui/TestLayout.vue'
import KitButton from '@/ui/kit/KitButton.vue'
import KitCallout from '@/ui/kit/KitCallout.vue'
import KitEmptyState from '@/ui/kit/KitEmptyState.vue'
import { useMediaStream } from '@/lib/media'
import type { MediaErrorKind } from '@/lib/media'
import { BLINK_PATTERN_MS, TORCH_FACING, readTorchCapability, torchConstraint } from './logic'

const { t } = useI18n()
const media = useMediaStream()

const started = ref(false)
const errorKind = ref<MediaErrorKind | null>(null)
const torchAvailable = ref(false)
const on = ref(false)
const everOn = ref(false)
const blinking = ref(false)
const hint = ref('')

let disposed = false
let blinkTimer = 0
let blinkResolve: (() => void) | null = null

const showPermission = computed(() => !started.value && !errorKind.value)
// A missing back camera (tablet, laptop with ?device=phone) or an
// unsatisfiable facing constraint is Unavailable, never an error.
const unavailableKind = computed(
  () => errorKind.value === 'not-found' || errorKind.value === 'overconstrained',
)
const showUnavailable = computed(() => started.value && unavailableKind.value)
const showNoTorch = computed(() => started.value && !errorKind.value && !torchAvailable.value)
const showError = computed(() => !!errorKind.value && !unavailableKind.value)
const ready = computed(() => started.value && !errorKind.value && torchAvailable.value)
const canPass = computed(() => torchAvailable.value && everOn.value)

const details = computed(() => ({
  torchAvailable: torchAvailable.value,
  torchOn: on.value,
  everOn: everOn.value,
  facingMode: TORCH_FACING,
}))

function track(): MediaStreamTrack | undefined {
  return media.stream.value?.getVideoTracks()[0]
}

async function startCamera(): Promise<void> {
  errorKind.value = null
  const result = await media.start({
    video: { facingMode: { ideal: TORCH_FACING } },
  })
  if (disposed) {
    media.stop()
    return
  }
  if (result.error || !result.stream) {
    errorKind.value = result.error ?? 'unknown'
    started.value = true
    return
  }
  started.value = true
  const current = track()
  torchAvailable.value = readTorchCapability(
    current?.getCapabilities ? current.getCapabilities() : null,
  )
}

async function requestAccess(): Promise<void> {
  started.value = false
  errorKind.value = null
  await startCamera()
}

async function applyTorch(next: boolean): Promise<boolean> {
  const current = track()
  if (!current) return false
  try {
    await current.applyConstraints(torchConstraint(next))
    return true
  } catch (err) {
    console.debug('flashlight: applyConstraints refused', err)
    return false
  }
}

async function toggle(): Promise<void> {
  const next = !on.value
  const applied = await applyTorch(next)
  if (!applied) return
  on.value = next
  if (next) {
    everOn.value = true
    hint.value = t('tests.flashlight.litHint')
  } else {
    hint.value = t('tests.flashlight.offHint')
  }
}

async function blink(): Promise<void> {
  if (blinking.value) return
  blinking.value = true
  for (const phase of BLINK_PATTERN_MS) {
    if (disposed) break
    const applied = await applyTorch(phase.on)
    // Only a successful on-phase proves the torch lit; never unlock Pass on a
    // refused applyConstraints.
    if (phase.on && applied) everOn.value = true
    await new Promise<void>((resolve) => {
      blinkResolve = resolve
      blinkTimer = window.setTimeout(() => {
        blinkResolve = null
        blinkTimer = 0
        resolve()
      }, phase.ms)
    })
  }
  if (!disposed) {
    on.value = false
    await applyTorch(false)
    blinking.value = false
    hint.value = t('tests.flashlight.offHint')
  }
}

onBeforeUnmount(() => {
  disposed = true
  if (blinkTimer) window.clearTimeout(blinkTimer)
  blinkTimer = 0
  // Settle a blink mid-wait so its loop wakes, sees `disposed`, and exits —
  // leaving the promise pending would leak the closure after unmount.
  blinkResolve?.()
  blinkResolve = null
  // useMediaStream stops the track on unmount; stop eagerly too so the torch
  // is off the moment the tester leaves.
  media.stop()
})
</script>

<style scoped>
.torch {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-6) var(--sp-4);
}
.torch__hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--color-text-2);
  text-align: center;
}
</style>
