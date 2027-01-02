/** 智能路由优化策略 */
export type RouteStrategy = 'BALANCED' | 'COST_FIRST' | 'QUALITY_FIRST' | 'LATENCY_FIRST'

/** 未定价模型成本处理策略 */
export type UnpricedModelPolicy = 'MEDIAN_FALLBACK' | 'PENALIZE'

/** 复杂度档位 */
export type ComplexityTier = 'L1_SIMPLE' | 'L2_MODERATE' | 'L3_COMPLEX' | 'L4_REASONING'

/** 最低能力档位保底（可选，空表示按复杂度自适应） */
export type MinQualityTier = 'L2_MODERATE' | 'L3_COMPLEX'

/** 自定义路由组成员模型实时状态 */
export type RouteGroupMemberStatus = 'ACTIVE' | 'DISABLED' | 'DELETED' | 'UNSUPPORTED'

/** 用量分析中路由别名所属组的当前状态 */
export type RouteAliasGroupStatus = 'DEFAULT' | 'ACTIVE' | 'DISABLED' | 'DELETED'

/** 任务领域 */
export type TaskDomain = 'GENERAL' | 'CODING' | 'REASONING'

/** 复杂度分类器运行模式 */
export type ClassifierMode = 'HEURISTIC' | 'SHADOW_COMPARE' | 'HYBRID'

/** 复杂度分类实际生效来源或降级标识 */
export type ClassificationSource =
  | 'HEURISTIC'
  | 'SEMANTIC_HYBRID'
  | 'HEURISTIC_SEMANTIC_ABSTAIN'
  | 'HEURISTIC_FALLBACK_UNAVAILABLE'
  | 'HEURISTIC_FALLBACK_TIMEOUT'
  | 'HEURISTIC_FALLBACK_OVERLOAD'
  | 'HEURISTIC_FALLBACK_ERROR'

/** 能力画像来源 */
export type ProfileSource = 'TENANT_OVERRIDE' | 'CATALOG' | 'HEURISTIC'

/** Dry-Run 模拟协议 */
export type RouteSimulateOperation = 'CHAT_COMPLETIONS' | 'RESPONSES'

/** 推理强度 */
export type ReasoningEffort = 'low' | 'medium' | 'high'

/** 单个模型服务的路由参与状态与合并能力画像 */
export interface ModelRouteProfileItem {
  serviceId: string
  name: string
  provider: string
  modelName: string
  status: number
  participateInAuto: boolean
  effectiveTier: number
  effectiveGeneralScore: number
  effectiveReasoningScore: number
  effectiveCodingScore: number
  effectiveSpeedScore: number
  profileSource: ProfileSource | string
  overrideTier: number | null
  overrideGeneralScore: number | null
  overrideReasoningScore: number | null
  overrideCodingScore: number | null
  priorityBoost: number
  tagCodes: string[]
}

/** GET /api/v1/llm-routing/policy 响应 DTO */
export interface LlmRoutePolicyRespDTO {
  entitled: boolean
  globalEnabled: boolean
  policyId: string | null
  routeAlias: string
  /** 租户级智能路由功能总开关（关闭后默认 auto 组与所有自定义组均不可用） */
  enabled: boolean
  /** 默认 auto 组独立开关（关闭不影响已启用的自定义命名路由组） */
  defaultGroupEnabled?: boolean
  defaultStrategy: RouteStrategy
  minQualityTier?: MinQualityTier | null
  weightCapability: number | null
  weightCost: number | null
  weightLatency: number | null
  weightAvailability: number | null
  effectiveWeightCapability: number
  effectiveWeightCost: number
  effectiveWeightLatency: number
  effectiveWeightAvailability: number
  sessionStickinessEnabled: boolean
  stickinessTtlSeconds: number
  maxFailoverAttempts: number
  unpricedModelPolicy: UnpricedModelPolicy
  shadowModeEnabled: boolean
  version: number
  updatedAt?: string | null
  models: ModelRouteProfileItem[]
}

