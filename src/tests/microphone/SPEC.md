# Microphone test module

## Purpose

Verify that the browser can open a microphone, measure a live audio level, detect clipping and
silence, estimate the noise floor, and render both a waveform and a frequency spectrum. The module
also records and plays back audio, switches input devices, and exposes the applied audio-processing
constraints.

## Browser APIs used

- `navigator.mediaDevices.getUserMedia({ audio: constraints })` to request microphone access.
- `MediaStream.getAudioTracks()` and `MediaStreamTrack.stop()` to obtain and release the microphone
  track.
- `MediaStreamTrack.getSettings()` for the active `MediaTrackSettings`, including
  `echoCancellation`, `noiseSuppression`, `autoGainControl`, `channelCount`, `sampleRate`,
  `sampleSize`, `deviceId`, and `groupId`.
- `MediaStreamTrack.getCapabilities()` for the supported `MediaTrackCapabilities`.
- `navigator.mediaDevices.enumerateDevices()` and the `devicechange` event for device switching.
- `AudioContext` and `AnalyserNode` with `getFloatTimeDomainData()`, `getByteFrequencyData()`,
  `fftSize`, `smoothingTimeConstant`, `minDecibels`, and `maxDecibels` for level measurement,
  waveform, and spectrum rendering.
- `MediaRecorder` with `MediaRecorder.isTypeSupported()` and `start()`, `stop()`, `ondataavailable`,
  `onstop` for recording and playback.
- `URL.createObjectURL()` and `HTMLAudioElement` for playback.
- Constraint toggles for `echoCancellation`, `noiseSuppression`, and `autoGainControl` passed
  through `getUserMedia`.

## Browser support caveats

- `getUserMedia` requires a secure context and user permission.
- `MediaRecorder` and `isTypeSupported` availability varies; the module picks a supported MIME type
  or falls back to the browser default.
- `getCapabilities()` is Chromium-oriented; Firefox and Safari may omit it or return partial data.
- AnalyserNode data is zero-filled until audio flows, which the module treats as the silent-device
  case after N seconds.
- Chromium's fake microphone in automated tests emits a beep tone, so the level meter must move.
- Device labels are empty until permission has been granted.

## UX flow

1. Show the permission prompt until microphone access is granted.
2. Start the selected microphone and build an AnalyserNode.
3. Display a live level meter (RMS to dBFS) with peak hold and decay.
4. Count clipped samples and estimate the noise floor over a quiet window.
5. Draw the waveform and frequency spectrum on canvas.
6. Toggle echoCancellation / noiseSuppression / autoGainControl and show the applied values from
   `getSettings()`.
7. Detect the silent-device case (flat-zero signal for N seconds) and warn.
8. Record audio with MediaRecorder and play it back.
9. Allow selecting another audio input and restarting the stream.
10. Stop all tracks, disconnect audio nodes, and cancel animation frames on unmount.

## Pass / Fail

- Pass: a live audio track is active and the measured level moves above the noise floor (or a
  recorded clip plays back).
- Fail: microphone permission is denied, no audio track is available, or the signal stays flat-zero
  for the whole sampling window.
- Skip: the browser does not support `getUserMedia` or no microphone is present.

## Recorded details

- `rms`: number
- `dbfs`: number
- `peakDbfs`: number
- `clipCount`: number
- `noiseFloorDbfs`: number
- `silent`: boolean
- `sampleRate`: number
- `channelCount`: number
- `echoCancellation`: boolean
- `noiseSuppression`: boolean
- `autoGainControl`: boolean
- `deviceId`: string
- `groupId`: string
- `mimeType`: string
- `recorded`: boolean

## Phone profile (M2-audio)

- Profile comes from `useDeviceProfile()` (`src/ui/shell/useDeviceProfile.ts`); no user-agent check
  in this module. `phone` is the touch-first layout; tablet keeps the desktop control set; desktop
  is unchanged.
- Permission: access is only ever requested from the Enable-microphone button tap (a user gesture,
  as iOS requires); the phone utility copy names the tap. The live `?device=`/shell switch can move
  the layout between profiles without a reload.
- On a phone the controls are one column of large targets (52px record/play-back buttons, 48px
  switches), the record → stop → play-back hints read as a sequence, and the visualisation picker is
  hidden (spectrogram stays the default view; the recorded `view` detail still reflects the mode).
- The level meter drops its numeric tick scale under 480px so the readout stays readable at 390px;
  the readout/clamped-value agreement is unchanged.
- Cleanup: stream tracks stop on unmount and on every restart; the recorder disconnects its live
  source/analyser and closes its OWN AudioContext on stop and unmount (the shared context from
  `src/lib/audio.ts` is never closed), revokes object URLs, and a late MediaRecorder `onstop` after
  unmount creates no take.

## Implementation notes

- Level meter samples come from `AnalyserNode.getFloatTimeDomainData` into a `Float32Array`;
  `computeRms` operates on that buffer.
- The frequency spectrum uses `AnalyserNode.getByteFrequencyData` (or float). FFT bin width is
  `sampleRate / fftSize`; `frequencyBinCentres` uses that.
