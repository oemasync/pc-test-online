import { it } from 'vitest'
it('probe', () => {
  console.log('DO', typeof (globalThis as Record<string, unknown>).DeviceOrientationEvent, 'DM', typeof (globalThis as Record<string, unknown>).DeviceMotionEvent, 'ACC', 'Accelerometer' in globalThis)
})
