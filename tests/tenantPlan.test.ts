import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantPlanStore } from '../src/stores/tenantPlan'
import { useTenantStore } from '../src/stores/tenant'
import {
  PLAN_VERSION_CONFLICT_CODE,
  isPlanLimitOrFeatureError,
  normalizePlanTier,
} from '../src/types/tenantPlan'
import type { TenantPlanEntitlement, TenantPlanRespDTO } from '../src/types/tenantPlan'

const getTenantPlanMock = vi.fn()
const upgradeTenantPlanMock = vi.fn()
const listTenantsMock = vi.fn()
const switchTenantMock = vi.fn()

vi.mock('../src/api/tenantPlan', () => ({
  getTenantPlan: (...args: unknown[]) => getTenantPlanMock(...args),
  upgradeTenantPlan: (...args: unknown[]) => upgradeTenantPlanMock(...args),
}))

vi.mock('../src/api/tenant', () => ({
  listTenants: (...args: unknown[]) => listTenantsMock(...args),
  getTenantInfo: vi.fn(),
  switchTenant: (...args: unknown[]) => switchTenantMock(...args),
  getTenantMembers: vi.fn(),
  saveTenantPreference: vi.fn(),
}))

function buildEntitlement(overrides: Partial<TenantPlanEntitlement> = {}): TenantPlanEntitlement {
  return {
    maxMembers: 5,
    maxAdmins: 0,
    joinApprovalEnabled: false,
    maxInviteCodesPerDay: 5,
    maxNotificationsPerDay: 3,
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
    maxApiKeys: 10,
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
    playgroundRpm: 6,
    playgroundRph: 120,
    ...overrides,
  }
}

function buildPlanResp(overrides: Partial<TenantPlanRespDTO> = {}): TenantPlanRespDTO {
  return {
    tenantId: '100',
    tenantName: 'Alpha 团队',
    tenantType: 'TEAM',
    role: 'SUPER_ADMIN',
    planTier: 'FREE',
    planDisplayName: '免费版',
    planVersion: '0',
    planUpdatedAt: null,
    canUpgrade: true,
    upgradeDisabledReason: null,
    entitlement: buildEntitlement(),
    usage: {
      memberCount: 3,
      adminCount: 0,
      llmServiceCount: 2,
      activeApiKeyCount: 4,
      playgroundPresetCount: 1,
    },
    softLockedItems: [],
    catalog: [],
    ...overrides,
  }
}

