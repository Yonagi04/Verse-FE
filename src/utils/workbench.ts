import Decimal from 'decimal.js'
import type { Role, TenantType } from '@/types/user'
import type { TenantCostStatus } from '@/types/tenantCostBudget'
import type { CostBudgetPeriodStatus, BudgetPeriod } from '@/types/costBudget'
import { fenToYuanDecimal } from '@/utils/money'

export type QuickstartLang = 'curl' | 'python' | 'node'
export type WorkbenchTrendRange = '24h' | '7d' | '30d'
export type WorkbenchTrendMetric = 'tokens' | 'cost' | 'requests'

export interface OnboardingStepItem {
  id: 'llm' | 'key' | 'call' | 'budget'
  title: string
  description: string
  actionLabel: string
  route?: string
  actionType?: 'quickstart'
  done: boolean
}

export interface BudgetCardViewModel {
  status: 'unconfigured' | 'normal' | 'warning' | 'limited' | 'unknown' | 'summary'
  statusLabel: string
  statusColor: string
  periodLabel: string
  usedText: string
  limitText: string
  percent: number
  thresholdPercent: number | null
  message: string
}

export function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function formatRoleLabel(role?: Role | string | null): string {
  if (role === 'SUPER_ADMIN') return '超级管理员'
  if (role === 'ADMIN') return '管理员'
  if (role === 'MEMBER') return '普通成员'
  return '成员'
}

export function formatTenantTypeLabel(type?: TenantType | string | null): string {
  if (type === 'PERSONAL') return '个人租户'
  if (type === 'TEAM') return '团队租户'
  return '工作空间'
}

export function formatWorkbenchYuan(value: string | null | undefined, nullText = '--'): string {
  if (value == null || value === '') return nullText
  try {
    const yuan = fenToYuanDecimal(value)
    return `¥${yuan.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)}`
  } catch {
    return nullText
  }
}

export function formatBigIntCount(value?: string | number | null): string {
  if (value == null || value === '') return '--'
  try {
    return BigInt(value).toLocaleString()
  } catch {
    return String(value)
  }
}

