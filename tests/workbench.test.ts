import { describe, expect, it } from 'vitest'
import {
  buildOnboardingSteps,
  buildQuickstartSnippet,
  deriveBudgetCardView,
  formatBigIntCount,
  formatCompactTokens,
  formatLatency,
  formatRoleLabel,
  formatTenantTypeLabel,
  formatWorkbenchYuan,
  getTimeGreeting,
} from '@/utils/workbench'
import type { TenantCostFull, TenantCostSummary } from '@/types/tenantCostBudget'

describe('workbench helpers', () => {
  it('formats greeting, role, tenant type, tokens and latency', () => {
    expect(getTimeGreeting(new Date('2026-12-12T09:00:00'))).toBe('上午好')
    expect(getTimeGreeting(new Date('2026-12-12T20:00:00'))).toBe('晚上好')
    expect(formatRoleLabel('SUPER_ADMIN')).toBe('超级管理员')
    expect(formatRoleLabel('MEMBER')).toBe('普通成员')
    expect(formatTenantTypeLabel('TEAM')).toBe('团队租户')
    expect(formatTenantTypeLabel('PERSONAL')).toBe('个人租户')
    expect(formatBigIntCount('1234567')).toBe('1,234,567')
    expect(formatBigIntCount(null)).toBe('--')
    expect(formatCompactTokens('1500000')).toBe('1.50M')
    expect(formatCompactTokens('2450')).toBe('2.5K')
    expect(formatLatency(1420)).toBe('1.42s')
    expect(formatLatency(320)).toBe('320ms')
    expect(formatWorkbenchYuan('0')).toBe('¥0.00')
    expect(formatWorkbenchYuan('1234.5')).toBe('¥12.35')
    expect(formatWorkbenchYuan('1234.4')).toBe('¥12.34')
    expect(formatWorkbenchYuan(null)).toBe('--')
  })

  it('derives onboarding steps according to role and completion state', () => {
    const adminSteps = buildOnboardingSteps({
      llmCount: 0,
      apiKeyCount: 1,
      recent7dRequestCount: '0',
      budgetConfigured: false,
      canManageLlm: true,
    })
    expect(adminSteps).toHaveLength(4)
    expect(adminSteps.find((s) => s.id === 'llm')?.done).toBe(false)
    expect(adminSteps.find((s) => s.id === 'key')?.done).toBe(true)
    expect(adminSteps.find((s) => s.id === 'call')?.done).toBe(false)
    expect(adminSteps.find((s) => s.id === 'budget')?.done).toBe(false)

    const memberSteps = buildOnboardingSteps({
      llmCount: 3,
      apiKeyCount: 1,
      recent7dRequestCount: '12',
      budgetConfigured: false,
      canManageLlm: false,
    })
    expect(memberSteps).toHaveLength(2)
    expect(memberSteps.every((s) => s.done)).toBe(true)

    const historicalAuditSteps = buildOnboardingSteps({
      llmCount: 1,
      apiKeyCount: 1,
      recent7dRequestCount: '0',
      auditLogTotal: 3,
      budgetConfigured: true,
      canManageLlm: true,
    })
    expect(historicalAuditSteps.find((s) => s.id === 'call')?.done).toBe(true)

    const playgroundSteps = buildOnboardingSteps({
      llmCount: 1,
      apiKeyCount: 1,
      recent7dRequestCount: '0',
      auditLogTotal: 0,
      hasPlaygroundHistory: true,
      budgetConfigured: true,
      canManageLlm: true,
    })
    expect(playgroundSteps.find((s) => s.id === 'call')?.done).toBe(true)
  })

  it('derives budget card view for SUMMARY, warning, and limited states', () => {
    expect(deriveBudgetCardView(null).status).toBe('unknown')

    const summary: TenantCostSummary = {
      tenantId: 't1',
      visibility: 'SUMMARY',
      budgetState: 'AVAILABLE',
      retryAt: null,
      timezone: 'Asia/Shanghai',
      asOf: '2026-12-12T10:00:00Z',
      limits: [],
      message: null,
    }
    expect(deriveBudgetCardView(summary).status).toBe('summary')

    const fullWarning: TenantCostFull = {
      tenantId: 't1',
      visibility: 'FULL',
      observedSettingsVersion: '1',
      budgetState: 'AVAILABLE',
      retryAt: null,
      timezone: 'Asia/Shanghai',
      asOf: '2026-12-12T10:00:00Z',
      limits: [],
      currency: 'CNY',
      consumptionSources: [],
      availability: 'READY',
      costLimit: { enabled: true, dailyLimitFen: null, weeklyLimitFen: null, monthlyLimitFen: '50000', version: '1' },
      costWarning: { enabled: true, effective: true, thresholdPercent: 80, channels: ['IN_APP'] },
      periods: [
        {
          period: 'MONTH',
          periodStart: '2026-12-01T00:00:00+08:00',
          periodEnd: '2027-01-01T00:00:00+08:00',
          limitFen: '50000',
          usedCostFen: '41000',
          remainingCostFen: '9000',
          exceeded: false,
          effective: true,
          calculatedCount: '10',
          unpricedCount: '0',
          uncalculableCount: '0',
          notChargeableCount: '0',
        },
      ],
    }
    const warningView = deriveBudgetCardView(fullWarning)
    expect(warningView.status).toBe('warning')
    expect(warningView.percent).toBe(82)
    expect(warningView.periodLabel).toBe('月限额')

    const limitedView = deriveBudgetCardView({ ...fullWarning, budgetState: 'LIMITED' })
    expect(limitedView.status).toBe('limited')
    expect(limitedView.percent).toBe(100)
  })

  it('builds quickstart snippets cleanly for curl, python, and node', () => {
    const curl = buildQuickstartSnippet('curl', 'deepseek-v3.2', 'https://verse.example.com/v1/')
    expect(curl).toContain('https://verse.example.com/v1/chat/completions')
    expect(curl).toContain('"model": "deepseek-v3.2"')

    const py = buildQuickstartSnippet('python', '', 'https://verse.example.com/v1')
    expect(py).toContain('base_url="https://verse.example.com/v1"')
    expect(py).toContain('model="your-model-alias"')

    const node = buildQuickstartSnippet('node', 'gpt-4.1', 'https://verse.example.com/v1')
    expect(node).toContain('baseURL: "https://verse.example.com/v1"')
    expect(node).toContain('model: "gpt-4.1"')
  })
})