describe('租户等级能力类型与 Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    getTenantPlanMock.mockReset()
    upgradeTenantPlanMock.mockReset()
    listTenantsMock.mockReset()
    switchTenantMock.mockReset()
    listTenantsMock.mockResolvedValue([])
  })

  it('正确归一化套餐等级并识别 A0018xx 套餐错误码', () => {
    expect(normalizePlanTier('STANDARD')).toBe('STANDARD')
    expect(normalizePlanTier('PREMIUM')).toBe('PREMIUM')
    expect(normalizePlanTier('FREE')).toBe('FREE')
    expect(normalizePlanTier(null)).toBe('FREE')
    expect(normalizePlanTier('UNKNOWN')).toBe('FREE')

    expect(isPlanLimitOrFeatureError('A001800')).toBe(true)
    expect(isPlanLimitOrFeatureError('A001809')).toBe(true)
    expect(isPlanLimitOrFeatureError('B000338')).toBe(false)
    expect(isPlanLimitOrFeatureError(null)).toBe(false)
  })

  it('直接升级成功后更新当前方案、递增版本并触发租户列表刷新', async () => {
    const tenantStore = useTenantStore()
    tenantStore.setCurrentTenant({
      tenantId: '100',
      name: 'Alpha 团队',
      type: 'TEAM',
      role: 'SUPER_ADMIN',
      planTier: 'FREE',
    })

    const planStore = useTenantPlanStore()
    getTenantPlanMock.mockResolvedValueOnce(buildPlanResp())
    await planStore.fetchPlan('100')

    expect(planStore.currentTier).toBe('FREE')
    expect(planStore.showUpgradeEntry).toBe(true)
    expect(planStore.canUpgrade).toBe(true)

    const upgraded = buildPlanResp({
      planTier: 'STANDARD',
      planDisplayName: '标准版',
      planVersion: '1',
      entitlement: buildEntitlement({
        maxMembers: 25,
        auditEnabled: true,
        activityRecordingEnabled: true,
        multimodalEnabled: true,
        playgroundMaxLanes: 2,
      }),
    })
    upgradeTenantPlanMock.mockResolvedValueOnce(upgraded)

    const result = await planStore.upgradePlan('STANDARD', 'YEARLY')
    expect(result.planTier).toBe('STANDARD')
    expect(upgradeTenantPlanMock).toHaveBeenCalledWith('100', {
      targetPlan: 'STANDARD',
      billingCycle: 'YEARLY',
      expectedPlanVersion: '0',
    })
    expect(planStore.currentTier).toBe('STANDARD')
    expect(planStore.planRevision).toBe(1)
    expect(planStore.entitlement?.auditEnabled).toBe(true)
    expect(listTenantsMock).toHaveBeenCalledTimes(1)
  })

  it('尊享版隐藏升级入口，降级软超限正确暴露告警状态', async () => {
    const planStore = useTenantPlanStore()
    getTenantPlanMock.mockResolvedValueOnce(buildPlanResp({
      planTier: 'PREMIUM',
      planDisplayName: '尊享版',
      canUpgrade: false,
      upgradeDisabledReason: 'ALREADY_HIGHEST',
    }))
    await planStore.fetchPlan('100')

    expect(planStore.isHighestTier).toBe(true)
    expect(planStore.showUpgradeEntry).toBe(false)
    expect(planStore.hasSoftLocks).toBe(false)

    getTenantPlanMock.mockResolvedValueOnce(buildPlanResp({
      planTier: 'FREE',
      planDisplayName: '免费版',
      softLockedItems: [
        { resource: 'MEMBERS', label: '活跃成员数', used: 12, limit: 5 },
      ],
    }))
    await planStore.fetchPlan('100')
    expect(planStore.hasSoftLocks).toBe(true)
    expect(planStore.softLockedItems[0].used).toBe(12)
  })

  it('遇到方案并发版本冲突 A001802 时自动重新拉取最新方案快照，其他错误码不误刷', async () => {
    const planStore = useTenantPlanStore()
    getTenantPlanMock.mockResolvedValueOnce(buildPlanResp({ planVersion: '0' }))
    await planStore.fetchPlan('100')

    // A001805 是管理员人数超限，不应触发方案版本刷新
    const adminLimitErr = Object.assign(new Error('管理员人数超限'), { code: 'A001805' })
    upgradeTenantPlanMock.mockRejectedValueOnce(adminLimitErr)
    await expect(planStore.upgradePlan('STANDARD', 'MONTHLY')).rejects.toThrow('管理员人数超限')
    expect(getTenantPlanMock).toHaveBeenCalledTimes(1)

    const conflict = Object.assign(new Error('方案版本冲突'), { code: PLAN_VERSION_CONFLICT_CODE })
    upgradeTenantPlanMock.mockRejectedValueOnce(conflict)
    getTenantPlanMock.mockResolvedValueOnce(buildPlanResp({ planVersion: '2', planTier: 'STANDARD', planDisplayName: '标准版' }))

    await expect(planStore.upgradePlan('STANDARD', 'MONTHLY')).rejects.toThrow('方案版本冲突')
    await vi.waitFor(() => {
      expect(getTenantPlanMock).toHaveBeenCalledTimes(2)
    })
    expect(planStore.plan?.planVersion).toBe('2')
  })

  it('switchToTenant 在列表对账完成前立即保留目标租户 planTier（优先服务端响应，兜底本地列表）', async () => {
    const tenantStore = useTenantStore()
    tenantStore.tenants = [
      {
        tenantId: '100',
        name: 'Free 团队',
        type: 'TEAM',
        role: 'SUPER_ADMIN',
        current: true,
        joinedAt: '2026-01-01T00:00:00',
        lastAccessedAt: '2026-01-01T00:00:00',
        favorite: false,
        pinned: false,
        planTier: 'FREE',
      },
      {
        tenantId: '200',
        name: 'Standard 团队',
        type: 'TEAM',
        role: 'ADMIN',
        current: false,
        joinedAt: '2026-01-01T00:00:00',
        lastAccessedAt: '2026-01-01T00:00:00',
        favorite: false,
        pinned: false,
        planTier: 'STANDARD',
      },
      {
        tenantId: '300',
        name: 'Premium 团队',
        type: 'TEAM',
        role: 'SUPER_ADMIN',
        current: false,
        joinedAt: '2026-01-01T00:00:00',
        lastAccessedAt: '2026-01-01T00:00:00',
        favorite: false,
        pinned: false,
        planTier: 'PREMIUM',
      },
    ]
    tenantStore.setCurrentTenant({
      tenantId: '100',
      name: 'Free 团队',
      type: 'TEAM',
      role: 'SUPER_ADMIN',
      planTier: 'FREE',
    })

    // 场景 1：switchTenant 响应返回 planTier，在 fetchTenants 尚未返回前 currentTenant 即带有正确等级
    let resolveList!: (value: unknown) => void
    listTenantsMock.mockImplementationOnce(() => new Promise((resolve) => { resolveList = resolve }))
    switchTenantMock.mockResolvedValueOnce({
      tenantId: '200',
      name: 'Standard 团队',
      type: 'TEAM',
      role: 'ADMIN',
      planTier: 'STANDARD',
    })

    const switchPromise = tenantStore.switchToTenant('200')
    await vi.waitFor(() => {
      expect(tenantStore.currentTenant?.tenantId).toBe('200')
    })
    expect(tenantStore.currentTenant?.planTier).toBe('STANDARD')
    resolveList(tenantStore.tenants.map((t) => ({ ...t, current: t.tenantId === '200' })))
    await switchPromise

    // 场景 2：switchTenant 响应未携带 planTier（兼容旧后端），兜底复用本地列表中的 planTier
    listTenantsMock.mockResolvedValueOnce(tenantStore.tenants.map((t) => ({ ...t, current: t.tenantId === '300' })))
    switchTenantMock.mockResolvedValueOnce({
      tenantId: '300',
      name: 'Premium 团队',
      type: 'TEAM',
      role: 'SUPER_ADMIN',
    })
    await tenantStore.switchToTenant('300')
    expect(tenantStore.currentTenant?.planTier).toBe('PREMIUM')
  })
})