export function formatCompactTokens(value?: string | number | null): string {
  if (value == null || value === '') return '--'
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`
  return Math.round(num).toLocaleString()
}

export function formatLatency(latencyMs?: number | null): string {
  if (latencyMs == null || !Number.isFinite(latencyMs)) return '--'
  if (latencyMs >= 1000) return `${(latencyMs / 1000).toFixed(2)}s`
  return `${Math.round(latencyMs)}ms`
}

function hasPositiveCount(value: string | number | null | undefined): boolean {
  if (value == null || value === '') return false
  try {
    return BigInt(value) > 0n
  } catch {
    return Number(value) > 0
  }
}

export function buildOnboardingSteps(input: {
  llmCount: number | null
  apiKeyCount: number | null
  todayRequestCount?: string | null
  recent7dRequestCount: string | null | undefined
  auditLogTotal?: number | null
  hasPlaygroundHistory?: boolean
  budgetConfigured: boolean
  canManageLlm: boolean
}): OnboardingStepItem[] {
  const hasLlm = (input.llmCount ?? 0) > 0
  const hasKey = (input.apiKeyCount ?? 0) > 0
  const hasCalls =
    hasPositiveCount(input.todayRequestCount) ||
    hasPositiveCount(input.recent7dRequestCount) ||
    (input.auditLogTotal ?? 0) > 0 ||
    Boolean(input.hasPlaygroundHistory)

  const steps: OnboardingStepItem[] = []
  if (input.canManageLlm) {
    steps.push({
      id: 'llm',
      title: '添加首个 LLM 模型服务',
      description: '配置 OpenAI、Claude、DeepSeek 等上游模型通道。',
      actionLabel: hasLlm ? '查看服务' : '去添加',
      route: '/llm-services',
      done: hasLlm,
    })
  }
  steps.push(
    {
      id: 'key',
      title: '生成第一个 API Key',
      description: '创建网关调用凭证，支持设置有效期与独立预算上限。',
      actionLabel: hasKey ? '管理 Key' : '去创建',
      route: '/api-keys',
      done: hasKey,
    },
    {
      id: 'call',
      title: '发起首次对话或 API 调用',
      description: '在 PlayGround 试跑对话，或通过 API Key 发起首次模型调用。',
      actionLabel: '查看接入代码',
      actionType: 'quickstart',
      done: hasCalls,
    },
  )
  if (input.canManageLlm) {
    steps.push({
      id: 'budget',
      title: '配置预算与费用预警',
      description: '设置租户费用上限与通知阈值，防止意外超支。',
      actionLabel: input.budgetConfigured ? '查看预算' : '去配置',
      route: '/tenants',
      done: input.budgetConfigured,
    })
  }
  return steps
}

const PERIOD_LABELS: Record<BudgetPeriod, string> = {
  DAY: '日限额',
  WEEK: '周限额',
  MONTH: '月限额',
}

function calcUsagePercent(period: CostBudgetPeriodStatus): number {
  if (!period.limitFen || !period.usedCostFen) return 0
  try {
    const limit = new Decimal(period.limitFen)
    if (limit.lte(0)) return 0
    const used = new Decimal(period.usedCostFen)
    return Math.min(100, Math.max(0, used.div(limit).mul(100).toDecimalPlaces(1).toNumber()))
  } catch {
    return 0
  }
}

export function deriveBudgetCardView(costStatus: TenantCostStatus | null): BudgetCardViewModel {
  if (!costStatus) {
    return {
      status: 'unknown',
      statusLabel: '未获取',
      statusColor: 'default',
      periodLabel: '租户预算',
      usedText: '--',
      limitText: '--',
      percent: 0,
      thresholdPercent: null,
      message: '暂未获取到租户预算状态，可稍后刷新或进入租户设置查看。',
    }
  }

  if (costStatus.visibility === 'SUMMARY') {
    const limited = costStatus.budgetState === 'LIMITED'
    const disabled = costStatus.budgetState === 'DISABLED'
    return {
      status: limited ? 'limited' : disabled ? 'unconfigured' : 'summary',
      statusLabel: limited ? '已触发限额' : disabled ? '未开启' : '正常',
      statusColor: limited ? 'error' : disabled ? 'default' : 'success',
      periodLabel: '租户预算状态',
      usedText: limited ? '已达限额' : '可用',
      limitText: '仅管理员可见具体额度',
      percent: limited ? 100 : 0,
      thresholdPercent: null,
      message: costStatus.message || (limited ? '当前租户已触发调用成本限额，请联系管理员调整。' : '当前租户调用额度正常。'),
    }
  }

  if (!costStatus.costLimit.enabled || costStatus.budgetState === 'DISABLED') {
    return {
      status: 'unconfigured',
      statusLabel: '未开启',
      statusColor: 'default',
      periodLabel: '租户预算保护',
      usedText: '¥0.00',
      limitText: '未设置上限',
      percent: 0,
      thresholdPercent: null,
      message: '尚未开启租户级预算上限，建议配置日/周/月限额与预警阈值以控制成本风险。',
    }
  }

  // 优先展示已配置限额且使用占比最高的周期（默认偏好 MONTH > WEEK > DAY）
  const configuredPeriods = costStatus.periods.filter((p) => p.limitFen != null)
  const sorted = [...configuredPeriods].sort((a, b) => {
    const diff = calcUsagePercent(b) - calcUsagePercent(a)
    if (diff !== 0) return diff
    const order: Record<BudgetPeriod, number> = { MONTH: 3, WEEK: 2, DAY: 1 }
    return order[b.period] - order[a.period]
  })
  const primary = sorted[0] ?? costStatus.periods[0]
  const percent = primary ? calcUsagePercent(primary) : 0
  const threshold = costStatus.costWarning.enabled ? costStatus.costWarning.thresholdPercent : null

  if (costStatus.budgetState === 'LIMITED' || primary?.exceeded) {
    return {
      status: 'limited',
      statusLabel: '已达限额',
      statusColor: 'error',
      periodLabel: primary ? PERIOD_LABELS[primary.period] : '租户限额',
      usedText: formatWorkbenchYuan(primary?.usedCostFen, '--'),
      limitText: formatWorkbenchYuan(primary?.limitFen, '--'),
      percent: Math.max(percent, 100),
      thresholdPercent: threshold,
      message: '当前周期费用已触达上限，新的模型调用可能会被限制，请及时调整预算。',
    }
  }

  const isWarning = threshold != null && percent >= threshold
  return {
    status: isWarning ? 'warning' : 'normal',
    statusLabel: isWarning ? `预警 · ${percent}%` : `正常 · ${percent}%`,
    statusColor: isWarning ? 'warning' : 'success',
    periodLabel: primary ? PERIOD_LABELS[primary.period] : '租户限额',
    usedText: formatWorkbenchYuan(primary?.usedCostFen, '--'),
    limitText: primary?.limitFen ? formatWorkbenchYuan(primary.limitFen, '--') : '未设置上限',
    percent,
    thresholdPercent: threshold,
    message: isWarning
      ? `已达到 ${threshold}% 预警阈值，请注意近期调用费用变化。`
      : threshold != null
        ? `预警阈值 ${threshold}% · 当前额度健康`
        : '预算限制已开启 · 建议同步配置费用预警通知',
  }
}

export function buildQuickstartSnippet(lang: QuickstartLang, model: string, baseUrl: string): string {
  const safeModel = model.trim() || 'your-model-alias'
  const normalizedBase = baseUrl.replace(/\/+$/, '')

  if (lang === 'python') {
    return `from openai import OpenAI

client = OpenAI(
    base_url="${normalizedBase}",
    api_key="YOUR_VERSE_API_KEY",
)

response = client.chat.completions.create(
    model="${safeModel}",
    messages=[{"role": "user", "content": "Hello Verse Gateway!"}],
)
print(response.choices[0].message.content)`
  }

  if (lang === 'node') {
    return `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${normalizedBase}",
  apiKey: process.env.VERSE_API_KEY,
});

const response = await client.chat.completions.create({
  model: "${safeModel}",
  messages: [{ role: "user", content: "Hello Verse Gateway!" }],
});
console.log(response.choices[0].message.content);`
  }

  return `curl ${normalizedBase}/chat/completions \\
  -H "Authorization: Bearer $VERSE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${safeModel}",
    "messages": [
      { "role": "user", "content": "Hello Verse Gateway!" }
    ]
  }'`
}

export function getOnboardingDismissKey(tenantId: string): string {
  return `verse_workbench_onboarding_dismissed_${tenantId}`
}

export function isOnboardingDismissed(tenantId: string): boolean {
  try {
    return window.localStorage.getItem(getOnboardingDismissKey(tenantId)) === '1'
  } catch {
    return false
  }
}

export function dismissOnboardingStorage(tenantId: string): void {
  try {
    window.localStorage.setItem(getOnboardingDismissKey(tenantId), '1')
  } catch {
    // 忽略受限环境存储异常
  }
}

export function buildDateRangeIso(days: number): { from: string; to: string } {
  const now = new Date()
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T00:00:00`
  return { from: fmt(from), to: fmt(to) }
}
