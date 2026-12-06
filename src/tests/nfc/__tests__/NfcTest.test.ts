import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountWithPlugins } from '@/test-utils/mount'
import { getResult, reset } from '@/core/results'

const mountTest = async () => {
  const NfcTest = (await import('../NfcTest.vue')).default
  return mountWithPlugins(NfcTest)
}

interface FakeReader {
  onreading:
    ((e: { serialNumber: string; message: { records: { recordType: string }[] } }) => void) | null
  onreadingerror: (() => void) | null
  scan: ReturnType<typeof vi.fn>
}

/** Installs a NDEFReader stand-in that records the instance it built. */
function installNfc(): { readers: FakeReader[] } {
  const readers: FakeReader[] = []
  class FakeNDEFReader implements FakeReader {
    onreading: FakeReader['onreading'] = null
    onreadingerror: FakeReader['onreadingerror'] = null
    scan = vi.fn(() => Promise.resolve())
    constructor() {
      readers.push(this)
    }
  }
  Object.defineProperty(window, 'NDEFReader', {
    value: FakeNDEFReader,
    configurable: true,
    writable: true,
  })
  return { readers }
}

function reading(serial = '04a2b3c4d5e6f7', types = ['text', 'url']) {
  return { serialNumber: serial, message: { records: types.map((recordType) => ({ recordType })) } }
}

describe('NfcTest', () => {
  beforeEach(() => {
    reset()
  })

  afterEach(() => {
    delete (window as { NDEFReader?: unknown }).NDEFReader
    vi.restoreAllMocks()
  })

  it('shows the unsupported card when NDEFReader is absent', async () => {
    const wrapper = await mountTest()
    expect(wrapper.find('[data-testid="nfc-unsupported"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="nfc-unsupported"]').text()).toContain('Chrome on Android')
    expect(wrapper.find('[data-testid="nfc-scan"]').exists()).toBe(false)
  })

  it('scans only from a tap', async () => {
    const { readers } = installNfc()
    const wrapper = await mountTest()
    expect(readers).toHaveLength(0)

    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')
    expect(readers).toHaveLength(1)
    expect(readers[0]?.scan).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="nfc-scanning"]').exists()).toBe(true)
  })

  it('passes on a read and shows the truncated serial and record types', async () => {
    const { readers } = installNfc()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')

    readers[0]?.onreading?.(reading())
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="nfc-result"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="nfc-serial"]').text()).toBe('E6F7')
    expect(wrapper.get('[data-testid="nfc-record-types"]').text()).toBe('text,url')
    expect(wrapper.get('[data-testid="nfc-reads"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeUndefined()
  })

  it('never stores the full serial in the result', async () => {
    const { readers } = installNfc()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')
    readers[0]?.onreading?.(reading())
    await wrapper.vm.$nextTick()
    await wrapper.get('[data-testid="pass-button"]').trigger('click')

    const stored = getResult('nfc')
    expect(stored?.details?.serialTail).toBe('E6F7')
    expect(JSON.stringify(stored)).not.toMatch(/04a2b3c4d5e6f7/i)
  })

  it('shows the error state when the read fails and allows a retry', async () => {
    const { readers } = installNfc()
    const wrapper = await mountTest()
    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')

    readers[0]?.onreadingerror?.()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="nfc-error"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="pass-button"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')
    expect(readers).toHaveLength(2)
  })

  it('shows the error state when scan() rejects', async () => {
    installNfc()
    const wrapper = await mountTest()
    // A reader whose scan() rejects, as a locked/insecure context would.
    Object.defineProperty(window, 'NDEFReader', {
      value: class {
        onreading = null
        onreadingerror = null
        scan = vi.fn(() => Promise.reject(new Error('NotAllowedError')))
      },
      configurable: true,
      writable: true,
    })

    await wrapper.get('[data-testid="nfc-scan"]').trigger('click')
    await wrapper.vm.$nextTick()
    await Promise.resolve()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="nfc-error"]').exists()).toBe(true)
  })
})
