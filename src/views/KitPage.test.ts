import kitPageSrc from './KitPage.vue?raw'
import en from '../i18n/locales/en.json'
import es from '../i18n/locales/es.json'
import { describe, expect, it } from 'vitest'

function get(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key]
    }
    return undefined
  }, obj)
}

describe('KitPage i18n', () => {
  it('every kit.* key exists in en and es', () => {
    const src = kitPageSrc
    const keys = new Set<string>()
    const re = /t\(\s*['"]kit\.([^'"]+)['"]/g
    let m: RegExpExecArray | null
    while ((m = re.exec(src)) !== null) {
      keys.add(`kit.${m[1]}`)
    }
    expect(keys.size).toBeGreaterThan(0)
    for (const key of keys) {
      expect(get(en, key), `missing en: ${key}`).toBeDefined()
      expect(get(es, key), `missing es: ${key}`).toBeDefined()
    }
  })
})