/** POST /api/v1/llm-routing/policy/update 请求 DTO */
export interface LlmRoutePolicyUpdateReqDTO {
  enabled: boolean
  defaultGroupEnabled?: boolean
  defaultStrategy: RouteStrategy
  minQualityTier?: MinQualityTier | null
  weightCapability: number | null
  weightCost: number | null
  weightLatency: number | null
  weightAvailability: number | null
  sessionStickinessEnabled: boolean
  stickinessTtlSeconds: number
  maxFailoverAttempts: number
  unpricedModelPolicy: UnpricedModelPolicy
  shadowModeEnabled: boolean
  expectedVersion: number
}

/** 自定义命名路由组成员模型实时视图 */
export interface RouteGroupMemberModelItem {
  serviceId: string
  name: string
  provider: string | null
  modelName: string | null
  memberStatus: RouteGroupMemberStatus | string
  participateInAuto: boolean
  effectiveTier: number | null
  tagCodes: string[]
}

/** 单条自定义命名路由组详情响应 DTO */
export interface LlmRouteGroupItemRespDTO {
  policyId: string
  routeAlias: string
  slug: string
  displayName: string
  description: string | null
  enabled: boolean
  defaultStrategy: RouteStrategy
  minQualityTier: MinQualityTier | null
  weightCapability: number | null
  weightCost: number | null
  weightLatency: number | null
  weightAvailability: number | null
  effectiveWeightCapability: number
  effectiveWeightCost: number
  effectiveWeightLatency: number
  effectiveWeightAvailability: number
  sessionStickinessEnabled: boolean
  stickinessTtlSeconds: number
  maxFailoverAttempts: number
  unpricedModelPolicy: UnpricedModelPolicy
  version: number
  updatedAt?: string | null
  activeModelCount: number
  invalidModelCount: number
  members: RouteGroupMemberModelItem[]
}

/** GET /api/v1/llm-routing/groups 响应 DTO */
export interface LlmRouteGroupListRespDTO {
  entitled: boolean
  globalEnabled: boolean
  routingMasterEnabled: boolean
  usedCount: number
  maxCount: number
  groups: LlmRouteGroupItemRespDTO[]
}

/** POST /api/v1/llm-routing/groups/create 请求 DTO */
export interface LlmRouteGroupCreateReqDTO {
  slug: string
  displayName: string
  description?: string | null
  enabled: boolean
  serviceIds: string[]
  defaultStrategy: RouteStrategy
  minQualityTier?: MinQualityTier | null
  weightCapability: number | null
  weightCost: number | null
  weightLatency: number | null
  weightAvailability: number | null
  sessionStickinessEnabled: boolean
  stickinessTtlSeconds: number
  maxFailoverAttempts: number
  unpricedModelPolicy: UnpricedModelPolicy
}

/** POST /api/v1/llm-routing/groups/{policyId}/update 请求 DTO */
export interface LlmRouteGroupUpdateReqDTO {
  displayName: string
  description?: string | null
  enabled: boolean
  serviceIds: string[]
  defaultStrategy: RouteStrategy
  minQualityTier?: MinQualityTier | null
  weightCapability: number | null
  weightCost: number | null
  weightLatency: number | null
  weightAvailability: number | null
  sessionStickinessEnabled: boolean
  stickinessTtlSeconds: number
  maxFailoverAttempts: number
  unpricedModelPolicy: UnpricedModelPolicy
  expectedVersion: number
}

/** POST /api/v1/llm-routing/models/{serviceId}/profile/update 请求 DTO */
export interface LlmServiceRouteProfileUpdateReqDTO {
  participateInAuto: boolean
  capabilityTier: number | null
  generalScore: number | null
  reasoningScore: number | null
  codingScore: number | null
  priorityBoost: number
}

/** POST /api/v1/llm-routing/simulate 请求 DTO */
export interface LlmRouteSimulateReqDTO {
  operation?: RouteSimulateOperation
  /** 目标路由别名（默认 auto，支持 4 个内置策略别名及自定义 auto:<slug>） */
  routeAlias?: string
  prompt: string
  systemPrompt?: string
  strategy?: RouteStrategy
  stream?: boolean
  hasTools?: boolean
  hasImage?: boolean
  structuredOutput?: boolean
  reasoningEffort?: ReasoningEffort
  maxOutputTokens?: number | null
}

