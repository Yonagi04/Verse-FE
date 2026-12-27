import type { OpenApiParamDoc, OpenApiSchemaField } from '@/types/openapiDocs'

/** 通用路径参数：目标租户 ID */
export const TENANT_ID_PATH_PARAM: OpenApiParamDoc = {
  name: 'tenantId',
  type: 'int64',
  required: true,
  constraints: '正整数（^[1-9][0-9]{0,18}$）',
  example: '2001',
  description: '目标租户业务 ID（若密钥绑定了租户白名单，必须位于允许范围内）',
}

/** 标准页码分页查询参数（size 1..100） */
export const STANDARD_PAGE_QUERY_PARAMS: ReadonlyArray<OpenApiParamDoc> = [
  {
    name: 'page',
    type: 'integer',
    required: false,
    defaultValue: '1',
    constraints: '>= 1',
    example: '1',
    description: '当前页码（从 1 开始）',
  },
  {
    name: 'size',
    type: 'integer',
    required: false,
    defaultValue: '20',
    constraints: '1..100',
    example: '20',
    description: '每页返回条数（上限 100）',
  },
]

/** 构造 OpenApiPageRespDTO<T> 标准分页响应字段树 */
export function buildPageResponseFields(
  itemDescription: string,
  itemFields: ReadonlyArray<OpenApiSchemaField>,
): ReadonlyArray<OpenApiSchemaField> {
  return [
    { name: 'page', type: 'integer', description: '当前页码（从 1 开始）' },
    { name: 'size', type: 'integer', description: '每页条数' },
    { name: 'total', type: 'int64', description: '总记录数' },
    { name: 'totalPages', type: 'int64', description: '总页数' },
    {
      name: 'items',
      type: 'array<object>',
      description: `${itemDescription}（无结果为空数组 []，永不为 null）`,
      children: itemFields,
    },
  ]
}

/** 构造 OpenApiCursorPageRespDTO<T> 游标分页响应字段树 */
export function buildCursorPageResponseFields(
  itemDescription: string,
  itemFields: ReadonlyArray<OpenApiSchemaField>,
): ReadonlyArray<OpenApiSchemaField> {
  return [
    {
      name: 'items',
      type: 'array<object>',
      description: `${itemDescription}（永不为 null）`,
      children: itemFields,
    },
    {
      name: 'nextCursor',
      type: 'string',
      nullable: true,
      description: '下一页游标令牌（URL-safe Base64 编码，无更多数据时为 null）',
    },
    { name: 'hasMore', type: 'boolean', description: '是否还有更多记录' },
  ]
}

/** 成本限额正式配置（CostLimitConfig） */
export const COST_LIMIT_CONFIG_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'enabled', type: 'boolean', description: '是否开启成本限额硬拦截' },
  { name: 'dailyLimitFen', type: 'string', nullable: true, description: '日限额（整数分字符串，未配置为 null）' },
  { name: 'weeklyLimitFen', type: 'string', nullable: true, description: '周限额（整数分字符串，未配置为 null）' },
  { name: 'monthlyLimitFen', type: 'string', nullable: true, description: '月限额（整数分字符串，未配置为 null）' },
  { name: 'version', type: 'string', description: '配置乐观锁版本号（字符串，初始 "0"）' },
]

/** API Key 成本预算补丁（CostLimitPatch，含 expectedVersion） */
export const API_KEY_COST_LIMIT_PATCH_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'enabled',
    type: 'boolean',
    required: false,
    constraints: '严格 JSON 布尔值',
    description: '成本限额开关（省略保持原值；开启时至少需配置日/周/月其中之一且成本账本就绪）',
  },
  {
    name: 'dailyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '日限额（分）；显式传 null 清空，省略保持原值',
  },
  {
    name: 'weeklyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '周限额（分）；显式传 null 清空，省略保持原值',
  },
  {
    name: 'monthlyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '月限额（分）；显式传 null 清空，省略保持原值',
  },
  {
    name: 'expectedVersion',
    type: 'string',
    required: false,
    constraints: '数字字符串 [0-9]{1,19}',
    description: '乐观锁配置版本号（传入且与服务端当前版本不一致时返 409 A000605）',
  },
]

