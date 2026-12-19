import { describe, expect, it } from 'vitest'
import { resolveHeaderPlanEntry } from '@/utils/tenantPlanEntry'

const NOW = new Date(2026, 11, 19, 12, 0, 0)

describe('resolveHeaderPlanEntry', () => {
  it('keeps upgrade guidance for free and standard tiers', () => {
    expect(resolveHeaderPlanEntry('FREE', null, NOW)).toMatchObject({ label: '升级方案', badge: null, expiring: false })
    expect(resolveHeaderPlanEntry('STANDARD', '2026-12-20T00:00:00', NOW)).toMatchObject({ label: '升级尊享版', badge: null })
  })

  it('guides premium tenants to renew and shows expiry date without badge when far from expiry', () => {
    const copy = resolveHeaderPlanEntry('PREMIUM', '2027-06-30T23:59:59', NOW)
    expect(copy).toMatchObject({ label: '续订尊享版', badge: null, expiring: false })
    expect(copy.hint).toContain('2027-06-30')
    expect(resolveHeaderPlanEntry('PREMIUM', null, NOW)).toMatchObject({ label: '续订尊享版', badge: null })
    expect(resolveHeaderPlanEntry('PREMIUM', 'not-a-date', NOW)).toMatchObject({ badge: null, expiring: false })
  })

  it('highlights remaining natural days within the 7-day reminder window', () => {
    expect(resolveHeaderPlanEntry('PREMIUM', '2026-12-26T09:00:00', NOW)).toMatchObject({ badge: '7 天后到期', expiring: true })
    expect(resolveHeaderPlanEntry('PREMIUM', '2026-12-27T00:00:00', NOW)).toMatchObject({ badge: null, expiring: false })
    expect(resolveHeaderPlanEntry('PREMIUM', '2026-12-20T08:00:00', NOW)).toMatchObject({ badge: '明日到期' })
    expect(resolveHeaderPlanEntry('PREMIUM', '2026-12-19T23:00:00', NOW)).toMatchObject({ badge: '今日到期' })
  })

  it('marks an already elapsed premium period as expired', () => {
    const copy = resolveHeaderPlanEntry('PREMIUM', '2026-12-19T11:59:00', NOW)
    expect(copy).toMatchObject({ label: '续订尊享版', badge: '已到期', expiring: true })
  })
})