/** Dry-Run 模拟入围候选模型评分条目 */
export interface RankedCandidateItem {
  rank: number
  serviceId: string
  modelAlias: string
  provider: string
  modelName: string
  upstreamProtocol: string | null
  effectiveTier: number
  profileSource: ProfileSource | string
  effectiveCapability: number
  estimatedCostFen: number | null
  unpriced: boolean
  capabilityScore: number
  costScore: number
  latencyScore: number
  availabilityScore: number
  priorityBoost: number
  totalScore: number
  qualityGateRelaxed: boolean
}

/** Dry-Run 模拟被淘汰候选条目 */
export interface RejectedCandidateItem {
  serviceId: string
  modelAlias: string
  reason: string
  runtimeOnly: boolean
}

/** Dry-Run 模拟语义原型诊断洞察条目 */
export interface SemanticInsightItem {
  observedOnly?: boolean | null
  heuristicTier?: ComplexityTier | string | null
  heuristicDomain?: TaskDomain | string | null
  semanticTier?: ComplexityTier | string | null
  semanticDomain?: TaskDomain | string | null
  agreedWithHeuristic?: boolean | null
  topSimilarity?: number | null
  tierProbability?: number | null
  margin?: number | null
  matchedAnchorId?: string | null
  matchedAnchorCategory?: string | null
  abstained?: boolean | null
}

/** POST /api/v1/llm-routing/simulate 响应 DTO */
export interface LlmRouteSimulateRespDTO {
  operation: RouteSimulateOperation | string
  routeAlias?: string | null
  routeGroupName?: string | null
  minQualityTier?: MinQualityTier | string | null
  effectiveStrategy: RouteStrategy | string
  weightCapability: number
  weightCost: number
  weightLatency: number
  weightAvailability: number
  complexityTier: ComplexityTier | string
  taskDomain: TaskDomain | string
  rawComplexityScore: number
  confidence: number
  escalated: boolean
  estimatedInputTokens: number
  requiredTags: string[]
  routeLatencyMs: number
  classifierMode?: ClassifierMode | string | null
  classificationSource?: ClassificationSource | string | null
  classifyLatencyMs?: number | null
  semanticInsight?: SemanticInsightItem | null
  rankedCandidates: RankedCandidateItem[]
  rejectedCandidates: RejectedCandidateItem[]
}

/** 策略乐观锁版本冲突错误码（对应后端 LlmManageErrorCodeEnum.LLM_ROUTING_POLICY_VERSION_CONFLICT） */
export const ROUTING_POLICY_VERSION_CONFLICT_CODE = 'A000718'

/** 系统保留路由别名错误码 */
export const LLM_NAME_RESERVED_CODE = 'A000717'

/** 自定义路由组别名冲突错误码 */
export const ROUTING_GROUP_ALIAS_DUPLICATED_CODE = 'A000720'

/** 自定义路由组不存在错误码 */
export const ROUTING_GROUP_NOT_EXIST_CODE = 'A000721'

/** 自定义路由组候选模型为空错误码 */
export const ROUTING_GROUP_MODELS_EMPTY_CODE = 'A000722'

/** 套餐自定义路由组配额超限错误码 */
export const PLAN_ROUTE_GROUP_LIMIT_EXCEEDED_CODE = 'A001816'

/** 禁止用作自定义命名路由组 slug 的系统保留词集合 */
export const RESERVED_ROUTE_GROUP_SLUGS = new Set([
  'balanced', 'cost', 'quality', 'speed', 'default', 'system',
])

/** 自定义路由组 slug 语法规范（小写字母或数字开头，长度 2~32） */
export const CUSTOM_ROUTE_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/

/** 最低能力档位保底选项 */
export const MIN_QUALITY_TIER_OPTIONS: Array<{ value: MinQualityTier | ''; label: string; desc: string }> = [
  { value: '', label: '不限制（按任务复杂度自适应）', desc: '沿用系统复杂度分类自动决定的质量门槛' },
  { value: 'L2_MODERATE', label: '至少 L2（常规主力及以上）', desc: '简单任务也不降档至 T1 轻量模型，保障稳定底线' },
  { value: 'L3_COMPLEX', label: '至少 L3（旗舰高能及以上）', desc: '全量请求均以旗舰/深度推理档位作为最低质量门槛' },
]

