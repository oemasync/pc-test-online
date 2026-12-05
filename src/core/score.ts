import type { TestResult } from './types'

export interface HealthScore {
  score: number | null
  grade: 'A' | 'B' | 'C' | 'D' | 'F' | null
  passed: number
  failed: number
  skipped: number
  untested: number
  total: number
}

export function computeScore(
  results: Record<string, TestResult>,
  moduleIds: string[],
): HealthScore {
  let passed = 0
  let failed = 0
  let skipped = 0
  let untested = 0
  const total = moduleIds.length
  for (const id of moduleIds) {
    const r = results[id]
    const status = r?.status ?? 'pending'
    if (status === 'passed') passed += 1
    else if (status === 'failed') failed += 1
    else if (status === 'skipped') skipped += 1
    else untested += 1
  }
  const denom = passed + failed
  const score = denom >= 1 ? Math.round((100 * passed) / denom) : null
  let grade: HealthScore['grade'] = null
  if (score !== null) {
    if (score >= 90) grade = 'A'
    else if (score >= 75) grade = 'B'
    else if (score >= 60) grade = 'C'
    else if (score >= 40) grade = 'D'
    else grade = 'F'
  }
  return { score, grade, passed, failed, skipped, untested, total }
}
