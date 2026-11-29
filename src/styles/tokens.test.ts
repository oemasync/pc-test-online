import tokensCss from './tokens.css?raw'
import { describe, expect, it } from 'vitest'

describe('tokens.css', () => {
  it('has no self-referential alias (cycle)', () => {
    const selfRef = /--([a-zA-Z0-9-]+)\s*:\s*var\(\s*--\1\s*\)/g
    const matches = tokensCss.match(selfRef)
    expect(matches).toBeNull()
  })
})