export const MIN_QUALITY_TIER_LABELS: Record<string, string> = {
  L2_MODERATE: '至少 L2（常规主力）',
  L3_COMPLEX: '至少 L3（旗舰高能）',
}

/** 校验并规范化自定义命名路由组 slug */
export function validateCustomRouteSlug(rawInput: string | null | undefined): {
  valid: boolean
  normalizedSlug: string
  alias: string
  message: string | null
} {
  const trimmed = (rawInput ?? '').trim().toLowerCase()
  const slug = trimmed.startsWith('auto:') ? trimmed.slice('auto:'.length) : trimmed
  if (!slug) {
    return { valid: false, normalizedSlug: '', alias: '', message: '请输入路由别名标识（如 coding、support）' }
  }
  if (!CUSTOM_ROUTE_SLUG_PATTERN.test(slug)) {
    return {
      valid: false,
      normalizedSlug: slug,
      alias: `auto:${slug}`,
      message: '仅支持小写字母、数字、连字符(-)与下划线(_)，须以字母或数字开头，长度 2~32 位',
    }
  }
  if (RESERVED_ROUTE_GROUP_SLUGS.has(slug)) {
    return {
      valid: false,
      normalizedSlug: slug,
      alias: `auto:${slug}`,
      message: `「${slug}」为系统保留策略词，请更换其他标识`,
    }
  }
  return { valid: true, normalizedSlug: slug, alias: `auto:${slug}`, message: null }
}

export interface RouteStrategyOption {
  value: RouteStrategy
  alias: string
  label: string
  desc: string
  weights: { capability: number; cost: number; latency: number; availability: number }
}

export const ROUTE_STRATEGY_OPTIONS: RouteStrategyOption[] = [
  {
    value: 'BALANCED',
    alias: 'auto:balanced',
    label: '均衡模式',
    desc: '在能力、成本、延迟与可用性间自动平衡，适合大多数生产业务',
    weights: { capability: 35, cost: 30, latency: 20, availability: 15 },
  },
  {
    value: 'COST_FIRST',
    alias: 'auto:cost',
    label: '成本优先',
    desc: '在满足任务质量门槛的前提下优先选择单次预估费用更低的模型',
    weights: { capability: 20, cost: 55, latency: 10, availability: 15 },
  },
  {
    value: 'QUALITY_FIRST',
    alias: 'auto:quality',
    label: '质量优先',
    desc: '优先调度高能力旗舰与推理模型，不对简单问题做能力饱和封顶',
    weights: { capability: 60, cost: 10, latency: 10, availability: 20 },
  },
  {
    value: 'LATENCY_FIRST',
    alias: 'auto:speed',
    label: '速度优先',
    desc: '优先选择首字延迟（TTFT）与端到端耗时更快的低延迟模型',
    weights: { capability: 20, cost: 15, latency: 50, availability: 15 },
  },
]

export const ROUTE_STRATEGY_LABELS: Record<string, string> = Object.fromEntries(
  ROUTE_STRATEGY_OPTIONS.map((opt) => [opt.value, opt.label]),
)

export const COMPLEXITY_TIER_META: Record<string, { label: string; color: string }> = {
  L1_SIMPLE: { label: 'L1 简单任务', color: 'green' },
  L2_MODERATE: { label: 'L2 常规任务', color: 'blue' },
  L3_COMPLEX: { label: 'L3 复杂任务', color: 'orange' },
  L4_REASONING: { label: 'L4 深度推理', color: 'purple' },
}

export const TASK_DOMAIN_LABELS: Record<string, string> = {
  GENERAL: '通用理解',
  CODING: '编程与架构',
  REASONING: '数学与推理',
}

export const CLASSIFIER_MODE_LABELS: Record<string, string> = {
  HEURISTIC: '纯规则模式',
  SHADOW_COMPARE: '语义影子双跑',
  HYBRID: '语义混合模式',
}

