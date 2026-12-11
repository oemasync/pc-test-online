import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { useDeviceProfile, reportExportTitleKey, reportTitleKey } from './useDeviceProfile'

const en = (k: string) => i18n.global.t(k, {}, { locale: 'en' })
const es = (k: string) => i18n.global.t(k, {}, { locale: 'es' })

describe('reportTitleKey (M3)', () => {
  it('maps each profile to its title key', () => {
    expect(reportTitleKey('desktop')).toBe('report.title')
    expect(reportTitleKey('phone')).toBe('report.titlePhone')
    expect(reportTitleKey('tablet')).toBe('report.titleTablet')
  })

  it('desktop keeps the historic wording in both locales', () => {
    expect(en(reportTitleKey('desktop'))).toBe('Your PC health report')
    expect(es(reportTitleKey('desktop'))).toBe('Informe de salud de tu PC')
  })

  it('names the phone and the tablet in English', () => {
    expect(en(reportTitleKey('phone'))).toBe('Your phone health report')
    expect(en(reportTitleKey('tablet'))).toBe('Your tablet health report')
  })

  it('names the teléfono and the tableta in Spanish', () => {
    expect(es(reportTitleKey('phone'))).toBe('Informe de salud de tu teléfono')
    expect(es(reportTitleKey('tablet'))).toBe('Informe de salud de tu tableta')
  })
})

describe('reportExportTitleKey (M3)', () => {
  it('maps each profile to its export-title key', () => {
    expect(reportExportTitleKey('desktop')).toBe('report.exportTitle')
    expect(reportExportTitleKey('phone')).toBe('report.exportTitlePhone')
    expect(reportExportTitleKey('tablet')).toBe('report.exportTitleTablet')
  })

  it('keeps the historic desktop <title> byte-identical', () => {
    expect(en(reportExportTitleKey('desktop'))).toBe('PC Test — health report')
    expect(es(reportExportTitleKey('desktop'))).toBe('PC Test — informe de salud')
  })

  it('names the device in the phone and tablet export titles', () => {
    expect(en(reportExportTitleKey('phone'))).toBe('PC Test — phone health report')
    expect(en(reportExportTitleKey('tablet'))).toBe('PC Test — tablet health report')
    expect(es(reportExportTitleKey('phone'))).toBe('PC Test — informe de salud del teléfono')
    expect(es(reportExportTitleKey('tablet'))).toBe('PC Test — informe de salud de la tableta')
  })
})

describe('useDeviceProfile (M3 title wiring)', () => {
  it('the active profile drives the title key', () => {
    const { profile, setProfile } = useDeviceProfile()
    setProfile('phone')
    expect(en(reportTitleKey(profile.value))).toBe('Your phone health report')
    expect(en(reportExportTitleKey(profile.value))).toBe('PC Test — phone health report')
    setProfile('tablet')
    expect(en(reportTitleKey(profile.value))).toBe('Your tablet health report')
    setProfile(null)
    expect(profile.value).toBe('desktop')
    expect(en(reportTitleKey(profile.value))).toBe('Your PC health report')
  })
})
