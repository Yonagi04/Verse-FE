import { describe, expect, it } from 'vitest'
import type { UsageMetrics } from '../src/types/usage'
import {
  computeInputOutputShares,
  computeMetricDelta,
  computePreviousWindow,
  computeUsageQuality,
  formatAvgCostPerRequest,
  formatAvgTokensPerRequest,
  formatBucketLabel,
  formatCompactNumber,
  formatInteger,
  formatRatioPercent,
  formatSnapshotTime,
  formatUnitCostPerMillion,
  resolveDrilldownFilterId,
  resolvePresetRange,
} from '../src/utils/usage'

function makeMetrics(overrides: Partial<UsageMetrics> = {}): UsageMetrics {
  return {
    inputTokens: '700000',
    outputTokens: '300000',
    totalTokens: '1000000',
    requestCount: '1000',
    estimatedCostFen: '1915',
    exactUsageCount: '990',
    estimatedUsageCount: '10',
    unknownUsageCount: '0',
    calculatedCount: '1000',
    unpricedCount: '0',
    uncalculableCount: '0',
    notChargeableCount: '0',
    ...overrides,
  }
}

describe('usage formatting and derived metrics', () => {
  it('formats compact and exact integers safely', () => {
    expect(formatInteger('148624510')).toBe('148,624,510')
    expect(formatInteger(null)).toBe('--')
    expect(formatCompactNumber('148624510')).toBe('148.62M')
    expect(formatCompactNumber('2450')).toBe('2.5K')
    expect(formatCompactNumber('850')).toBe('850')
    expect(formatRatioPercent('0.3426', 1)).toBe('34.3%')
  })

  it('computes unit cost per million tokens and per-request averages', () => {
    expect(formatUnitCostPerMillion('1915', '1000000')).toBe('¥19.15')
    expect(formatUnitCostPerMillion('0', '0')).toBe('--')
    expect(formatAvgTokensPerRequest('1000000', '1000')).toBe('1,000')
    expect(formatAvgTokensPerRequest('1000000', '0')).toBe('--')
    expect(formatAvgCostPerRequest('1915', '1000')).toBe('¥0.0192')
  })

  it('computes input/output share percentages summing to 100%', () => {
    expect(computeInputOutputShares(makeMetrics())).toEqual({
      inputPercent: 70,
      outputPercent: 30,
    })
    expect(computeInputOutputShares(makeMetrics({ inputTokens: '0', outputTokens: '0' }))).toEqual({
      inputPercent: 0,
      outputPercent: 0,
    })
  })

  it('classifies usage quality health based on unknown, unpriced, and exact ratio', () => {
    const healthy = computeUsageQuality(makeMetrics())
    expect(healthy.health).toBe('healthy')
    expect(healthy.exactPercent).toBe(99)

    const unpriced = computeUsageQuality(makeMetrics({ unpricedCount: '5' }))
    expect(unpriced.health).toBe('attention')

    const unknown = computeUsageQuality(makeMetrics({ exactUsageCount: '989', unknownUsageCount: '1' }))
    expect(unknown.health).toBe('attention')
  })

  it('computes period-over-period delta accurately', () => {
    expect(computeMetricDelta('1124', '1000')).toEqual({ label: '+12.4%', direction: 'up' })
    expect(computeMetricDelta('900', '1000')).toEqual({ label: '-10.0%', direction: 'down' })
    expect(computeMetricDelta('500', '0')).toEqual({ label: '新增', direction: 'up' })
    expect(computeMetricDelta('0', '0')).toEqual({ label: '0.0%', direction: 'flat' })
  })
})

describe('usage time presets, comparison windows, and drill-down IDs', () => {
  it('resolves preset ranges with smart granularity pairing', () => {
    const fixedNow = new Date(2026, 11, 13, 10, 0, 0) // 2026-12-13
    expect(resolvePresetRange('24h', fixedNow)).toEqual({
      dateRange: null,
      granularity: 'hour',
    })
    expect(resolvePresetRange('7d', fixedNow)).toEqual({
      dateRange: ['2026-12-07', '2026-12-13'],
      granularity: 'day',
    })
    expect(resolvePresetRange('30d', fixedNow)).toEqual({
      dateRange: ['2026-11-14', '2026-12-13'],
      granularity: 'day',
    })
    expect(resolvePresetRange('month', fixedNow)).toEqual({
      dateRange: ['2026-12-01', '2026-12-13'],
      granularity: 'day',
    })
  })

  it('computes immediately preceding window of identical duration without timezone drift', () => {
    expect(computePreviousWindow('2026-12-07T00:00:00', '2026-12-14T00:00:00')).toEqual({
      from: '2026-11-30T00:00:00',
      to: '2026-12-07T00:00:00',
    })
    expect(computePreviousWindow('2026-12-12T10:00:00', '2026-12-13T10:00:00')).toEqual({
      from: '2026-12-11T10:00:00',
      to: '2026-12-12T10:00:00',
    })
    expect(computePreviousWindow('2026-12-14T00:00:00', '2026-12-07T00:00:00')).toBeNull()
  })

  it('extracts serviceId from model breakdown composite IDs', () => {
    expect(resolveDrilldownFilterId('model', '1042:claude-3-7-sonnet')).toBe('1042')
    expect(resolveDrilldownFilterId('model', '1042:provider:model:v2')).toBe('1042')
    expect(resolveDrilldownFilterId('api_key', '881')).toBe('881')
    expect(resolveDrilldownFilterId('member', '501')).toBe('501')
  })

  it('formats bucket labels and snapshot times cleanly', () => {
    expect(formatBucketLabel('2026-12-13T14:00:00', 'hour')).toBe('12-13 14:00')
    expect(formatBucketLabel('2026-12-13T00:00:00', 'day')).toBe('12-13')
    expect(formatBucketLabel('2026-12-01T00:00:00', 'month')).toBe('2026-12')
    expect(formatSnapshotTime('2026-12-13T14:35:20')).toBe('14:35')
  })
})