export const CLASSIFICATION_SOURCE_META: Record<string, { label: string; color: string }> = {
  HEURISTIC: { label: '启发式规则', color: 'default' },
  SEMANTIC_HYBRID: { label: '本地语义融合', color: 'cyan' },
  HEURISTIC_SEMANTIC_ABSTAIN: { label: '语义弃权·规则兜底', color: 'gold' },
  HEURISTIC_FALLBACK_UNAVAILABLE: { label: '引擎未就绪·规则兜底', color: 'default' },
  HEURISTIC_FALLBACK_TIMEOUT: { label: '推理超时·规则兜底', color: 'orange' },
  HEURISTIC_FALLBACK_OVERLOAD: { label: '并发满载·规则兜底', color: 'orange' },
  HEURISTIC_FALLBACK_ERROR: { label: '推理异常·规则兜底', color: 'red' },
}

export const PROFILE_SOURCE_META: Record<string, { label: string; color: string }> = {
  TENANT_OVERRIDE: { label: '租户覆写', color: 'blue' },
  CATALOG: { label: '平台先验', color: 'cyan' },
  HEURISTIC: { label: '启发式推断', color: 'default' },
}

export const CAPABILITY_TIER_LABELS: Record<number, string> = {
  1: 'T1 经济轻量',
  2: 'T2 均衡主力',
  3: 'T3 旗舰高能',
  4: 'T4 顶级推理',
}

const REJECT_REASON_LABELS: Record<string, string> = {
  OPTED_OUT_OF_AUTO: '已手动关闭参与智能路由',
  OPERATION_NOT_BOUND: '未绑定当前请求协议操作',
  PLAN_PROTOCOL_DISALLOWED: '当前租户方案未开放该上游协议',
  MAX_OUTPUT_TOKENS_EXCEEDED: '请求输出上限超过模型 API 输出限制',
  CONTEXT_WINDOW_INSUFFICIENT: '模型上下文窗口不足',
  CIRCUIT_BREAKER_OPEN: '熔断器打开（暂不可用）',
  IN_COOLDOWN: '被动冷却中（429 / 401 / 连续 5xx）',
  MODEL_RATE_LIMIT_SATURATED: '模型级 RPM / TPM 已达上限',
  MODEL_BUDGET_UNAVAILABLE_OR_EXHAUSTED: '模型成本预算已达上限或账本不可用',
  PROTOCOL_MISSING: '缺少上游协议配置',
  RESPONSES_PROTOCOL_UNSUPPORTED: '该上游协议不支持 Responses API',
  CHAT_PROTOCOL_UNSUPPORTED: '该上游协议不支持 Chat Completions',
  AZURE_DEPLOYMENT_SETTINGS_INCOMPLETE: 'Azure Deployment 配置不完整（缺少 deployment 或 apiVersion）',
  ANTHROPIC_UNSUPPORTED_FIELDS: '包含 Anthropic 原生协议不支持的请求字段',
  ANTHROPIC_MULTIMODAL_UNSUPPORTED: 'Anthropic 适配器暂不支持多模态内容',
  ANTHROPIC_MESSAGE_SHAPE_UNSUPPORTED: '消息角色或结构不兼容 Anthropic 协议',
  ANTHROPIC_INVALID_TOOL_ARGUMENTS: '历史工具调用参数 JSON 格式不兼容 Anthropic 协议',
  ANTHROPIC_TOOL_CHOICE_UNSUPPORTED: 'Anthropic 适配器不支持指定工具选择模式',
  GEMINI_UNSUPPORTED_FIELDS: '包含 Gemini 原生协议不支持的请求字段',
  GEMINI_MULTIMODAL_UNSUPPORTED: 'Gemini 适配器暂不支持多模态内容',
  GEMINI_EMPTY_CONTENT_UNSUPPORTED: 'Gemini 协议不允许非工具消息内容为空',
  GEMINI_MESSAGE_SHAPE_UNSUPPORTED: '消息角色或结构不兼容 Gemini 协议',
  GEMINI_TOOL_HISTORY_UNSUPPORTED: '工具调用历史不兼容 Gemini 协议',
  GEMINI_TOOL_CHOICE_UNSUPPORTED: 'Gemini 适配器暂不支持显式 tool_choice',
  BEDROCK_REGION_MISSING: 'Bedrock 缺少 region 配置',
  BEDROCK_UNSUPPORTED_FIELDS: '包含 Bedrock Converse 不支持的请求字段',
  BEDROCK_MULTIMODAL_UNSUPPORTED: 'Bedrock 适配器暂不支持多模态内容',
  BEDROCK_MESSAGE_SHAPE_UNSUPPORTED: '消息角色或结构不兼容 Bedrock 协议',
  BEDROCK_TOOL_SCHEMA_UNSUPPORTED: '工具定义或参数格式不兼容 Bedrock 协议',
  BEDROCK_STOP_FORMAT_UNSUPPORTED: 'stop 参数格式不兼容 Bedrock 协议',
  BEDROCK_TOOL_CHOICE_UNSUPPORTED: 'Bedrock 适配器不支持当前 tool_choice 模式',
  OLLAMA_UNSUPPORTED_FIELDS: '包含 Ollama 原生协议不支持的请求字段',
  OLLAMA_TOOLS_OR_MULTIMODAL_UNSUPPORTED: 'Ollama 原生适配器暂不支持工具调用或多模态内容',
  OLLAMA_MESSAGE_SHAPE_UNSUPPORTED: '消息结构不兼容 Ollama 原生协议',
}

