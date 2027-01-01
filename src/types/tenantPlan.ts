import type { Role, TenantType } from './user'

/** 租户套餐等级编码 */
export type TenantPlanTier = 'FREE' | 'STANDARD' | 'PREMIUM'

/** 方案计费周期 */
export type TenantPlanBillingCycle = 'MONTHLY' | 'YEARLY'

/** 不可升级原因码 */
export type UpgradeDisabledReason =
  | 'PERSONAL_TENANT'
  | 'ROLE_NOT_ADMIN'
  | 'ALREADY_HIGHEST'
  | 'DIRECT_UPGRADE_DISABLED'

/** 租户单档位完整权益配置 */
export interface TenantPlanEntitlement {
  maxMembers: number
  maxAdmins: number | null
  joinApprovalEnabled: boolean
  maxInviteCodesPerDay: number
  maxNotificationsPerDay: number
  activityRecordingEnabled: boolean
  activityRetentionDays: number
  customLogoEnabled: boolean
  customBannerEnabled: boolean
  maxLlmServices: number
  multimodalEnabled: boolean
  maxMediaBytes: number
  maxImageJsonBytes: number
  openRouterRerankEnabled: boolean
  enterpriseCloudProtocolEnabled: boolean
  fallbackEnabled: boolean
  smartRoutingEnabled: boolean
  maxCustomRouteGroups?: number
  peakPricingEnabled: boolean
  maxApiKeys: number
  maxRpm: number
  maxTpm: number
  modelRateLimitEnabled: boolean
  tenantCostLimitEnabled: boolean
  allowedTenantCostPeriods: ('DAY' | 'WEEK' | 'MONTH')[]
  externalAlertEnabled: boolean
  allowedAlertChannels: ('IN_APP' | 'EMAIL' | 'SMS')[]
  reconciliationEnabled: boolean
  reconciliationSmsEnabled: boolean
  reconciliationRetentionDays: number
  usageMaxRangeDays: number
  usageAllGranularitiesEnabled: boolean
  usageSummaryExportEnabled: boolean
  usageRawExportEnabled: boolean
  auditEnabled: boolean
  auditRetentionDays: number
  playgroundMaxLanes: number
  playgroundMaxPresetsPerMember: number
  playgroundVersionRestoreEnabled: boolean
  playgroundRpm: number
  playgroundRph: number
}

/** 当前租户实时资源用量 */
export interface TenantPlanUsage {
  memberCount: number
  adminCount: number
  llmServiceCount: number
  activeApiKeyCount: number
  playgroundPresetCount: number
  customRouteGroupCount?: number
}

/** 降级后超出当前方案配额的软超限项 */
export interface TenantSoftLockedItem {
  resource: 'MEMBERS' | 'ADMINS' | 'LLM_SERVICES' | 'API_KEYS' | 'PLAYGROUND_PRESETS' | 'ROUTE_GROUPS' | string
  label: string
  used: number
  limit: number
}

/** 三档方案静态目录条目 */
export interface TenantPlanCatalogItem {
  tier: TenantPlanTier
  displayName: string
  tagline: string
  monthlyPriceYuan: number
  yearlyMonthlyPriceYuan: number
  yearlyTotalPriceYuan: number
  recommended: boolean
  entitlement: TenantPlanEntitlement
}

/** GET /api/v1/tenants/{tenantId}/plan 响应 DTO */
export interface TenantPlanRespDTO {
  tenantId: string
  tenantName: string
  tenantType: TenantType
  role: Role
  planTier: TenantPlanTier
  planDisplayName: string
  planVersion: string
  planUpdatedAt: string | null
  planExpireAt?: string | null
  planGraceUntil?: string | null
  autoRenewActive?: boolean
  canUpgrade: boolean
  canRenew?: boolean
  paymentCheckoutEnabled?: boolean
  directUpgradeEnabled?: boolean
  upgradeDisabledReason: UpgradeDisabledReason | null
  entitlement: TenantPlanEntitlement
  usage: TenantPlanUsage
  softLockedItems: TenantSoftLockedItem[]
  catalog: TenantPlanCatalogItem[]
}

/** POST /api/v1/tenants/{tenantId}/plan/upgrade 请求 DTO */
export interface TenantPlanUpgradeReqDTO {
  targetPlan: 'STANDARD' | 'PREMIUM'
  billingCycle: TenantPlanBillingCycle
  expectedPlanVersion: string
}

export const PLAN_TIER_LABELS: Record<TenantPlanTier, string> = {
  FREE: '免费版',
  STANDARD: '标准版',
  PREMIUM: '尊享版',
}

export const PLAN_TIER_RANK: Record<TenantPlanTier, number> = {
  FREE: 0,
  STANDARD: 1,
  PREMIUM: 2,
}

export function normalizePlanTier(tier?: string | null): TenantPlanTier {
  if (tier === 'STANDARD' || tier === 'PREMIUM') return tier
  return 'FREE'
}

/** 租户套餐并发版本冲突错误码（与后端 TenantPlanErrorCodeEnum.PLAN_VERSION_CONFLICT 对齐） */
export const PLAN_VERSION_CONFLICT_CODE = 'A001802'

export function isPlanLimitOrFeatureError(code?: string | null): boolean {
  return typeof code === 'string' && /^A0018\d\d$/.test(code)
}
