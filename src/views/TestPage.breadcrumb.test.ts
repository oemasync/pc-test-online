import { describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { i18n } from '@/i18n'
import TestPage from './TestPage.vue'
import { useDeviceProfile } from '@/ui/shell/useDeviceProfile'

// Audit M1 r1 #4: the breadcrumb follows the module's PLACEMENT in the active
// profile, not its category. gamepad/system/sensors are 'input'/'system' by
// category but Extras on desktop, and a module hidden in this profile reads as an
// extra too.
const modules = [
  {
    id: 'gamepad',
    order: 100,
    category: 'input' as const,
    titleKey: 'tests.gamepad.title',
    descriptionKey: 'tests.gamepad.description',
    component: () => Promise.resolve({ default: { template: '<div />' } }),
    isSupported: () => true,
    profiles: { desktop: 'extra' as const, tablet: 'extra' as const },
  },
  {
    id: 'system',
    order: 110,
    category: 'system' as const,
    titleKey: 'tests.system.title',
    descriptionKey: 'tests.system.description',
    component: () => Promise.resolve({ default: { template: '<div />' } }),
    isSupported: () => true,
    profiles: { desktop: 'extra' as const, phone: 'extra' as const },
  },
  {
    id: 'display',
    order: 60,
    category: 'display' as const,
    titleKey: 'tests.display.title',
    descriptionKey: 'tests.display.description',
    component: () => Promise.resolve({ default: { template: '<div />' } }),
    isSupported: () => true,
    profiles: { desktop: 'flow' as const, phone: 'flow' as const },
  },
  {
    // hidden everywhere: the breadcrumb still says Extras, never a category
    id: 'nfc',
    order: 200,
    category: 'system' as const,
    titleKey: 'tests.nfc.title',
    descriptionKey: 'tests.nfc.description',
    component: () => Promise.resolve({ default: { template: '<div />' } }),
    isSupported: () => true,
    profiles: {},
  },
]

vi.mock('@/core/registry', () => ({
  getTestModule: (id: string) => modules.find((m) => m.id === id),
  getTestModules: () => [...modules],
}))

vi.mock('@/core/results', () => ({
  getStatus: () => 'pending',
  skip: vi.fn(),
  start: vi.fn(),
  enter: vi.fn(),
  leave: vi.fn(),
  markStarted: vi.fn(),
}))

async function noteFor(
  id: string,
  profile?: 'phone' | 'tablet' | 'desktop',
): Promise<string | undefined> {
  // the profile is module-level state read at import, so a ?device= in the URL
  // cannot change it here — set it directly.
  useDeviceProfile().setProfile(profile ?? null)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test/:id', component: TestPage }],
  })
  await router.push(`/test/${id}`)
  await router.isReady()
  const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
  await flushPromises()
  const note = wrapper.find('[data-testid="hidden-module-note"]')
  // the element also holds the back link, so the sentence is its own text node
  return note.exists() ? (note.element.firstChild?.textContent ?? '').trim() : undefined
}

async function crumbFor(id: string, query = ''): Promise<string | undefined> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/test/:id', component: TestPage }],
  })
  await router.push(`/test/${id}${query}`)
  await router.isReady()
  const wrapper = mount(TestPage, { global: { plugins: [i18n, router] } })
  await flushPromises()
  const crumb = wrapper.find('.tp-head__crumb-category')
  return crumb.exists() ? crumb.text() : undefined
}

describe('TestPage breadcrumb', () => {
  it('reads Extras for a desktop extra (gamepad is category input)', async () => {
    expect(await crumbFor('gamepad')).toBe('Extras')
  })

  it('reads Extras for system on desktop', async () => {
    expect(await crumbFor('system')).toBe('Extras')
  })

  it('reads Extras for a module hidden in this profile', async () => {
    expect(await crumbFor('nfc')).toBe('Extras')
  })

  it('still reads the category for a flow module', async () => {
    expect(await crumbFor('display')).toBe('Display')
  })

  it('reads Extras for gamepad on a tablet, where it is an extra', async () => {
    expect(await crumbFor('gamepad', '?device=tablet')).toBe('Extras')
  })

  // Audit round 2 item 2: the note is a full sentence per profile, not the
  // capitalised switch label interpolated into one string ("not part of the Phone
  // check" / "de Teléfono").
})

describe('TestPage hidden-module note', () => {
  it('names the profile in a lowercase sentence', async () => {
    expect(await noteFor('nfc', 'desktop')).toBe('Not part of the computer check')
  })

  it('uses the phone sentence on a phone', async () => {
    expect(await noteFor('nfc', 'phone')).toBe('Not part of the phone check')
  })

  it('uses the tablet sentence on a tablet', async () => {
    expect(await noteFor('nfc', 'tablet')).toBe('Not part of the tablet check')
  })

  it('never interpolates the capitalised label', async () => {
    const note = await noteFor('nfc', 'phone')
    expect(note).not.toContain('Phone')
  })
})