/** 将后端淘汰原因码格式化为清晰中文说明 */
export function formatRejectionReason(reason: string): string {
  if (reason.startsWith('MISSING_TAG:')) {
    return `缺少必需能力标签：${reason.slice('MISSING_TAG:'.length)}`
  }
  return REJECT_REASON_LABELS[reason] ?? reason
}

/** 校验模型注册名是否命中系统保留路由别名 auto / auto:*（大小写不敏感） */
export function isReservedRouteAlias(name: string | null | undefined): boolean {
  if (!name) return false
  const normalized = name.trim().toLowerCase()
  return normalized === 'auto' || normalized.startsWith('auto:')
}

/** 校验自定义四维权重（须全为 0~100 整数且总和为 100） */
export function validateCustomWeights(weights: {
  capability: number | null
  cost: number | null
  latency: number | null
  availability: number | null
}): { valid: boolean; sum: number; message: string | null } {
  const vals = [weights.capability, weights.cost, weights.latency, weights.availability]
  if (vals.some((v) => v == null || !Number.isInteger(v) || v < 0 || v > 100)) {
    const partialSum = vals.reduce<number>((acc, v) => acc + (typeof v === 'number' && Number.isFinite(v) ? v : 0), 0)
    return { valid: false, sum: partialSum, message: '四维权重均须填写 0~100 的整数' }
  }
  const sum = (vals as number[]).reduce((a, b) => a + b, 0)
  if (sum !== 100) {
    return { valid: false, sum, message: `四维权重之和必须等于 100（当前为 ${sum}）` }
  }
  return { valid: true, sum, message: null }
}

/** 将 CNY 分格式化为可读单次预估费用文案 */
export function formatEstimatedCostFen(costFen: number | null, unpriced: boolean): string {
  if (unpriced || costFen == null) return '未定价（中位价公平参与）'
  if (costFen === 0) return '¥0.0000'
  const yuan = costFen / 100
  if (yuan < 0.0001) return `< ¥0.0001`
  return `¥${yuan.toFixed(4)}`
}

/** GET /api/v1/llm-routing/analytics 响应 DTO */
export interface RouteAliasStatItem {
  routeAlias: string
  displayName: string
  groupStatus: RouteAliasGroupStatus | string
  requestCount: number
  ratio: string
  totalTokens: number
  actualCostFen: string
  estimatedSavingsFen: string | null
  savingsRate: string | null
}

