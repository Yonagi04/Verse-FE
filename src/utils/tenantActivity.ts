import { formatBudgetDateTime } from './date'
import type { TenantActivityDetails, TenantActivityItemRespDTO } from '@/types/tenant'

export const TENANT_ACTIVITY_DISABLED_CODE = 'B000339'
export const TENANT_PLAN_FEATURE_LOCKED_CODE = 'A001809'

export type TenantActivityIcon = 'setting' | 'member' | 'invite' | 'service' | 'default'

export interface FormattedTenantActivity {
  action: string
  targetName: string | null
  actorName: string
  detailText: string | null
  icon: TenantActivityIcon
}

const actionByType: Record<string, string> = {
  ACTIVITY_RECORDING_ENABLED: '开启了租户动态记录',
  ACTIVITY_RECORDING_DISABLED: '关闭了租户动态记录',
  TENANT_SETTINGS_UPDATED: '更新了租户设置',
  TENANT_PROFILE_UPDATED: '更新了租户资料',
  TENANT_PLAN_UPGRADED: '升级了租户方案',
  TENANT_PLAN_RENEWED: '续费了租户方案',
  TENANT_PLAN_DOWNGRADED: '到期降级了租户方案',
  TENANT_AUTO_RENEW_ENABLED: '开启了按月自动续费',
  TENANT_AUTO_RENEW_DISABLED: '关闭了按月自动续费',
  TENANT_AUTO_RENEW_PAYMENT_FAILED: '自动续费扣款失败',
  TENANT_DISABLED: '停用了租户',
  MEMBER_JOINED: '加入了租户',
  MEMBER_LEFT: '离开了租户',
  MEMBER_REMOVED: '移除了成员',
  MEMBER_ROLE_CHANGED: '调整了成员角色',
  JOIN_REQUEST_REJECTED: '拒绝了加入申请',
  INVITE_ENABLED: '启用了邀请码',
  INVITE_DISABLED: '停用了邀请码',
  TENANT_COST_LIMIT_REACHED: '租户调用成本已达到限额',
  LLM_COST_LIMIT_REACHED: '模型调用成本已达到限额',
  LLM_SERVICE_CREATED: '创建了模型服务',
  LLM_SERVICE_UPDATED: '更新了模型服务',
  LLM_SERVICE_ENABLED: '启用了模型服务',
  LLM_SERVICE_DISABLED: '停用了模型服务',
  LLM_SERVICE_REMOVED: '移除了模型服务',
  LLM_ROUTING_POLICY_UPDATED: '更新了智能路由策略',
  LLM_ROUTING_GROUP_CREATED: '创建了自定义路由组',
  LLM_ROUTING_GROUP_UPDATED: '更新了自定义路由组',
  LLM_ROUTING_GROUP_DELETED: '删除了自定义路由组',
  LLM_SERVICE_ROUTE_PROFILE_UPDATED: '更新了模型路由画像',
}

const changedFieldLabels: Record<string, string> = {
  costLimit: '租户成本限额',
  costWarning: '租户成本预警',
  name: '名称',
  description: '简介',
  joinApprovalMode: '加入审批',
  auditEnabled: '模型调用审计',
  activityRecordingEnabled: '动态记录',
  rateLimitRpm: 'RPM 上限',
  rateLimitTpm: 'TPM 上限',
  provider: '提供商',
  modelName: '模型名称',
  credential: '访问凭据',
  enabled: '启用状态',
  defaultGroupEnabled: '默认 auto 组开关',
  defaultStrategy: '默认路由策略',
  minQualityTier: '最低能力档位保底',
  displayName: '路由组名称',
  routeAlias: '路由别名',
  models: '候选模型池',
  weights: '四维评分权重',
  sessionStickiness: '会话粘性设置',
  maxFailoverAttempts: '最大故障切换次数',
  unpricedModelPolicy: '未定价模型策略',
  shadowModeEnabled: '影子模式',
  participateInAuto: '参与智能路由',
  capabilityProfile: '能力画像覆写',
  priorityBoost: '优先级偏置',
}

const roleLabels: Record<string, string> = {
  MEMBER: '成员',
  ADMIN: '管理员',
  SUPER_ADMIN: '超级管理员',
}

const joinSourceLabels: Record<string, string> = {
  INVITE: '通过邀请码加入',
  APPROVAL: '通过管理员审批加入',
  CREATE: '创建租户时加入',
  DIRECT: '直接加入',
}

const categoryIcons: Record<string, TenantActivityIcon> = {
  TENANT: 'setting',
  MEMBER: 'member',
  INVITE: 'invite',
  LLM_SERVICE: 'service',
}

