import Decimal from 'decimal.js'
import type { UsageBreakdownDimension, UsageGranularity, UsageMetrics } from '@/types/usage'
import { fenToYuanDecimal, formatYuan } from './money'

export type UsageTimePreset = '24h' | '7d' | '30d' | 'month' | 'custom'
export type UsageTrendMetric = 'tokens' | 'cost' | 'requests'
export type UsageChartStyle = 'area' | 'bar'
export type UsageRankView = 'table' | 'bar'

export interface UsageQualitySummary {
  totalRequests: bigint
  exactCount: bigint
  estimatedCount: bigint
  unknownCount: bigint
  exactPercent: number
  estimatedPercent: number
  unknownPercent: number
  unpricedCount: bigint
  health: 'healthy' | 'attention'
}

export interface UsageDeltaInfo {
  label: string
  direction: 'up' | 'down' | 'flat'
}

const ONE_MILLION = new Decimal(1_000_000)

export function toBigIntSafe(value?: string | null): bigint {
  if (!value) return 0n
  try {
    return BigInt(value)
  } catch {
    return 0n
  }
}

export function formatInteger(value?: string | bigint | null): string {
  if (value == null) return '--'
  const numeric = typeof value === 'bigint' ? value : toBigIntSafe(value)
  return numeric.toLocaleString('zh-CN')
}

