import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { useTenantStore } from '../src/stores/tenant'
import { useTenantPlanStore } from '../src/stores/tenantPlan'
import { useWorkbenchData } from '../src/views/dashboard/useWorkbenchData'
import type { TenantPlanEntitlement, TenantPlanRespDTO } from '../src/types/tenantPlan'

const mocks = vi.hoisted(() => ({
  getTenantPlan: vi.fn(),
  upgradeTenantPlan: vi.fn(),
  listTenants: vi.fn(),
  listAuditLogs: vi.fn(),
  listTenantActivities: vi.fn(),
  getUsageDashboard: vi.fn(),
  getUsageBreakdown: vi.fn(),
  getUsageTimeseries: vi.fn(),
  getLlmCount: vi.fn(),
  listLlmServices: vi.fn(),
  listApiKeys: vi.fn(),
  getTenantCostStatus: vi.fn(),
  getUnreviewedJoinRequestCount: vi.fn(),
  listRecentTenantAnnouncements: vi.fn(),
  workbenchList: vi.fn(),
  searchSkills: vi.fn(),
}))

vi.mock('@/api/tenantPlan', () => ({
  getTenantPlan: (...args: unknown[]) => mocks.getTenantPlan(...args),
  upgradeTenantPlan: (...args: unknown[]) => mocks.upgradeTenantPlan(...args),
}))
vi.mock('@/api/audit', () => ({
  listAuditLogs: (...args: unknown[]) => mocks.listAuditLogs(...args),
}))
vi.mock('@/api/tenant', () => ({
  listTenants: (...args: unknown[]) => mocks.listTenants(...args),
  getTenantInfo: vi.fn(),
  switchTenant: vi.fn(),
  getTenantMembers: vi.fn(),
  saveTenantPreference: vi.fn(),
  getTenantCostStatus: (...args: unknown[]) => mocks.getTenantCostStatus(...args),
  getUnreviewedJoinRequestCount: (...args: unknown[]) => mocks.getUnreviewedJoinRequestCount(...args),
  listRecentTenantAnnouncements: (...args: unknown[]) => mocks.listRecentTenantAnnouncements(...args),
  listTenantActivities: (...args: unknown[]) => mocks.listTenantActivities(...args),
}))
vi.mock('@/api/usage', () => ({
  getUsageDashboard: (...args: unknown[]) => mocks.getUsageDashboard(...args),
  getUsageBreakdown: (...args: unknown[]) => mocks.getUsageBreakdown(...args),
  getUsageTimeseries: (...args: unknown[]) => mocks.getUsageTimeseries(...args),
}))
vi.mock('@/api/llmService', () => ({
  getLlmCount: (...args: unknown[]) => mocks.getLlmCount(...args),
  listLlmServices: (...args: unknown[]) => mocks.listLlmServices(...args),
}))
vi.mock('@/api/apikey', () => ({
  listApiKeys: (...args: unknown[]) => mocks.listApiKeys(...args),
}))
vi.mock('@/api/playgroundWorkbench', () => ({
  workbenchList: (...args: unknown[]) => mocks.workbenchList(...args),
}))
vi.mock('@/api/skill', () => ({
  searchSkills: (...args: unknown[]) => mocks.searchSkills(...args),
}))

function buildEntitlement(overrides: Partial<TenantPlanEntitlement> = {}): TenantPlanEntitlement {
  return {
    maxMembers: 3,
    maxAdmins: 0,
    joinApprovalEnabled: false,
    maxInviteCodesPerDay: 3,
    maxNotificationsPerDay: 0,
    activityRecordingEnabled: false,
    activityRetentionDays: 0,
    customLogoEnabled: false,
    customBannerEnabled: false,
    maxLlmServices: 5,
    multimodalEnabled: false,
    maxMediaBytes: 0,
    maxImageJsonBytes: 0,
    openRouterRerankEnabled: false,
    enterpriseCloudProtocolEnabled: false,
    fallbackEnabled: false,
    smartRoutingEnabled: false,
    peakPricingEnabled: false,
    maxApiKeys: 5,
    maxRpm: 60,
    maxTpm: 100000,
    modelRateLimitEnabled: false,
    tenantCostLimitEnabled: false,
    allowedTenantCostPeriods: [],
    externalAlertEnabled: false,
    allowedAlertChannels: ['IN_APP'],
    reconciliationEnabled: false,
    reconciliationSmsEnabled: false,
    reconciliationRetentionDays: 0,
    usageMaxRangeDays: 7,
    usageAllGranularitiesEnabled: false,
    usageSummaryExportEnabled: false,
    usageRawExportEnabled: false,
    auditEnabled: false,
    auditRetentionDays: 0,
    playgroundMaxLanes: 1,
    playgroundMaxPresetsPerMember: 3,
    playgroundVersionRestoreEnabled: false,
    playgroundRpm: 3,
    playgroundRph: 60,
    ...overrides,
  }
}

function buildPlanResp(tenantId: string, tier: 'FREE' | 'STANDARD'): TenantPlanRespDTO {
  const isStd = tier === 'STANDARD'
  return {
    tenantId,
    tenantName: isStd ? 'Standard 团队' : 'Free 团队',
    tenantType: 'TEAM',
    role: 'SUPER_ADMIN',
    planTier: tier,
    planDisplayName: isStd ? '标准版' : '免费版',
    planVersion: isStd ? '1' : '0',
    planUpdatedAt: null,
    canUpgrade: true,
    upgradeDisabledReason: null,
    entitlement: buildEntitlement(isStd
      ? {
          auditEnabled: true,
          auditRetentionDays: 30,
          activityRecordingEnabled: true,
          activityRetentionDays: 30,
          usageMaxRangeDays: 90,
        }
      : {}),
    usage: { memberCount: 2, adminCount: 0, llmServiceCount: 1, activeApiKeyCount: 1, playgroundPresetCount: 0 },
    softLockedItems: [],
    catalog: [],
  }
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve()
    await nextTick()
  }
}