export interface LlmRouteAnalyticsRespDTO {
  entitled: boolean
  canReadAll: boolean
  from: string | null
  to: string | null
  windowDays: number
  maxSupportedDays: number
  selectedRouteAlias?: string | null
  routeAliasDistribution?: RouteAliasStatItem[]
  summary: {
    totalApiRequests: number
    routedRequests: number
    autoRatio: string
    routedSuccessRequests: number
    routedFailedRequests: number
    routedInputTokens: number
    routedOutputTokens: number
    routedTotalTokens: number
    routedActualCostFen: string
    pricedRoutedRequests: number
    unpricedRoutedRequests: number
  } | null
  savings: {
    available: boolean
    unavailableReason: string | null
    baselineServiceId: string | null
    baselineModelAlias: string | null
    baselineProvider: string | null
    pricedTokenRequests: number
    baselineEstimatedCostFen: string | null
    actualPricedTokenCostFen: string | null
    estimatedSavingsFen: string | null
    savingsRate: string | null
    methodologyNote: string | null
  } | null
  auditMetrics: {
    auditEnabled: boolean
    auditRetentionDays: number
    auditWindowClipped: boolean
    auditSampleCount: number
    avgRouteLatencyMs: number | null
    maxRouteLatencyMs: number | null
    complexityDistribution: Array<{
      complexityTier: string
      requestCount: number
      ratio: string
    }>
  } | null
  strategyDistribution: Array<{
    strategy: string
    requestCount: number
    ratio: string
    totalTokens: number
    actualCostFen: string
  }>
  routedModels: Array<{
    serviceId: string
    modelAlias: string
    provider: string | null
    requestCount: number
    ratio: string
    totalTokens: number
    actualCostFen: string
  }>
  dailyTrend: Array<{
    date: string
    totalApiRequests: number
    routedRequests: number
    routedActualCostFen: string
    baselineEstimatedCostFen: string | null
    estimatedSavingsFen: string | null
  }>
}

/** GET /api/v1/llm-routing/shadow-report 响应 DTO */
export interface LlmRouteShadowReportRespDTO {
  entitled: boolean
  routingEnabled: boolean
  shadowModeEnabled: boolean
  sampleRate: number
  windowDays: number
  degraded: boolean
  totalSamples: number
  matchedSamples: number
  divergedSamples: number
  divergenceRate: string
  pricedSamples: number
  sampledActualCostFen: string
  sampledShadowCostFen: string
  sampledSavingsFen: string
  estimatedSavingsRate: string
  avgRouteLatencyMs: number | null
  complexityDistribution: Array<{
    complexityTier: string
    sampleCount: number
    ratio: string
  }>
  topTransitions: Array<{
    otherBucket: boolean
    actualServiceId: string | null
    actualModelAlias: string
    actualProvider: string | null
    shadowServiceId: string | null
    shadowModelAlias: string
    shadowProvider: string | null
    sampleCount: number
    ratio: string
    sampledActualCostFen: string
    sampledShadowCostFen: string
    sampledSavingsFen: string
  }>
  dailyTrend: Array<{
    date: string
    samples: number
    divergedSamples: number
    sampledSavingsFen: string
  }>
}

/** 将十进制分字符串格式化为人民币元展示文案（支持负值） */
export function formatFenStringToYuan(fenStr: string | null | undefined): string {
  if (fenStr == null || fenStr === '') return '¥0.00'
  const val = Number(fenStr)
  if (!Number.isFinite(val)) return '¥0.00'
  const sign = val < 0 ? '-' : ''
  const absYuan = Math.abs(val) / 100
  if (absYuan === 0) return '¥0.00'
  if (absYuan < 0.01) return `${sign}¥${absYuan.toFixed(4)}`
  return `${sign}¥${absYuan.toFixed(2)}`
}

/** 将 0~1（或可为负）比率字符串格式化为百分比 */
export function formatRatioPercent(ratioStr: string | null | undefined): string {
  if (ratioStr == null || ratioStr === '') return '0%'
  const val = Number(ratioStr)
  if (!Number.isFinite(val)) return '0%'
  return `${(val * 100).toFixed(1)}%`
}

/** 格式化路由策略最近更新时间（空值返回暂未更新） */
export function formatPolicyUpdatedAt(value: string | null | undefined): string {
  if (!value) return '暂未更新'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