/** 租户/模型成本预算 PATCH 内的 costLimit 补丁（不含 expectedVersion） */
export const OPENAPI_COST_LIMIT_PATCH_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'enabled',
    type: 'boolean',
    required: false,
    constraints: '严格 JSON 布尔值',
    description: '成本限额开关（省略保持原值）',
  },
  {
    name: 'dailyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '日限额（分）；显式传 null 清空，省略保持原值',
  },
  {
    name: 'weeklyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '周限额（分）；显式传 null 清空，省略保持原值',
  },
  {
    name: 'monthlyLimitFen',
    type: 'string',
    required: false,
    nullable: true,
    constraints: '正整数分字符串 [0-9]{1,20}，禁止传 JSON 数字',
    description: '月限额（分）；显式传 null 清空，省略保持原值',
  },
]

/** 租户/模型成本预警补丁（CostWarningPatch） */
export const COST_WARNING_PATCH_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'enabled',
    type: 'boolean',
    required: false,
    constraints: '严格 JSON 布尔值，不可显式传 null',
    description: '预警开关（开启时对应成本限额也须处于开启状态，且渠道非空、阈值在 50..99）',
  },
  {
    name: 'thresholdPercent',
    type: 'integer',
    required: false,
    constraints: '50..99，不可显式传 null',
    description: '所有周期共用的触发阈值百分比（整数）',
  },
  {
    name: 'channels',
    type: 'array<string>',
    required: false,
    constraints: 'IN_APP | SMS | EMAIL，不可显式传 null，最多 20 项',
    description: '预警通知渠道列表（服务端自动去重并按 IN_APP, SMS, EMAIL 排序）',
  },
]

/** 响应中的正式预警配置（Warning） */
export const COST_WARNING_RESP_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'enabled', type: 'boolean', description: '已保存的预警开关' },
  { name: 'effective', type: 'boolean', description: '当前是否实际生效（受限额开启与模型定价资格叠加影响）' },
  { name: 'thresholdPercent', type: 'integer', description: '共用阈值百分比（默认 80）' },
  { name: 'channels', type: 'array<string>', description: '已选通知渠道（IN_APP / SMS / EMAIL）' },
]

/** 成本周期状态项（PeriodStatus） */
export const COST_PERIOD_STATUS_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'period', type: 'string', constraints: 'DAY | WEEK | MONTH', description: '周期类型（日/周/月）' },
  { name: 'periodStart', type: 'string', description: '周期起点（上海时区秒级 ISO-8601）' },
  { name: 'periodEnd', type: 'string', description: '周期终点（不含，上海时区秒级 ISO-8601）' },
  { name: 'limitFen', type: 'string', nullable: true, description: '该周期限额（分字符串；未设限额为 null）' },
  { name: 'usedCostFen', type: 'string', nullable: true, description: '已消费金额（分字符串；UNAVAILABLE 时为 null）' },
  { name: 'remainingCostFen', type: 'string', nullable: true, description: '剩余可用金额（分字符串；未设限额或不可用时为 null）' },
  { name: 'exceeded', type: 'boolean', nullable: true, description: '是否已触发该周期限额' },
  { name: 'effective', type: 'boolean', description: '该周期限额当前是否生效' },
  { name: 'calculatedCount', type: 'string', nullable: true, description: '已完成计价的调用次数' },
  { name: 'unpricedCount', type: 'string', nullable: true, description: '未配置单价的调用次数' },
  { name: 'uncalculableCount', type: 'string', nullable: true, description: '不可计算费用的调用次数' },
  { name: 'notChargeableCount', type: 'string', nullable: true, description: '不计费调用次数' },
]

/** 生效限制命中项（Hit） */
export const COST_LIMIT_HIT_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'scope', type: 'string', constraints: 'TENANT | LLM | API_KEY', description: '触发限额的作用域' },
  { name: 'period', type: 'string', constraints: 'DAY | WEEK | MONTH', description: '触发的预算周期' },
  { name: 'periodEnd', type: 'string', description: '周期自然重置时间（上海时区秒级 ISO-8601）' },
]

