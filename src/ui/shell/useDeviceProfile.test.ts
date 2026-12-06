import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { i18n } from '@/i18n'
// M1: the composable is module-level state, so each test needs a fresh copy of
// the module. `vi.resetModules()` plus a dynamic import is the only way to get
// one, and it also re-runs detection against the window the test set up. The
// switch is imported through the same reset so it binds the same instance.
async function fresh() {
  vi.resetModules()
  const mod = await import('./useDeviceProfile')
  const ProfileSwitch = (await import('./ProfileSwitch.vue')).default
  return { ...mod, ProfileSwitch }
}

function setQuery(search: string): void {
  window.history.replaceState(null, '', `/pc-test-online/${search}`)
}

describe('useDeviceProfile', () => {
  beforeEach(() => {
    localStorage.clear()
    setQuery('')
  })

  afterEach(() => {
    localStorage.clear()
    setQuery('')
  })

  it('detects the profile from the window when there is no override', async () => {
    const { useDeviceProfile } = await fresh()
    const { profile, detected, override } = useDeviceProfile()
    expect(override.value).toBe(null)
    // happy-dom reports a fine pointer and no touch, so this is a desktop.
    expect(detected.value).toBe('desktop')
    expect(profile.value).toBe(detected.value)
  })

  it('prefers the ?device= query over storage and detection', async () => {
    localStorage.setItem('pc-test-online:device-profile', 'tablet')
    setQuery('?device=phone')
    const { useDeviceProfile } = await fresh()
    const { profile, override } = useDeviceProfile()
    expect(override.value).toBe('phone')
    expect(profile.value).toBe('phone')
  })

  it('falls back to the stored override when there is no query', async () => {
    localStorage.setItem('pc-test-online:device-profile', 'tablet')
    const { useDeviceProfile } = await fresh()
    const { profile, override } = useDeviceProfile()
    expect(override.value).toBe('tablet')
    expect(profile.value).toBe('tablet')
  })

  it('ignores a junk stored value and detects instead', async () => {
    localStorage.setItem('pc-test-online:device-profile', 'banana')
    const { useDeviceProfile } = await fresh()
    const { profile, override } = useDeviceProfile()
    expect(override.value).toBe(null)
    expect(profile.value).toBe('desktop')
  })

  it('setProfile stores the choice and re-filters live', async () => {
    const { useDeviceProfile } = await fresh()
    const { profile, setProfile } = useDeviceProfile()
    setProfile('phone')
    await nextTick()
    expect(profile.value).toBe('phone')
    expect(localStorage.getItem('pc-test-online:device-profile')).toBe('phone')
    setProfile('tablet')
    await nextTick()
    expect(profile.value).toBe('tablet')
    // null goes back to detection
    setProfile(null)
    await nextTick()
    expect(profile.value).toBe('desktop')
    expect(localStorage.getItem('pc-test-online:device-profile')).toBe(null)
  })

  it('setProfile ignores a value that is not a profile', async () => {
    const { useDeviceProfile } = await fresh()
    const { profile, setProfile } = useDeviceProfile()
    setProfile('desktop')
    // A cast keeps the call honest about what the guard is for.
    setProfile('tv' as unknown as 'desktop')
    expect(profile.value).toBe('desktop')
  })

  it('a query URL stays authoritative: setProfile rewrites the query, not storage', async () => {
    setQuery('?device=phone')
    const { useDeviceProfile } = await fresh()
    const { profile, setProfile } = useDeviceProfile()
    expect(profile.value).toBe('phone')

    setProfile('tablet')
    await nextTick()
    expect(profile.value).toBe('tablet')
    // the URL now carries the new choice, so a reload keeps it
    expect(window.location.search).toContain('device=tablet')
    // and the query was not persisted to storage
    expect(localStorage.getItem('pc-test-online:device-profile')).toBe(null)

    // Auto removes the parameter and returns to detection
    setProfile(null)
    await nextTick()
    expect(window.location.search).not.toContain('device=')
    expect(profile.value).toBe('desktop')
  })

  it('profileLabelKey names each profile', async () => {
    const { profileLabelKey } = await fresh()
    expect(profileLabelKey('phone')).toBe('profile.phone')
    expect(profileLabelKey('tablet')).toBe('profile.tablet')
    expect(profileLabelKey('desktop')).toBe('profile.desktop')
  })
})

describe('ProfileSwitch', () => {
  beforeEach(() => {
    localStorage.clear()
    setQuery('')
  })

  afterEach(() => {
    localStorage.clear()
    setQuery('')
  })

  async function mountSwitch() {
    const mod = await fresh()
    const wrapper = mount(mod.ProfileSwitch, { global: { plugins: [i18n] } })
    await nextTick()
    return { wrapper, ...mod }
  }

  it('offers Phone, Tablet, Computer and Auto', async () => {
    const { wrapper } = await mountSwitch()
    const labels = wrapper.findAll('.profile-switch__option').map((b) => b.text())
    expect(labels).toHaveLength(4)
    expect(labels[0]).toBe(i18n.global.t('profile.phone'))
    expect(labels[1]).toBe(i18n.global.t('profile.tablet'))
    expect(labels[2]).toBe(i18n.global.t('profile.desktop'))
    // the Auto option names the detected profile
    expect(labels[3]).toBe(
      i18n.global.t('profile.auto', { profile: i18n.global.t('profile.desktop') }),
    )
  })

  it('marks the active option with aria-pressed', async () => {
    const { wrapper, useDeviceProfile } = await mountSwitch()
    useDeviceProfile().setProfile('phone')
    await nextTick()
    expect(wrapper.find('[data-testid="profile-phone"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="profile-desktop"]').attributes('aria-pressed')).toBe('false')
  })

  it('Auto is pressed when there is no override', async () => {
    const { wrapper } = await mountSwitch()
    // data-testid uses the null option's key, which is "auto"
    expect(wrapper.find('[data-testid="profile-auto"]').attributes('aria-pressed')).toBe('true')
  })

  it('clicking an option switches the profile', async () => {
    const { wrapper, useDeviceProfile } = await mountSwitch()
    await wrapper.find('[data-testid="profile-tablet"]').trigger('click')
    await nextTick()
    expect(useDeviceProfile().profile.value).toBe('tablet')
    expect(wrapper.find('[data-testid="profile-tablet"]').attributes('aria-pressed')).toBe('true')
  })

  it('clicking Auto returns to detection', async () => {
    setQuery('?device=phone')
    const { wrapper, useDeviceProfile } = await mountSwitch()
    expect(useDeviceProfile().profile.value).toBe('phone')
    await wrapper.find('[data-testid="profile-auto"]').trigger('click')
    await nextTick()
    expect(useDeviceProfile().profile.value).toBe('desktop')
  })

  it('notInCheckKey names a sentence per profile', async () => {
    const { notInCheckKey } = await fresh()
    expect(notInCheckKey('phone')).toBe('profile.notInCheckPhone')
    expect(notInCheckKey('tablet')).toBe('profile.notInCheckTablet')
    expect(notInCheckKey('desktop')).toBe('profile.notInCheckDesktop')
  })
})
