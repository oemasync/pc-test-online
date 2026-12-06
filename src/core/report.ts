import pkg from '../../package.json'
import { getAllResults } from './results'
import { getTestModules } from './registry'
import { flowFor } from './order'
import { getEnvironment } from './environment'
import { computeScore } from './score'
import type { DeviceProfile, TestResult } from './types'
import type { EnvironmentInfo } from './environment'
import type { HealthScore } from './score'

export interface ReportV2 {
  schema: 2
  appVersion: string
  createdAt: string
  /** M1: the device profile this check was run under. Old reports (schema 2
   *  without it) read as desktop. */
  profile?: DeviceProfile
  environment: EnvironmentInfo | null
  score: HealthScore
  results: Array<TestResult & { titleKey: string }>
}

export async function buildReportV2(profile: DeviceProfile = 'desktop'): Promise<ReportV2> {
  let environment: EnvironmentInfo | null
  try {
    environment = await getEnvironment()
  } catch {
    environment = null
  }
  // M1: the report covers the active profile's flow. An extra is never scored
  // and never appears in the report's results or totals.
  const modules = flowFor(profile, getTestModules(profile))
  const resultsMap = getAllResults()
  const moduleIds = modules.map((m) => m.id)
  const score = computeScore(resultsMap, moduleIds)
  const results: Array<TestResult & { titleKey: string }> = modules.map((m) => {
    const r = resultsMap[m.id]
    const base: TestResult = r
      ? { ...r }
      : { id: m.id, status: 'pending', durationMs: 0, details: {} }
    return { ...base, titleKey: m.titleKey }
  })
  return {
    schema: 2,
    appVersion: pkg.version,
    createdAt: new Date().toISOString(),
    profile,
    environment,
    score,
    results,
  }
}

export async function exportJson(filename?: string): Promise<void> {
  const report = await buildReportV2()
  const date = new Date().toISOString().slice(0, 10)
  const name = filename ?? `pc-test-report-${date}.json`
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
