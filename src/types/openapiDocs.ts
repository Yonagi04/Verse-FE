export type OpenApiHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type OpenApiTenantScopeMode =
  | 'KEY_SELF'
  | 'GLOBAL_CATALOG'
  | 'FILTERED_TENANT_LIST'
  | 'ACCOUNT_UNSCOPED'
  | 'PATH_TENANT'

export type OpenApiCodeLanguage = 'curl' | 'java' | 'python' | 'nodejs' | 'go'

export interface OpenApiParamDoc {
  /** 参数名 */
  name: string
  /** 参数类型描述（如 int64 / string / integer / boolean / array<int64>） */
  type: string
  /** 是否必填 */
  required: boolean
  /** 默认值展示 */
  defaultValue?: string
  /** 合法枚举值 */
  enumValues?: ReadonlyArray<string>
  /** 约束说明（如 >= 1、1..100、ISO-8601） */
  constraints?: string
  /** 示例值（用于占位符和代码生成） */
  example?: string
  /** 中文说明 */
  description: string
}

export interface OpenApiSchemaField {
  /** 字段名 */
  name: string
  /** 类型标签（如 string / boolean / integer / object / array<object>） */
  type: string
  /** 是否必填（请求体常用） */
  required?: boolean
  /** 是否可为 null（响应体常用） */
  nullable?: boolean
  /** 枚举值或约束说明 */
  constraints?: string
  /** 中文说明 */
  description: string
  /** 嵌套子字段（object 或 array<object> 时展开） */
  children?: ReadonlyArray<OpenApiSchemaField>
}

export interface OpenApiResponseVariant {
  /** 变体标识（如 full / summary） */
  key: string
  /** 变体标签（如 管理员视图 FULL / 普通成员视图 SUMMARY） */
  label: string
  /** 变体说明 */
  description?: string
  /** 字段定义 */
  fields: ReadonlyArray<OpenApiSchemaField>
  /** 示例响应 data 内容（会自动包在 Result<T> 中或直接完整展示） */
  exampleData: unknown
}

export interface OpenApiEndpointErrorDoc {
  /** HTTP 状态码 */
  httpStatus: number
  /** 业务或网关错误码 */
  code: string
  /** 触发条件与中文说明 */
  description: string
}

export interface OpenApiEndpointDoc {
  /** 唯一文档 ID（用于路由 slug） */
  id: string
  /** 所属分类 ID */
  categoryId: string
  /** 接口编号（对应后端 1..60） */
  index: number
  /** HTTP 方法 */
  method: OpenApiHttpMethod
  /** 接口路径模板（以 /openapi/v1 开头） */
  path: string
  /** 中文标题 */
  title: string
  /** 简短摘要说明 */
  summary: string
  /** 所需标准 Scope 编码（如 tenant:read） */
  scope: string
  /** 租户作用域裁决模式 */
  tenantScope: OpenApiTenantScopeMode
  /** 角色/权限要求（如 任意成员 / 仅管理员 / 仅团队管理员 / 仅超级管理员 / 本人） */
  roleRequirement: string
  /** 套餐要求说明（全版本开放时可省略） */
  planRequirement?: string
  /** 成功 HTTP 状态码（200 或 201） */
  successStatus: number
  /** 特殊响应头说明（如 Cache-Control: no-store） */
  specialHeaders?: ReadonlyArray<string>
  /** 重要业务约束与安全提示 */
  notes?: ReadonlyArray<string>
  /** 路径参数列表 */
  pathParams?: ReadonlyArray<OpenApiParamDoc>
  /** 查询参数列表 */
  queryParams?: ReadonlyArray<OpenApiParamDoc>
  /** 请求体是否可选（部分 POST 如创建邀请码、拒绝申请可省略请求体） */
  requestBodyOptional?: boolean
  /** 请求体说明 */
  requestBodyDescription?: string
  /** 请求体字段树 */
  requestBodyFields?: ReadonlyArray<OpenApiSchemaField>
  /** 默认请求体示例（用于文档展示与调试台预填） */
  requestBodyExample?: Record<string, unknown>
  /** 响应 data 结构类型说明（如 单对象 / 数组 / 标准分页 / 游标分页） */
  responseDataKind: 'object' | 'array' | 'page' | 'cursor-page' | 'polymorphic'
  /** 响应 data 补充说明 */
  responseDescription?: string
  /** 响应 data 字段树（单结构） */
  responseFields?: ReadonlyArray<OpenApiSchemaField>
  /** 响应 data 示例（将自动包装为 Result<T> 展示） */
  responseExampleData?: unknown
  /** 多态响应变体（如成本水位 FULL / SUMMARY） */
  responseVariants?: ReadonlyArray<OpenApiResponseVariant>
  /** 该接口常见业务错误码 */
  errors?: ReadonlyArray<OpenApiEndpointErrorDoc>
}

export interface OpenApiCategoryDoc {
  /** 分类唯一标识 */
  id: string
  /** 分类中文名 */
  name: string
  /** 分类英文副标题 */
  subtitle: string
  /** 分类简要说明 */
  description: string
  /** 分类下全部端点 */
  endpoints: ReadonlyArray<OpenApiEndpointDoc>
}

export type OpenApiGuideId = 'guide-quickstart' | 'guide-scopes' | 'guide-errors'

export interface OpenApiGuideItem {
  id: OpenApiGuideId
  title: string
  subtitle: string
}

export interface OpenApiDebugRequestInput {
  method: OpenApiHttpMethod
  pathTemplate: string
  /** 完整目标基址（仅用于生成代码或跨域调试）；空字符串表示发往当前同源相对路径 */
  baseUrl: string
  /** 用户输入的 OpenAPI Key */
  apiKey: string
  /** 路径参数值映射 */
  pathParams: Record<string, string>
  /** 查询参数值映射 */
  queryParams: Record<string, string>
  /** 可选自定义 X-Request-Id */
  requestId?: string
  /** 请求体 JSON 文本 */
  bodyText?: string
}

export interface OpenApiRateLimitSnapshot {
  limit: string | null
  remaining: string | null
  reset: string | null
  retryAfter: string | null
}

export interface OpenApiDebugResponse {
  /** 是否成功收到 HTTP 响应（false 表示网络断开/CORS/超时/取消） */
  ok: boolean
  /** 请求是否被用户手动取消 */
  aborted?: boolean
  /** 实际请求的 URL */
  requestUrl: string
  /** HTTP 状态码（网络错误时为 0） */
  status: number
  /** HTTP 状态文本 */
  statusText: string
  /** 请求耗时（毫秒） */
  durationMs: number
  /** 响应体字节大小 */
  sizeBytes: number
  /** 响应头列表 */
  headers: ReadonlyArray<{ name: string; value: string }>
  /** X-Request-Id 响应头 */
  requestId: string | null
  /** 限流响应头快照 */
  rateLimit: OpenApiRateLimitSnapshot
  /** 原始响应文本 */
  rawBody: string
  /** 格式化后的 JSON 文本（如果响应是合法 JSON） */
  formattedJson: string | null
  /** 网络/解析错误提示 */
  errorMessage: string | null
}
