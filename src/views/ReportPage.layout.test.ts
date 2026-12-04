import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/* W5 visual A-D and F: layout rules that only show up at narrow widths in
   Spanish. Asserted on the stylesheet source, the way the existing R3 case does,
   because happy-dom does not lay out. */

const source = () =>
  readFileSync(resolve(process.cwd(), 'src/views/ReportPage.vue'), 'utf8')

const rule = (css: string, selector: string) => {
  const m = new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`).exec(css)
  return m ? m[1]! : null
}

describe('ReportPage narrow-width layout', () => {
  it('A: .readings has a column gap so a value cannot touch the next label', () => {
    const body = rule(source(), '.readings')
    expect(body).not.toBeNull()
    expect(body).toMatch(/column-gap:\s*var\(--sp-6\)/)
  })

  it('C: the reading label wraps instead of ellipsizing', () => {
    const body = rule(source(), '.readings__label')
    expect(body).not.toBeNull()
    expect(body).not.toMatch(/text-overflow:\s*ellipsis/)
    expect(body).not.toMatch(/white-space:\s*nowrap/)
    expect(body).toMatch(/overflow-wrap:\s*anywhere/)
  })

  it('B: the counter strip is four shrinkable columns, tighter under 640px', () => {
    const css = source()
    const body = rule(css, '.counter-strip')
    expect(body).not.toBeNull()
    expect(body).toMatch(/grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/)
    const block = /@media \(max-width: 639px\) \{([\s\S]*?)\n\}/.exec(css)
    expect(block).not.toBeNull()
    expect(block![1]).toMatch(/\.counter-strip__cell\s*\{[^}]*min-width:\s*0/)
    expect(block![1]).toMatch(/\.counter-strip__cell\s*\{[^}]*padding:\s*var\(--sp-2\)/)
  })

  it('D: the worker title wraps at narrow widths instead of ellipsizing', () => {
    const block = /@media \(max-width: 639px\) \{([\s\S]*?)\n\}/.exec(source())
    expect(block).not.toBeNull()
    const body = /\.worker__title\s*\{([^}]*)\}/.exec(block![1] ?? '')
    expect(body).not.toBeNull()
    expect(body![1]).toMatch(/white-space:\s*normal/)
    expect(body![1]).toMatch(/text-overflow:\s*clip/)
  })
})