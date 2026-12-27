import type { OpenApiGuideItem, OpenApiTenantScopeMode } from '@/types/openapiDocs'

export const OPENAPI_GUIDE_ITEMS: ReadonlyArray<OpenApiGuideItem> = [
  {
    id: 'guide-quickstart',
    title: '快速开始与鉴权协议',
    subtitle: 'Base URL、Bearer 鉴权、响应信封与通用约定',
  },
  {
    id: 'guide-scopes',
    title: '权限 Scope 与租户作用域',
    subtitle: '14 项细粒度权限、预设模板与白名单裁决机制',
  },
  {
    id: 'guide-errors',
    title: '限流策略与错误码总览',
    subtitle: '读写分桶限流头、HTTP 状态码与全部业务错误码',
  },
]

export interface TenantScopeModeMeta {
  mode: OpenApiTenantScopeMode
  label: string
  badgeColor: string
  summary: string
  behaviorWithAllowlist: string
}

export const TENANT_SCOPE_MODE_META: Record<OpenApiTenantScopeMode, TenantScopeModeMeta> = {
  KEY_SELF: {
    mode: 'KEY_SELF',
    label: '密钥自检 (KEY_SELF)',
    badgeColor: 'cyan',
    summary: '用于查询当前调用者脱敏资料与本密钥实时元数据。',
    behaviorWithAllowlist: '任意有效密钥（无论是否配置租户白名单）均可访问。',
  },
  GLOBAL_CATALOG: {
    mode: 'GLOBAL_CATALOG',
    label: '全局目录 (GLOBAL_CATALOG)',
    badgeColor: 'blue',
    summary: '平台公开静态目录（如模型标签、支付渠道定价目录），不含私有业务数据。',
    behaviorWithAllowlist: '只要具备所需 Scope，任意有效密钥均可访问。',
  },
  FILTERED_TENANT_LIST: {
    mode: 'FILTERED_TENANT_LIST',
    label: '白名单交集 (FILTERED_TENANT_LIST)',
    badgeColor: 'geekblue',
    summary: '仅用于查询当前用户已加入的租户列表。',
    behaviorWithAllowlist: '若密钥绑定了 allowedTenantIds，控制器自动按白名单取交集过滤返回。',
  },
  PATH_TENANT: {
    mode: 'PATH_TENANT',
    label: '路径租户 (PATH_TENANT)',
    badgeColor: 'purple',
    summary: '作用于路径变量 {tenantId} 指向的单一租户资源，完全无状态、不依赖浏览器当前切换租户。',
    behaviorWithAllowlist: '若密钥绑定了 allowedTenantIds 且 {tenantId} 不在白名单中，拦截器在不查业务库的情况下直接返回 403 A002309。',
  },
  ACCOUNT_UNSCOPED: {
    mode: 'ACCOUNT_UNSCOPED',
    label: '账号跨租户 (ACCOUNT_UNSCOPED)',
    badgeColor: 'orange',
    summary: '跨租户个人聚合数据（活动日历、个人费用预警、个人通知收件箱）或账号级写操作（创建新租户）。',
    behaviorWithAllowlist: '绑定了租户白名单的受限密钥一律禁止访问，直接返回 403 A002309。',
  },
}

export interface OpenApiErrorCatalogEntry {
  domain: string
  httpStatus: number
  code: string
  description: string
}

