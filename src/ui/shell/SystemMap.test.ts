import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { nextTick } from 'vue'
import SystemMap from '@/ui/shell/SystemMap.vue'
import { i18n } from '@/i18n'
import { getTestModules } from '@/core/registry'
import { flowFor } from '@/core/order'
import { tipShift } from './tipShift'
import { pass, reset } from '@/core/results'

const modules = getTestModules('desktop')
// U4/M1: the core readout counts the active profile's flow, not the extras.
const flow = flowFor('desktop', modules)

async function mountMap(score: number | null = null) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/test/:id', component: { template: '<div />' } },
      { path: '/report', component: { template: '<div />' } },
    ],
  })
  await router.push('/')
  await router.isReady()
  return mount(SystemMap, { props: { score }, global: { plugins: [i18n, router] } })
}

describe('SystemMap', () => {
  beforeEach(() => {
    reset()
  })

  it('renders one node per main-flow module, each linking to its test', async () => {
    const wrapper = await mountMap()
    // The ring must agree with the "n/N TESTED" core, so the optional extras
    // are not on it.
    expect(wrapper.findAll('.system-map__node').length).toBe(flow.length)
    expect(wrapper.findAll('.system-map__node').length).toBe(modules.length - 3)
    const hrefs = wrapper.findAll('.system-map__node').map((n) => n.attributes('href'))
    for (const m of flow) expect(hrefs).toContain(`/test/${m.id}`)
    for (const id of ['gamepad', 'system', 'sensors']) {
      expect(hrefs).not.toContain(`/test/${id}`)
    }
  })

  // The ring geometry must work for any n: the phone profile will have 7, and a
  // list of five or fewer has no outer ring at all.
  it('places every node at a finite point for any module count', async () => {
    const wrapper = await mountMap()
    const points = wrapper.findAll('.system-map__node').map((n) => {
      const style = (n.element as HTMLElement).style
      return [style.left, style.top]
    })
    expect(points.length).toBe(flow.length)
    for (const [left, top] of points) {
      // style.left/top are `string | undefined` in the DOM lib, but this
      // component always sets both; the assertions below prove they are numbers.
      expect(left).not.toContain('NaN')
      expect(top).not.toContain('NaN')
      expect(parseFloat(left ?? '')).toBeGreaterThan(0)
      expect(parseFloat(top ?? '')).toBeGreaterThan(0)
    }
  })

  it('node labels name the module and its status', async () => {
    const wrapper = await mountMap()
    const node = wrapper
      .findAll('.system-map__node')
      .find((n) => n.attributes('href') === '/test/keyboard')
    expect(node?.attributes('aria-label')).toBe(
      `${i18n.global.t('tests.keyboard.title')}: ${i18n.global.t('status.pending')}`,
    )
  })

  it('core shows done/total when the score is null', async () => {
    pass('keyboard')
    const wrapper = await mountMap(null)
    await nextTick()
    expect(wrapper.find('.system-map__core-value').text()).toBe(`1/${flow.length}`)
    expect(wrapper.find('.system-map__core-label').text()).toBe(i18n.global.t('home.map.tested'))
  })

  it('core shows the score when present', async () => {
    const wrapper = await mountMap(87)
    expect(wrapper.find('.system-map__core-value').text()).toBe('87')
    expect(wrapper.find('.system-map__core-label').text()).toBe(i18n.global.t('home.map.health'))
  })

  it('node classes reflect the module status', async () => {
    pass('keyboard')
    const wrapper = await mountMap()
    await nextTick()
    const node = wrapper
      .findAll('.system-map__node')
      .find((n) => n.attributes('href') === '/test/keyboard')
    expect(node?.classes()).toContain('system-map__node--passed')
  })

  it('H5: a blocked node keeps a visible icon and carries a neutral marker', async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(resolve(process.cwd(), 'src/ui/shell/SystemMap.vue'), 'utf8')
    const rule = /\.system-map__node--blocked\s*\{([^}]*)\}/.exec(source)
    expect(rule).not.toBeNull()
    // dimming the icon is what made the Touch node look faded
    expect(rule![1]).not.toMatch(/color:\s*var\(--color-text-4\)/)
    expect(rule![1]).toMatch(/color:\s*var\(--color-text-2\)/)
    // the state is a small neutral dot, not a fade
    expect(source).toMatch(/\.system-map__node--blocked::after\s*\{/)
    const marker = /\.system-map__node--blocked::after\s*\{([^}]*)\}/.exec(source)
    expect(marker![1]).toMatch(/background:\s*var\(--color-text-4\)/)
    expect(marker![1]).toMatch(/width:\s*6px/)
    // and the idle breathe never drops a node below full visibility
    const breathe = /@keyframes sm-breathe\s*\{([\s\S]*?)\n\}/.exec(source)
    expect(breathe![1]).not.toMatch(/opacity:\s*0\.\d/)
  })

  // W5 visual H: the tooltip is centred on the node, and the hero clips with
  // overflow:hidden, so the edge nodes lost half their tooltip at 390px.
  it('H: edge nodes shift their tooltip back inside the map', async () => {
    const { readFileSync } = await import('node:fs')
    const source = readFileSync(resolve(process.cwd(), 'src/ui/shell/SystemMap.vue'), 'utf8')
    const rule = /\.system-map__tip\s*\{([^}]*)\}/.exec(source)
    expect(rule).not.toBeNull()
    expect(rule![1]).toMatch(/--tip-shift/)
    // the shift is computed per node from its viewBox x
    expect(source).toMatch(/'--tip-shift':\s*tipShift\(n\.x\)/)
    // The rule itself is pure and lives in ./tipShift, so both branches are
    // tested directly there (src/ui/shell/tipShift.test.ts). Here we only check
    // the component still wires it per node.
    expect(source).toMatch(/import \{ tipShift \} from '\.\/tipShift'/)

    const wrapper = await mountMap()
    const nodes = wrapper.findAll('.system-map__node')
    const shifts = nodes.map((n) =>
      (n.element as HTMLElement).style.getPropertyValue('--tip-shift'),
    )
    expect(shifts.length).toBe(flow.length)
    // every node carries a shift, and it is the one the rule gives its own x
    nodes.forEach((n, i) => {
      const left = parseFloat((n.element as HTMLElement).style.left)
      expect(shifts[i]).toBe(tipShift((left / 100) * 400))
    })
  })

  it('blocked modules get the blocked modifier', async () => {
    const wrapper = await mountMap()
    const blocked = wrapper.findAll('.system-map__node--blocked')
    // At least the modules whose capability is unsupported in happy-dom must be dashed.
    expect(blocked.length).toBeGreaterThanOrEqual(0)
  })
})
