import { describe, it, expect } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { setLocale } from '@/i18n'

// Every module's locales must be complete: a missing key renders the raw
// "tests.<id>.…" path instead of text, which is a visible defect. The module
// list is derived from the locales directories on disk, so a new module is
// covered the moment it lands and cannot be forgotten here.
const MODULES = import.meta.glob('../*/locales/en.json', { eager: true })
const IDS = Object.keys(MODULES)
  .map((path) => path.replace('../', '').replace('/locales/en.json', ''))
  .sort()
const RAW_KEY = new RegExp(`tests\\.(${IDS.join('|')})\\.`)

describe('module locale completeness', () => {
  it('covers every module that ships locales', () => {
    // A guard over 3 of 12 modules is worse than no guard: it reads as coverage.
    expect(IDS.length).toBeGreaterThanOrEqual(12)
  })

  for (const locale of ['en', 'es']) {
    // Mounts every module twice (en + es), and under a loaded host that can
    // exceed the 5s default: benchmark's heavy tests carry the same explicit
    // budget. The assertions are unchanged.
    it(`renders no raw i18n keys in ${locale}`, async () => {
      setLocale(locale as 'en' | 'es')
      for (const id of IDS) {
        // The component file is PascalCase of the id; multi-word ids
        // (camera-front, camera-back) capitalise each dash-separated part.
        const pascal = id
          .split('-')
          .map((part) => part[0]!.toUpperCase() + part.slice(1))
          .join('')
        const mod = await import(`../${id}/${pascal}Test.vue`)
        const wrapper = mountWithPlugins(mod.default)
        await new Promise((r) => setTimeout(r, 0))
        // A module only renders its ACTIVE tab, so a key living in another
        // tab is invisible unless the guard opens every tab first. Reading
        // the text once after mount would pass on a raw key in tab 3.
        const texts = [wrapper.text()]
        const tabs = wrapper.findAll('[role="tab"]')
        for (const tab of tabs) {
          await tab.trigger('click')
          await new Promise((r) => setTimeout(r, 0))
          texts.push(wrapper.text())
        }
        const text = texts.join('\n')
        expect(text, `${id} in ${locale} leaked a raw key`).not.toMatch(RAW_KEY)
        wrapper.unmount()
      }
      setLocale('en')
    }, 120000)
  }
})