describe('工作台租户切换与套餐快照响应式刷新', () => {
  let scope: EffectScope | null = null

  beforeEach(() => {
    setActivePinia(createPinia())
    Object.values(mocks).forEach((fn) => fn.mockReset())
    mocks.listTenants.mockResolvedValue([])
    mocks.getUsageDashboard.mockResolvedValue({
      today: { requestCount: '0', totalTokens: '0', estimatedCostFen: '0' },
      recent24Hours: { points: [], total: { requestCount: '0', totalTokens: '0', estimatedCostFen: '0' } },
      recent7Days: { points: [], total: { requestCount: '0', totalTokens: '0', estimatedCostFen: '0' } },
      updatedAt: '2026-12-13T10:00:00',
      dataDelayMinutes: 1,
    })
    mocks.getUsageBreakdown.mockResolvedValue({ items: [], total: { totalTokens: '0', estimatedCostFen: '0', requestCount: '0' } })
    mocks.getUsageTimeseries.mockResolvedValue({ points: [] })
    mocks.getLlmCount.mockResolvedValue(1)
    mocks.listLlmServices.mockResolvedValue({ serviceInfoList: [] })
    mocks.listApiKeys.mockResolvedValue({ total: 1 })
    mocks.getTenantCostStatus.mockResolvedValue(null)
    mocks.getUnreviewedJoinRequestCount.mockResolvedValue(0)
    mocks.listRecentTenantAnnouncements.mockResolvedValue({ records: [] })
    mocks.workbenchList.mockResolvedValue([])
    mocks.searchSkills.mockResolvedValue({ items: [] })
    mocks.listAuditLogs.mockResolvedValue({ auditList: [{ id: 1, model: 'gpt-4o' }], total: 1 })
    mocks.listTenantActivities.mockResolvedValue({ items: [{ eventId: 'evt-1', activityType: 'TENANT_SETTINGS_UPDATED' }] })
  })

  afterEach(() => {
    scope?.stop()
    scope = null
  })

  it('租户切换时若 planTier 滞后到达，待 fetchPlan 返回标准版后自动补拉日志与动态且不重复请求', async () => {
    const tenantStore = useTenantStore()
    const planStore = useTenantPlanStore()
    tenantStore.setCurrentTenant({
      tenantId: '200',
      name: 'Standard 团队',
      type: 'TEAM',
      role: 'SUPER_ADMIN',
      // 模拟旧缓存或未携带 planTier 的瞬时态
    })

    scope = effectScope()
    const wb = scope.run(() => useWorkbenchData())!
    await wb.loadAll()
    await flush()

    // 初始视为免费版，不调用审计与动态接口
    expect(mocks.listAuditLogs).not.toHaveBeenCalled()
    expect(mocks.listTenantActivities).not.toHaveBeenCalled()

    // 随后 fetchPlan 返回标准版快照，应自动补拉一次日志和一次动态
    mocks.getTenantPlan.mockResolvedValueOnce(buildPlanResp('200', 'STANDARD'))
    await planStore.fetchPlan('200')
    await flush()

    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)
    expect(mocks.listTenantActivities).toHaveBeenCalledTimes(1)
    expect(wb.recentLogs.value).toHaveLength(1)
    expect(wb.activities.value).toHaveLength(1)
  })

  it('在线升级 FREE -> STANDARD 时仅各拉取一次日志与动态，降级回 FREE 时清空并回退 30d 趋势', async () => {
    const tenantStore = useTenantStore()
    const planStore = useTenantPlanStore()
    tenantStore.setCurrentTenant({
      tenantId: '100',
      name: 'Free 团队',
      type: 'TEAM',
      role: 'SUPER_ADMIN',
      planTier: 'FREE',
    })
    mocks.getTenantPlan.mockResolvedValueOnce(buildPlanResp('100', 'FREE'))
    await planStore.fetchPlan('100')

    scope = effectScope()
    const wb = scope.run(() => useWorkbenchData())!
    await wb.loadAll()
    await flush()
    expect(mocks.listAuditLogs).not.toHaveBeenCalled()
    expect(mocks.listTenantActivities).not.toHaveBeenCalled()

    mocks.listTenants.mockResolvedValueOnce([
      {
        tenantId: '100',
        name: 'Standard 团队',
        type: 'TEAM',
        role: 'SUPER_ADMIN',
        current: true,
        joinedAt: '2026-01-01T00:00:00',
        lastAccessedAt: '2026-01-01T00:00:00',
        favorite: false,
        pinned: false,
        planTier: 'STANDARD',
      },
    ])
    mocks.upgradeTenantPlan.mockResolvedValueOnce(buildPlanResp('100', 'STANDARD'))
    await planStore.upgradePlan('STANDARD', 'YEARLY')
    await flush()

    // planRevision 触发 loadAll 与 isAuditPlanAllowed 变化不产生重复请求
    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)
    expect(mocks.listTenantActivities).toHaveBeenCalledTimes(1)
    expect(wb.recentLogs.value).toHaveLength(1)
    expect(wb.activities.value).toHaveLength(1)

    // 模拟切换到 30d 后降级回 FREE
    wb.trendRange.value = '30d'
    await flush()
    mocks.getTenantPlan.mockResolvedValueOnce(buildPlanResp('100', 'FREE'))
    await planStore.fetchPlan('100')
    await flush()

    expect(wb.trendRange.value).toBe('7d')
    expect(wb.recentLogs.value).toEqual([])
    expect(wb.activities.value).toEqual([])
  })
})
