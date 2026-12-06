/**
 * Pure helpers for the flashlight (torch) test module.
 *
 * The torch is a capability of the *back* camera's video track. These helpers
 * decide whether the torch can exist, read the capability off a track, and
 * build the `applyConstraints` payload that toggles it. No Vue or DOM
 * dependencies.
 */

import type { ExtendedConstraintSet } from '../webcam/logic'

/** The facing mode the flashlight needs: the back camera on a phone. */
export const TORCH_FACING = 'environment' as const

/**
 * Whether the browser can control a torch at all.
 *
 * A torch needs a video track from `getUserMedia`, so a browser without
 * `mediaDevices.getUserMedia` (and any insecure context) can never control it.
 * This is the module-level `isSupported` predicate; the runtime capability is a
 * separate, per-track question answered by `readTorchCapability`.
 */
export function isTorchSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

/**
 * Read whether the track's capabilities include a torch.
 *
 * `getCapabilities()` may be missing (older browsers) or may not carry a
 * `torch` key; both mean the torch cannot be controlled and the caller shows
 * the Unavailable state rather than an error. `torch: false` is treated as
 * absent — only a present-and-true capability counts.
 */
export function readTorchCapability(
  capabilities: MediaTrackCapabilities | null | undefined,
): boolean {
  if (!capabilities) return false
  return (capabilities as { torch?: unknown }).torch === true
}

/**
 * Build the `applyConstraints` payload that switches the torch on or off.
 *
 * The torch is set through the `advanced` array, the only shape browsers accept
 * for `torch`.
 */
export function torchConstraint(on: boolean): MediaTrackConstraints {
  const torch: ExtendedConstraintSet = { torch: on }
  return { advanced: [torch] }
}

/**
 * The blink pattern: a sequence of on/off phases in milliseconds. The caller
 * applies `torchConstraint(true)` / `torchConstraint(false)` for each phase.
 */
export const BLINK_PATTERN_MS: readonly { on: boolean; ms: number }[] = [
  { on: true, ms: 200 },
  { on: false, ms: 200 },
  { on: true, ms: 200 },
  { on: false, ms: 200 },
]
