export type OpenApiKeyExpiryPolicy =
  | 'ONE_MONTH'
  | 'THREE_MONTHS'
  | 'SIX_MONTHS'
  | 'ONE_YEAR'
  | 'NEVER'

export type OpenApiKeyStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'

export type OpenApiKeyStatusFilter = 'ALL' | OpenApiKeyStatus

export interface OpenApiScopeItemDTO {
  code: string
  group: string
  label: string
  description: string
  write: boolean
}

export interface OpenApiScopePresetDTO {
  code: string
  label: string
  description: string
  scopes: string[]
}

export interface OpenApiScopeCatalogRespDTO {
  scopes: OpenApiScopeItemDTO[]
  presets: OpenApiScopePresetDTO[]
  maxAllowedTenants: number
}

export interface OpenApiKeyCreateReqDTO {
  name: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  scopes?: string[]
  allowedTenantIds?: string[]
}

export interface OpenApiKeyCreateRespDTO {
  openApiKeyId: string
  name: string
  secretKey: string
  maskedKey: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  status: OpenApiKeyStatus
  expiresAt: string | null
  createdAt: string
  scopes?: string[] | null
  allowedTenantIds?: string[] | null
  legacyFullAccess?: boolean
  securityNotice: string
}

export interface OpenApiKeyRenameReqDTO {
  name: string
}

export interface OpenApiKeyRenameRespDTO {
  openApiKeyId: string
  name: string
  maskedKey: string
  status: OpenApiKeyStatus
  updatedAt: string
}

export interface OpenApiKeyItemRespDTO {
  openApiKeyId: string
  name: string
  maskedKey: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  status: OpenApiKeyStatus
  expiresAt: string | null
  lastUsedAt: string | null
  lastUsedIp: string | null
  revokedAt: string | null
  createdAt: string
  scopes?: string[] | null
  allowedTenantIds?: string[] | null
  legacyFullAccess?: boolean
}

export interface OpenApiKeyPageRespDTO {
  items: OpenApiKeyItemRespDTO[]
  total: number
  totalPages: number
  page: number
  pageSize: number
  activeCount: number
  maxActiveLimit: number
}

export const OPENAPI_KEY_EXPIRY_OPTIONS: ReadonlyArray<{
  value: OpenApiKeyExpiryPolicy
  label: string
  hint?: string
}> = [
  { value: 'ONE_MONTH', label: '1 个月' },
  { value: 'THREE_MONTHS', label: '3 个月', hint: '推荐' },
  { value: 'SIX_MONTHS', label: '6 个月' },
  { value: 'ONE_YEAR', label: '1 年' },
  { value: 'NEVER', label: '长期有效' },
]

export const OPENAPI_KEY_EXPIRY_LABELS: Record<OpenApiKeyExpiryPolicy, string> = {
  ONE_MONTH: '1 个月',
  THREE_MONTHS: '3 个月',
  SIX_MONTHS: '6 个月',
  ONE_YEAR: '1 年',
  NEVER: '长期有效',
}

/** 目录接口短时不可达时的降级 Scope 定义（服务端仍为唯一权威校验源） */
export const FALLBACK_OPENAPI_SCOPE_CATALOG: OpenApiScopeCatalogRespDTO = {
  maxAllowedTenants: 20,
  scopes: [
    { code: 'identity:read', group: 'identity', label: '身份与密钥自检', description: '读取当前账号脱敏基础资料与本密钥权限元数据', write: false },
    { code: 'tenant:read', group: 'tenant', label: '租户与成员只读', description: '查询租户列表、详情、概览、成员、邀请码、加入申请、设置、套餐与动态', write: false },
    { code: 'tenant:write', group: 'tenant', label: '租户与成员管理', description: '创建租户、更新资料与设置、管理成员角色、邀请码及审批加入申请', write: true },
    { code: 'apikey:read', group: 'apikey', label: 'LLM API Key 只读', description: '查询本人名下推理 API Key 列表与单 Key 成本水位', write: false },
    { code: 'apikey:write', group: 'apikey', label: 'LLM API Key 管理', description: '创建、更新与吊销本人名下推理 API Key', write: true },
    { code: 'usage:read', group: 'usage', label: '用量与活动统计只读', description: '查询租户用量报表、排行与筛选项及本人模型调用活动日历', write: false },
    { code: 'llm:read', group: 'llm', label: '模型服务只读', description: '查询全局模型标签、租户模型服务列表与脱敏详情', write: false },
    { code: 'llm:write', group: 'llm', label: '模型服务管理', description: '注册、更新、启用与停用租户模型服务', write: true },
    { code: 'audit:read', group: 'audit', label: '调用审计只读（高敏）', description: '查询模型调用审计列表与详情（含完整 Prompt 与 Response）', write: false },
    { code: 'budget:read', group: 'budget', label: '成本预算与预警只读', description: '查询租户/模型成本水位、告警渠道就绪度与个人费用预警配置', write: false },
    { code: 'budget:write', group: 'budget', label: '成本预算与预警配置', description: '配置租户/模型成本限额与预警策略及个人费用预警', write: true },
    { code: 'notification:read', group: 'notification', label: '站内通知只读', description: '查询本人通知收件箱、未读数、通知详情与租户近期公告', write: false },
    { code: 'notification:write', group: 'notification', label: '通知发送与已读', description: '发送租户公告及标记本人通知为已读', write: true },
    { code: 'billing:read', group: 'billing', label: '账单与订阅只读', description: '查询支付定价目录、团队历史支付订单与当前自动续费订阅状态', write: false },
  ],
  presets: [
    {
      code: 'READ_ONLY_MONITOR',
      label: '只读观测（不含 Prompt 审计）',
      description: '适用于监控看板与巡检脚本，不含写权限与敏感 Prompt 内容',
      scopes: [
        'identity:read',
        'tenant:read',
        'apikey:read',
        'usage:read',
        'llm:read',
        'budget:read',
        'notification:read',
        'billing:read',
      ],
    },
    {
      code: 'FINOPS_BUDGET',
      label: 'FinOps 用量与预算治理',
      description: '适用于成本核算、限额自动化调整与财务对账脚本',
      scopes: [
        'identity:read',
        'tenant:read',
        'usage:read',
        'budget:read',
        'budget:write',
        'notification:read',
        'billing:read',
      ],
    },
    {
      code: 'GATEWAY_AUTOMATION',
      label: '网关密钥与模型运维',
      description: '适用于 CI/CD 自动轮换推理 API Key 与维护租户模型服务配置',
      scopes: [
        'identity:read',
        'tenant:read',
        'apikey:read',
        'apikey:write',
        'llm:read',
        'llm:write',
        'usage:read',
        'budget:read',
      ],
    },
    {
      code: 'TENANT_ADMIN',
      label: '租户、成员与公告治理',
      description: '适用于企业 OA/HR 入离职同步、审批流集成及租户公告机器人（发送公告需 notification:write）',
      scopes: [
        'identity:read',
        'tenant:read',
        'tenant:write',
        'notification:read',
        'notification:write',
      ],
    },
  ],
}