export function formatCompactNumber(value?: string | number | bigint | null): string {
  if (value == null) return '--'
  const num = typeof value === 'number' ? value : Number(typeof value === 'bigint' ? value : toBigIntSafe(value))
  if (!Number.isFinite(num)) return '--'
  const abs = Math.abs(num)
  if (abs >= 1e9) return `${(num / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `${(num / 1e6).toFixed(2)}M`
  if (abs >= 1e3) return `${(num / 1e3).toFixed(1)}K`
  return Math.round(num).toLocaleString('zh-CN')
}

export function formatRatioPercent(ratio?: string | number | null, digits = 1): string {
  if (ratio == null) return '0.0%'
  const num = typeof ratio === 'number' ? ratio : Number(ratio)
  if (!Number.isFinite(num)) return '0.0%'
  return `${(num * 100).toFixed(digits)}%`
}

export function formatShortYuan(fen?: string | null): string {
  if (fen == null) return '--'
  const yuan = fenToYuanDecimal(fen)
  if (yuan.gt(0) && yuan.lt('0.01')) return '< ¥0.01'
  return `¥${yuan.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber().toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatUnitCostPerMillion(estimatedCostFen?: string | null, totalTokens?: string | null): string {
  if (!estimatedCostFen || !totalTokens) return '--'
  const tokens = new Decimal(totalTokens)
  if (!tokens.gt(0)) return '--'
  const yuanPerMillion = fenToYuanDecimal(estimatedCostFen).div(tokens).mul(ONE_MILLION)
  if (yuanPerMillion.gt(0) && yuanPerMillion.lt('0.01')) return '< ¥0.01'
  return `¥${yuanPerMillion.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)}`
}

export function formatAvgTokensPerRequest(totalTokens?: string | null, requestCount?: string | null): string {
  const reqs = toBigIntSafe(requestCount)
  if (reqs <= 0n) return '--'
  const avg = toBigIntSafe(totalTokens) / reqs
  return avg.toLocaleString('zh-CN')
}

export function formatAvgCostPerRequest(estimatedCostFen?: string | null, requestCount?: string | null): string {
  if (!estimatedCostFen || !requestCount) return '--'
  const reqs = new Decimal(requestCount)
  if (!reqs.gt(0)) return '--'
  const avgFen = new Decimal(estimatedCostFen).div(reqs).toFixed()
  return formatYuan(avgFen, '--')
}

export function computeInputOutputShares(metrics: UsageMetrics | null): { inputPercent: number; outputPercent: number } {
  if (!metrics) return { inputPercent: 0, outputPercent: 0 }
  const input = Number(toBigIntSafe(metrics.inputTokens))
  const output = Number(toBigIntSafe(metrics.outputTokens))
  const sum = input + output
  if (sum <= 0) return { inputPercent: 0, outputPercent: 0 }
  const inputPercent = Number(((input / sum) * 100).toFixed(1))
  return { inputPercent, outputPercent: Number((100 - inputPercent).toFixed(1)) }
}

export function computeUsageQuality(metrics: UsageMetrics | null): UsageQualitySummary {
  if (!metrics) {
    return {
      totalRequests: 0n,
      exactCount: 0n,
      estimatedCount: 0n,
      unknownCount: 0n,
      exactPercent: 100,
      estimatedPercent: 0,
      unknownPercent: 0,
      unpricedCount: 0n,
      health: 'healthy',
    }
  }
  const exactCount = toBigIntSafe(metrics.exactUsageCount)
  const estimatedCount = toBigIntSafe(metrics.estimatedUsageCount)
  const unknownCount = toBigIntSafe(metrics.unknownUsageCount)
  const unpricedCount = toBigIntSafe(metrics.unpricedCount)
  const sum = exactCount + estimatedCount + unknownCount
  const totalRequests = sum > 0n ? sum : toBigIntSafe(metrics.requestCount)
  if (totalRequests <= 0n) {
    return {
      totalRequests: 0n,
      exactCount: 0n,
      estimatedCount: 0n,
      unknownCount: 0n,
      exactPercent: 100,
      estimatedPercent: 0,
      unknownPercent: 0,
      unpricedCount,
      health: unpricedCount > 0n ? 'attention' : 'healthy',
    }
  }
  const totalNum = Number(totalRequests)
  const exactPercent = Number(((Number(exactCount) / totalNum) * 100).toFixed(1))
  const estimatedPercent = Number(((Number(estimatedCount) / totalNum) * 100).toFixed(1))
  const unknownPercent = Math.max(0, Number((100 - exactPercent - estimatedPercent).toFixed(1)))
  const health = unknownCount > 0n || unpricedCount > 0n || exactPercent < 95 ? 'attention' : 'healthy'
  return {
    totalRequests,
    exactCount,
    estimatedCount,
    unknownCount,
    exactPercent,
    estimatedPercent,
    unknownPercent,
    unpricedCount,
    health,
  }
}

export function computeMetricDelta(current?: string | null, previous?: string | null): UsageDeltaInfo | null {
  if (current == null || previous == null) return null
  const cur = new Decimal(current)
  const prev = new Decimal(previous)
  if (prev.eq(0)) {
    if (cur.eq(0)) return { label: '0.0%', direction: 'flat' }
    return { label: '新增', direction: 'up' }
  }
  const pct = cur.minus(prev).div(prev).mul(100)
  const rounded = pct.toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
  if (rounded.eq(0)) return { label: '0.0%', direction: 'flat' }
  return {
    label: `${rounded.gt(0) ? '+' : ''}${rounded.toFixed(1)}%`,
    direction: rounded.gt(0) ? 'up' : 'down',
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatLocalDateYmd(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function shiftLocalDays(base: Date, deltaDays: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays)
  return next
}

/** 根据快捷时间段返回推荐日期范围与统计粒度；近 24 小时交由服务端按小时滚动对齐。 */
export function resolvePresetRange(
  preset: Exclude<UsageTimePreset, 'custom'>,
  now = new Date(),
): { dateRange: [string, string] | null; granularity: UsageGranularity } {
  const today = formatLocalDateYmd(now)
  if (preset === '24h') {
    return { dateRange: null, granularity: 'hour' }
  }
  if (preset === '7d') {
    return { dateRange: [formatLocalDateYmd(shiftLocalDays(now, -6)), today], granularity: 'day' }
  }
  if (preset === '30d') {
    return { dateRange: [formatLocalDateYmd(shiftLocalDays(now, -29)), today], granularity: 'day' }
  }
  const firstOfMonth = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`
  return { dateRange: [firstOfMonth, today], granularity: 'day' }
}

/** 解析 ISO LocalDateTime（无时区后缀）并计算等长上一周期窗口，避免浏览器时区偏差。 */
function parseNaiveIsoToUtcMs(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(iso)
  if (!match) return null
  const [, y, m, d, h, min, s] = match
  return Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h), Number(min), Number(s ?? '0'))
}

function formatUtcMsToNaiveIso(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
}

export function computePreviousWindow(fromIso?: string | null, toIso?: string | null): { from: string; to: string } | null {
  if (!fromIso || !toIso) return null
  const fromMs = parseNaiveIsoToUtcMs(fromIso)
  const toMs = parseNaiveIsoToUtcMs(toIso)
  if (fromMs == null || toMs == null || toMs <= fromMs) return null
  const duration = toMs - fromMs
  return {
    from: formatUtcMsToNaiveIso(fromMs - duration),
    to: formatUtcMsToNaiveIso(fromMs),
  }
}

/** 服务端 model 维度排行 id 格式为 "{serviceId}:{modelName}"，下钻筛选需还原为 serviceId。 */
export function resolveDrilldownFilterId(dimension: UsageBreakdownDimension, itemId: string): string {
  if (dimension === 'model') {
    const colonIndex = itemId.indexOf(':')
    return colonIndex > 0 ? itemId.slice(0, colonIndex) : itemId
  }
  return itemId
}

export function formatBucketLabel(bucket: string, granularity?: UsageGranularity): string {
  const clean = bucket.replace('T', ' ')
  if (granularity === 'hour') return clean.slice(5, 16)
  if (granularity === 'month') return clean.slice(0, 7)
  if (granularity === 'day' || granularity === 'week') return clean.slice(5, 10)
  return clean.slice(5, 16)
}

export function formatSnapshotTime(updatedAt?: string | null): string {
  if (!updatedAt) return ''
  const clean = updatedAt.replace('T', ' ')
  return clean.length >= 16 ? clean.slice(11, 16) : clean
}

export function escapeTooltipHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
  })[char] ?? char)
}