/** 成本告警渠道就绪度响应（OpenApiCostNotificationReadinessRespDTO） */
export const COST_NOTIFICATION_READINESS_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'channels',
    type: 'array<object>',
    description: '平台渠道配置就绪状态（固定包含 SMS 与 EMAIL）',
    children: [
      { name: 'channel', type: 'string', constraints: 'SMS | EMAIL', description: '外部告警渠道类型' },
      { name: 'configured', type: 'boolean', description: '平台侧是否已完成必要配置' },
      {
        name: 'reasonCode',
        type: 'string',
        nullable: true,
        constraints: 'CHANNEL_DISABLED | TEMPLATE_MISSING | CHANNEL_NOT_CONFIGURED',
        description: '未就绪时的缺口原因码（就绪时为 null）',
      },
    ],
  },
  {
    name: 'administrators',
    type: 'object',
    nullable: true,
    description: '租户有效管理员联系方式完备统计',
    children: [
      { name: 'total', type: 'integer', description: '有效管理员总人数' },
      { name: 'missingPhoneCount', type: 'int64', description: '缺少手机号的管理员人数' },
      { name: 'missingEmailCount', type: 'int64', description: '缺少邮箱的管理员人数' },
    ],
  },
  { name: 'asOf', type: 'string', description: '查询快照时间（上海时区秒级 ISO-8601）' },
]

/** 模型能力与上游协议绑定（CapabilityBindingReqDTO） */
export const CAPABILITY_BINDING_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'operation',
    type: 'string',
    required: true,
    constraints: 'CHAT_COMPLETIONS | RESPONSES | EMBEDDINGS | RERANK | IMAGE_GENERATION | TRANSCRIPTION | SPEECH',
    description: '客户端调用能力操作类型（同服务内不可重复）',
  },
  {
    name: 'upstreamProtocol',
    type: 'string',
    required: true,
    constraints: 'OPENAI_COMPAT | ANTHROPIC_MESSAGES | GEMINI_GENERATE_CONTENT | AZURE_OPENAI_V1 | AZURE_OPENAI_DEPLOYMENT | BEDROCK_CONVERSE | OLLAMA_NATIVE | OPENROUTER_RERANK',
    description: '上游模型供应商协议类型',
  },
  {
    name: 'enabled',
    type: 'boolean',
    required: false,
    nullable: true,
    description: '是否启用该能力绑定（省略默认 true）',
  },
]

/** Token 价格结构 */
export const TOKEN_PRICES_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  {
    name: 'cacheMissInputPriceFen',
    type: 'number',
    required: true,
    constraints: '>= 0，最多 18 位整数 + 12 位小数',
    description: '每百万缓存未命中输入 Token 单价（分）',
  },
  {
    name: 'cacheHitInputPriceFen',
    type: 'number',
    required: false,
    nullable: true,
    constraints: '>= 0（可为 0，null 表示同未命中单价）',
    description: '每百万缓存命中输入 Token 单价（分）',
  },
  {
    name: 'outputPriceFen',
    type: 'number',
    required: true,
    constraints: '>= 0',
    description: '每百万输出 Token 单价（分）',
  },
]

/** 模型定价配置请求（PricingConfigReqDTO） */
export const PRICING_CONFIG_REQ_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'enabled', type: 'boolean', required: true, description: '是否启用模型计费（固定币种 CNY）' },
  {
    name: 'billingMode',
    type: 'string',
    required: false,
    constraints: 'TOKEN | REQUEST（enabled=true 时必填）',
    description: '计费模式：按 Token 或按请求次数',
  },
  {
    name: 'baseTokenPrices',
    type: 'object',
    required: false,
    nullable: true,
    description: 'TOKEN 模式必填，REQUEST 模式必为 null',
    children: TOKEN_PRICES_FIELDS,
  },
  {
    name: 'baseRequestPriceFen',
    type: 'number',
    required: false,
    nullable: true,
    constraints: '>= 0（REQUEST 模式必填，TOKEN 模式必为 null）',
    description: '单次请求基础价格（分）',
  },
  {
    name: 'peakPeriods',
    type: 'array<object>',
    required: false,
    nullable: true,
    description: '高峰分时段定价规则（仅尊享版允许新增/修改）',
    children: [
      { name: 'weekdays', type: 'array<integer>', required: true, constraints: '1..7（1=周一..7=周日）', description: '生效星期列表，同日内各时段不可重叠' },
      { name: 'startTime', type: 'string', required: true, constraints: 'HH:mm', description: '时段开始时间' },
      { name: 'endTime', type: 'string', required: true, constraints: 'HH:mm（允许 24:00，须晚于 startTime）', description: '时段结束时间' },
      { name: 'tokenPrices', type: 'object', nullable: true, description: 'TOKEN 模式时段单价', children: TOKEN_PRICES_FIELDS },
      { name: 'requestPriceFen', type: 'number', nullable: true, description: 'REQUEST 模式时段单价（分）' },
    ],
  },
]

