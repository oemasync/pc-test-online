import { shouldPreventDefault } from './logic'

/**
 * Keys pressed before the keyboard test is interactive.
 *
 * The test module's component is a lazy chunk (`component: () => import(...)`),
 * so between navigation start and the chunk executing there is no listener at
 * all: a key typed the moment the page appears is dropped, and the test then
 * reports 0 keys while the user is certain they typed. `index.ts` is eager (the
 * registry globs it with `{ eager: true }`), so this module's scope runs during
 * app boot -- before the first paint -- and can buffer those presses. The
 * component drains the buffer when it mounts.
 */
type EarlyKey = { code: string; key: string; timeStamp: number }

const earlyKeys: EarlyKey[] = []
let boardActive = false

function onEarlyKeyDown(e: KeyboardEvent): void {
  if (boardActive) return
  if (shouldPreventDefault(e.code)) return
  earlyKeys.push({ code: e.code, key: e.key, timeStamp: e.timeStamp })
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', onEarlyKeyDown)
}

/** The component is live: stop buffering, the component's own listener takes over. */
export function setKeyboardBoardActive(active: boolean): void {
  boardActive = active
}

/** Every press buffered before the board existed, in order, and clears the buffer. */
export function drainEarlyKeys(): readonly EarlyKey[] {
  return earlyKeys.splice(0)
}