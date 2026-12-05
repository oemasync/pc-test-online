import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { injectIntoHtml } from './htmlInject'

const TMP = path.join(process.cwd(), 'tmp', 'htmlinject-test')

function scratch(name: string, content: string): string {
  fs.mkdirSync(TMP, { recursive: true })
  const file = path.join(TMP, name)
  fs.writeFileSync(file, content)
  return file
}

afterEach(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
})

describe('injectIntoHtml', () => {
  it('replaces the placeholder with the given tags', () => {
    const file = scratch('a.html', '<head><!--P--></head>')
    const n = injectIntoHtml(file, '<!--P-->', ['  <link rel="x" />', '  <link rel="y" />'])
    expect(n).toBe(2)
    expect(fs.readFileSync(file, 'utf8')).toBe(
      '<head>  <link rel="x" />\n  <link rel="y" /></head>',
    )
  })

  it('leaves the file alone when the placeholder is absent', () => {
    const file = scratch('b.html', '<head></head>')
    expect(injectIntoHtml(file, '<!--P-->', ['  <link rel="x" />'])).toBe(0)
    expect(fs.readFileSync(file, 'utf8')).toBe('<head></head>')
  })

  it('does nothing when there are no tags', () => {
    const file = scratch('c.html', '<head><!--P--></head>')
    expect(injectIntoHtml(file, '<!--P-->', [])).toBe(0)
    expect(fs.readFileSync(file, 'utf8')).toBe('<head><!--P--></head>')
  })

  it('does nothing when the file does not exist', () => {
    expect(injectIntoHtml(path.join(TMP, 'missing.html'), '<!--P-->', ['x'])).toBe(0)
  })

  it('replaces only the first occurrence', () => {
    const file = scratch('d.html', '<!--P--><!--P-->')
    expect(injectIntoHtml(file, '<!--P-->', ['X'])).toBe(1)
    expect(fs.readFileSync(file, 'utf8')).toBe('X<!--P-->')
  })
})
