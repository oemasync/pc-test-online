import { describe, expect, it } from 'vitest'
import { computeScore } from '@/core/score'
import type { TestResult } from '@/core/types'

describe('score', () => {
  it('computes score and grade', () => {
    const results: Record<string, TestResult> = {
      a: { id: 'a', status: 'passed', durationMs: 0, details: {} },
      b: { id: 'b', status: 'failed', durationMs: 0, details: {} },
      c: { id: 'c', status: 'skipped', durationMs: 0, details: {} },
      d: { id: 'd', status: 'pending', durationMs: 0, details: {} },
    }
    const s = computeScore(results, ['a', 'b', 'c', 'd'])
    expect(s.score).toBe(50)
    expect(s.grade).toBe('D')
    expect(s.passed).toBe(1)
    expect(s.failed).toBe(1)
    expect(s.skipped).toBe(1)
    expect(s.untested).toBe(1)
    expect(s.total).toBe(4)
  })

  it('null when no pass/fail', () => {
    const results: Record<string, TestResult> = {}
    const s = computeScore(results, ['a'])
    expect(s.score).toBeNull()
    expect(s.grade).toBeNull()
  })

  it('grade thresholds', () => {
    const mk = (passed: number, failed: number) => {
      const r: Record<string, TestResult> = {}
      for (let i = 0; i < passed; i++)
        r[`p${i}`] = { id: `p${i}`, status: 'passed', durationMs: 0, details: {} }
      for (let i = 0; i < failed; i++)
        r[`f${i}`] = { id: `f${i}`, status: 'failed', durationMs: 0, details: {} }
      return r
    }
    expect(
      computeScore(
        mk(9, 1),
        Array.from({ length: 10 }, (_, i) => (i < 9 ? `p${i}` : `f0`)),
      ).grade,
    ).toBe('A')
  })
})