export const OPENAPI_ERROR_CATALOG: ReadonlyArray<OpenApiErrorCatalogEntry> = [
  // 网关与通用协议层
  { domain: '网关与协议', httpStatus: 400, code: 'A000001', description: '用户端请求参数格式错误、必填缺失、类型不匹配或 Bean Validation 校验失败' },
  { domain: '网关与协议', httpStatus: 401, code: 'A002300', description: '缺少 OpenAPI 密钥（未携带 Authorization: Bearer 请求头）' },
  { domain: '网关与协议', httpStatus: 401, code: 'A002301', description: 'OpenAPI 密钥格式非法、混用控制台 JWT/推理 API Key、已吊销或归属账号已停用' },
  { domain: '网关与协议', httpStatus: 401, code: 'A002302', description: 'OpenAPI 密钥已超过有效期' },
  { domain: '网关与协议', httpStatus: 403, code: 'A002308', description: '当前 OpenAPI 密钥缺少访问目标接口所需的权限 Scope' },
  { domain: '网关与协议', httpStatus: 403, code: 'A002309', description: '当前 OpenAPI 密钥的租户白名单不允许访问目标租户或跨租户个人接口' },
  { domain: '网关与协议', httpStatus: 404, code: 'A002304', description: '请求的开放平台接口路径不存在' },
  { domain: '网关与协议', httpStatus: 405, code: 'A002305', description: '目标接口不支持当前 HTTP 请求方法' },
  { domain: '网关与协议', httpStatus: 406, code: 'A002307', description: '请求 Accept 响应媒体类型不可接受（仅支持 application/json）' },
  { domain: '网关与协议', httpStatus: 415, code: 'A002306', description: '请求 Content-Type 不支持（带请求体接口请使用 application/json）' },
  { domain: '网关与协议', httpStatus: 429, code: 'A002303', description: '单 OpenAPI 密钥触发读写分桶限流（请参考 Retry-After / X-RateLimit-Reset 响应头）' },
  { domain: '网关与协议', httpStatus: 500, code: 'B000001', description: '系统执行出错（服务端未预期异常，已脱敏）' },
  { domain: '网关与协议', httpStatus: 503, code: 'B002300', description: '开放平台鉴权或限流基础设施暂不可用（Fail-Closed）' },
  { domain: '网关与协议', httpStatus: 503, code: 'B002301', description: '开放平台全局开关已关闭，暂未对外开放' },

  // 租户与成员治理
  { domain: '租户与成员', httpStatus: 400, code: 'B000313', description: '不能修改自己的成员角色' },
  { domain: '租户与成员', httpStatus: 400, code: 'B000316', description: '不能将自己移出租户' },
  { domain: '租户与成员', httpStatus: 400, code: 'B000329', description: '不能审批自己提交的加入申请' },
  { domain: '租户与成员', httpStatus: 400, code: 'B000337', description: '个人租户不支持开启加入审批模式' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000302', description: '无目标租户管理操作权限（通常需要管理员或团队管理员角色）' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000303', description: '用户最多加入或创建 10 个租户' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000312', description: '该租户（如个人租户）不支持查看成员列表' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000314', description: '目标成员角色不可被当前操作者修改' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000317', description: '目标成员不可被当前操作者移出' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000322', description: '该租户不支持生成邀请码或无生成权限' },
  { domain: '租户与成员', httpStatus: 403, code: 'B000339', description: '目标租户未开启动态记录功能' },
  { domain: '租户与成员', httpStatus: 404, code: 'B000300', description: '目标租户不存在或无权访问（不存在与未加入统一归一防枚举）' },
  { domain: '租户与成员', httpStatus: 404, code: 'B000315', description: '目标成员未加入该租户' },
  { domain: '租户与成员', httpStatus: 404, code: 'B000324', description: '邀请码记录不存在' },
  { domain: '租户与成员', httpStatus: 404, code: 'B000328', description: '加入申请单不存在' },
  { domain: '租户与成员', httpStatus: 409, code: 'B000304', description: '邀请码已自然过期，无法启用或停用' },
  { domain: '租户与成员', httpStatus: 409, code: 'B000325', description: '邀请码当前已处于停用状态' },
  { domain: '租户与成员', httpStatus: 409, code: 'B000326', description: '邀请码当前已处于启用状态' },
  { domain: '租户与成员', httpStatus: 409, code: 'B000330', description: '该加入申请单已被审批处理' },
  { domain: '租户与成员', httpStatus: 429, code: 'B000321', description: '租户单日邀请码生成数量已达套餐或系统上限' },
  { domain: '租户与成员', httpStatus: 429, code: 'B000333', description: '租户单日公告发送次数已达上限' },

  // 套餐与配额门控
  { domain: '套餐与配额', httpStatus: 403, code: 'A001803', description: '单账号作为所有者最多拥有 1 个免费版团队租户' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001804', description: '团队活跃成员数量已达当前套餐上限' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001805', description: '团队额外管理员人数已达当前套餐上限' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001806', description: '租户接入 LLM 模型服务数量已达当前套餐上限' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001807', description: '租户活跃 LLM API Key 数量已达当前套餐上限' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001809', description: '当前租户套餐不支持该高级功能（如审计、多模态、企业云协议、外部预警等）' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001810', description: '配置的 RPM/TPM 限流值超出当前套餐硬顶' },
  { domain: '套餐与配额', httpStatus: 403, code: 'A001812', description: '用量查询时间窗口或统计粒度超出当前套餐限制' },

  // LLM 模型服务与调用审计
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000707', description: '模型服务列表分页参数非法' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000708', description: '局部更新模型服务时至少需填写一个有效更新字段' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000709', description: '备用降级模型不能指向自身' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000710', description: '指定的备用降级模型不存在、已停用或能力不兼容' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000711', description: '模型标签编码非法' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000712', description: '上下文窗口或最大输出 Token 规格不合法' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000713', description: '计费模式或必填价格字段不完整' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000714', description: '模型价格数值非法' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000715', description: '高峰时段规则非法或存在同日重叠' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000716', description: '模型能力绑定、上游协议、凭证模式或 providerSettings 不合法' },
  { domain: 'LLM 与审计', httpStatus: 400, code: 'A000902', description: '调用审计分页参数非法' },
  { domain: 'LLM 与审计', httpStatus: 404, code: 'A000701', description: '目标模型服务不存在' },
  { domain: 'LLM 与审计', httpStatus: 404, code: 'A000900', description: '调用审计记录不存在、超出留存期或无权查看他人记录' },
  { domain: 'LLM 与审计', httpStatus: 409, code: 'A000702', description: '租户内模型注册别名已存在' },
  { domain: 'LLM 与审计', httpStatus: 409, code: 'A000703', description: '模型服务已停用，不支持局部更新' },
  { domain: 'LLM 与审计', httpStatus: 409, code: 'A000704', description: '模型服务已处于停用状态' },
  { domain: 'LLM 与审计', httpStatus: 409, code: 'A000705', description: '模型服务已处于启用状态' },
  { domain: 'LLM 与审计', httpStatus: 503, code: 'B000900', description: '对象存储回源读取审计完整内容失败' },

  // LLM API Key 与成本预算预警
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000600', description: 'API Key 过期时间早于当前时间' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000603', description: 'API Key 新过期时间早于原过期时间' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000604', description: '成本限额配置无效、金额非字符串、未配周期或传入禁止嵌套字段' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000606', description: '成本账本数据暂未就绪或计费未开启，暂不可启用成本限额' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000607', description: '开启模型级成本限额前必须先为该模型配置有效 CNY 定价' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000608', description: '该模型已开启成本限额，关闭模型定价前需先关闭对应预算' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A000609', description: '成本预警配置无效（阈值范围 50..99、渠道合法且不可显式传 null）' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A001601', description: '个人费用预警配置 JSON 键集或字段类型不合法' },
  { domain: 'API Key 与预算', httpStatus: 400, code: 'A001603', description: '个人费用预警所选通知渠道未就绪（如未绑定手机或邮箱）' },
  { domain: 'API Key 与预算', httpStatus: 404, code: 'B000601', description: 'LLM API Key 不存在、已吊销或不属于当前用户' },
  { domain: 'API Key 与预算', httpStatus: 409, code: 'A000602', description: '该 LLM API Key 已吊销，不支持更新' },
  { domain: 'API Key 与预算', httpStatus: 409, code: 'A000605', description: '成本预算乐观锁版本冲突（expectedVersion 已过期，请重新读取后提交）' },
  { domain: 'API Key 与预算', httpStatus: 409, code: 'A000612', description: '开启或调整租户限额金额时必须显式传入 acknowledgeImmediateLimit: true' },
  { domain: 'API Key 与预算', httpStatus: 409, code: 'A001602', description: '个人费用预警乐观锁版本冲突' },

  // 用量报表与活动日历
  { domain: '用量与活动', httpStatus: 400, code: 'A000950', description: '用量统计粒度不合法（支持 hour/day/week/month）' },
  { domain: '用量与活动', httpStatus: 400, code: 'A000951', description: '用量统计时间范围格式非法、from >= to 或跨度超 366 天' },
  { domain: '用量与活动', httpStatus: 400, code: 'A000953', description: '筛选条件（apiKeyId/serviceId/orderBy/limit）不合法' },
  { domain: '用量与活动', httpStatus: 400, code: 'A000954', description: '用量排行分组维度不合法（支持 model/api_key/member）' },
  { domain: '用量与活动', httpStatus: 400, code: 'A001604', description: '活动日历范围仅支持 ROLLING_365 或本年及前两个自然年' },
  { domain: '用量与活动', httpStatus: 403, code: 'A000952', description: '普通成员无权查看他人或全租户成员维度的用量数据' },

  // 站内通知与财务账单
  { domain: '通知与账单', httpStatus: 404, code: 'A000500', description: '站内通知不存在或不属于当前用户' },
  { domain: '通知与账单', httpStatus: 400, code: 'A002208', description: '账单分页参数不合法（注意订单每页上限为 50）' },
  { domain: '通知与账单', httpStatus: 403, code: 'A002200', description: '当前暂未开放线上支付' },
  { domain: '通知与账单', httpStatus: 404, code: 'A002203', description: '支付订单不存在（个人租户或跨租户查询均返回此码）' },
  { domain: '通知与账单', httpStatus: 404, code: 'A002212', description: '当前租户暂无自动续费订阅记录（个人租户统一返回此码）' },
]