/** 模型定价配置响应（PricingConfigRespDTO） */
export const PRICING_CONFIG_RESP_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'enabled', type: 'boolean', description: '是否已启用计费（未启用时其余字段为 null）' },
  { name: 'billingMode', type: 'string', nullable: true, constraints: 'TOKEN | REQUEST', description: '计费模式' },
  { name: 'currency', type: 'string', nullable: true, description: '计费币种（固定 "CNY"）' },
  { name: 'pricingId', type: 'string', nullable: true, description: '当前生效的不可变定价版本 ID（字符串）' },
  { name: 'baseTokenPrices', type: 'object', nullable: true, description: '基础 Token 单价配置', children: TOKEN_PRICES_FIELDS },
  { name: 'baseRequestPriceFen', type: 'number', nullable: true, description: '单次请求基础价格（分）' },
  {
    name: 'peakPeriods',
    type: 'array<object>',
    nullable: true,
    description: '高峰分时段定价列表',
    children: [
      { name: 'periodId', type: 'string', description: '时段 ID（字符串）' },
      { name: 'weekdays', type: 'array<integer>', description: '生效星期（1..7）' },
      { name: 'startTime', type: 'string', description: '开始时间（HH:mm）' },
      { name: 'endTime', type: 'string', description: '结束时间（HH:mm）' },
      { name: 'tokenPrices', type: 'object', nullable: true, description: 'TOKEN 模式单价', children: TOKEN_PRICES_FIELDS },
      { name: 'requestPriceFen', type: 'number', nullable: true, description: 'REQUEST 模式单价（分）' },
    ],
  },
]

/** 用量统计指标（UsageMetrics，全部为整数/十进制字符串） */
export const USAGE_METRICS_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'inputTokens', type: 'string', description: '输入 Token 总数（整数字符串）' },
  { name: 'outputTokens', type: 'string', description: '输出 Token 总数（整数字符串）' },
  { name: 'totalTokens', type: 'string', description: '总 Token 数（整数字符串）' },
  { name: 'requestCount', type: 'string', description: '成功请求数（整数字符串）' },
  { name: 'estimatedCostFen', type: 'string', description: '已计算预估费用（分，纯十进制字符串）' },
  { name: 'exactUsageCount', type: 'string', description: '精确用量请求数' },
  { name: 'estimatedUsageCount', type: 'string', description: '预估用量请求数' },
  { name: 'unknownUsageCount', type: 'string', description: '未知用量请求数' },
  { name: 'calculatedCount', type: 'string', description: '已完成计价请求数' },
  { name: 'unpricedCount', type: 'string', description: '未启用计费请求数' },
  { name: 'uncalculableCount', type: 'string', description: '无法计算费用请求数' },
  { name: 'notChargeableCount', type: 'string', description: '不可计费请求数' },
]

/** 用量时间序列报表（UsageReportRespDTO） */
export const USAGE_REPORT_FIELDS: ReadonlyArray<OpenApiSchemaField> = [
  { name: 'granularity', type: 'string', constraints: 'hour | day | week | month', description: '时间聚合粒度' },
  { name: 'from', type: 'string', description: '统计起点（上海时区秒级 ISO-8601）' },
  { name: 'to', type: 'string', description: '统计终点（不含，上海时区秒级 ISO-8601）' },
  { name: 'updatedAt', type: 'string', description: '投影数据更新时间（上海时区秒级 ISO-8601）' },
  { name: 'dataDelayMinutes', type: 'integer', description: '预计最大延迟分钟数（默认 5）' },
  { name: 'total', type: 'object', description: '区间汇总指标', children: USAGE_METRICS_FIELDS },
  {
    name: 'points',
    type: 'array<object>',
    description: '按时间桶排列的指标序列',
    children: [
      { name: 'bucket', type: 'string', description: '当前时间桶起点（上海时区秒级 ISO-8601）' },
      ...USAGE_METRICS_FIELDS,
    ],
  },
]