export function formatTenantActivity(item: TenantActivityItemRespDTO): FormattedTenantActivity {
  return {
    action: actionByType[item.activityType] ?? '发生了一项租户变更',
    targetName: item.targetName,
    actorName: item.actorType === 'SYSTEM' ? '系统' : item.actorNickname?.trim() || item.actorUsername?.trim() || '系统',
    detailText: formatDetails(item.details),
    icon: categoryIcons[item.category] ?? 'default',
  }
}

export function isTenantActivityDisabledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as {
    code?: string
    response?: { data?: { code?: string } }
  }
  return candidate.code === TENANT_ACTIVITY_DISABLED_CODE
    || candidate.response?.data?.code === TENANT_ACTIVITY_DISABLED_CODE
}

export function isTenantActivityPlanLockedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as {
    code?: string
    response?: { data?: { code?: string } }
  }
  return candidate.code === TENANT_PLAN_FEATURE_LOCKED_CODE
    || candidate.response?.data?.code === TENANT_PLAN_FEATURE_LOCKED_CODE
}

function formatDetails(details: TenantActivityDetails): string | null {
  const parts: string[] = []
  if (typeof details.period === 'string') parts.push(`周期：${({ DAY: '日', WEEK: '周', MONTH: '月' } as Record<string, string>)[details.period] || details.period}`)
  if (typeof details.retryAt === 'string') parts.push(`预计恢复：${formatBudgetDateTime(details.retryAt)}`)
  const routeDisplayName = typeof details.displayName === 'string' ? details.displayName.trim() : ''
  const routeAlias = typeof details.routeAlias === 'string' ? details.routeAlias.trim() : ''
  if (routeDisplayName && routeAlias && routeDisplayName !== routeAlias) {
    parts.push(`路由组：${routeDisplayName}（${routeAlias}）`)
  } else if (routeDisplayName || routeAlias) {
    parts.push(`路由组：${routeDisplayName || routeAlias}`)
  }
  if (typeof details.modelCount === 'number' && Number.isFinite(details.modelCount)) {
    parts.push(`候选模型：${details.modelCount} 个`)
  }
  if (Array.isArray(details.changedFields) && details.changedFields.length > 0) {
    parts.push(`变更：${details.changedFields.map((field) => changedFieldLabels[field] ?? field).join('、')}`)
  }
  if (typeof details.joinSource === 'string') {
    parts.push(joinSourceLabels[details.joinSource] ?? `加入方式：${details.joinSource}`)
  }
  if (typeof details.oldRole === 'string' || typeof details.newRole === 'string') {
    const oldRole = typeof details.oldRole === 'string' ? roleLabels[details.oldRole] ?? details.oldRole : '-'
    const newRole = typeof details.newRole === 'string' ? roleLabels[details.newRole] ?? details.newRole : '-'
    parts.push(`角色：${oldRole} → ${newRole}`)
  }
  if (typeof details.provider === 'string') parts.push(`提供商：${details.provider}`)
  if (typeof details.modelName === 'string') parts.push(`模型：${details.modelName}`)
  if (details.credentialChanged === true) parts.push('已更新访问凭据')
  if (typeof details.oldPlan === 'string' && typeof details.newPlan === 'string') {
    const planLabels: Record<string, string> = { FREE: '免费版', STANDARD: '标准版', PREMIUM: '尊享版' }
    parts.push(`方案：${planLabels[details.oldPlan] ?? details.oldPlan} → ${planLabels[details.newPlan] ?? details.newPlan}`)
  } else if (typeof details.plan === 'string') {
    const planLabels: Record<string, string> = { FREE: '免费版', STANDARD: '标准版', PREMIUM: '尊享版' }
    parts.push(`方案：${planLabels[details.plan] ?? details.plan}`)
  }
  if (typeof details.billingCycle === 'string') {
    parts.push(`计费周期：${details.billingCycle === 'YEARLY' ? '按年' : '按月'}`)
  }
  if (typeof details.orderNo === 'string') parts.push(`订单号：${details.orderNo}`)
  if (typeof details.subscriptionNo === 'string') parts.push(`订阅号：${details.subscriptionNo}`)
  if (typeof details.planName === 'string' && typeof details.oldPlan !== 'string' && typeof details.plan !== 'string') {
    parts.push(`方案：${details.planName}`)
  }
  if (typeof details.planExpireAt === 'string') parts.push(`到期至：${details.planExpireAt.replace('T', ' ').slice(0, 16)}`)
  if (typeof details.reason === 'string') parts.push(`原因：${details.reason}`)
  if (typeof details.status === 'string') parts.push(`状态：${details.status}`)
  if (typeof details.expiresAt === 'string') parts.push(`有效期至：${details.expiresAt}`)
  return parts.length > 0 ? parts.join('；') : null
}
