export interface OpenApi3Schema {
  $ref?: string
  type?: string
  format?: string
  title?: string
  description?: string
  nullable?: boolean
  enum?: ReadonlyArray<unknown>
  default?: unknown
  example?: unknown
  required?: ReadonlyArray<string>
  properties?: Record<string, OpenApi3Schema>
  additionalProperties?: boolean | OpenApi3Schema
  items?: OpenApi3Schema
  oneOf?: ReadonlyArray<OpenApi3Schema>
  anyOf?: ReadonlyArray<OpenApi3Schema>
  allOf?: ReadonlyArray<OpenApi3Schema>
  minLength?: number
  maxLength?: number
  minimum?: number
  maximum?: number
  minItems?: number
  maxItems?: number
  pattern?: string
}

export interface OpenApi3Parameter {
  $ref?: string
  name?: string
  in?: 'path' | 'query' | 'header' | 'cookie' | string
  required?: boolean
  description?: string
  schema?: OpenApi3Schema
  example?: unknown
}

export interface OpenApi3MediaType {
  schema?: OpenApi3Schema
  example?: unknown
}

export interface OpenApi3RequestBody {
  required?: boolean
  description?: string
  content?: Record<string, OpenApi3MediaType>
}

export interface OpenApi3Response {
  description?: string
  content?: Record<string, OpenApi3MediaType>
}

export interface OpenApi3Operation {
  operationId?: string
  summary?: string
  description?: string
  tags?: ReadonlyArray<string>
  parameters?: ReadonlyArray<OpenApi3Parameter>
  requestBody?: OpenApi3RequestBody
  responses?: Record<string, OpenApi3Response>
  'x-verse-scope'?: string
  'x-verse-scope-group'?: string
  'x-verse-scope-label'?: string
  'x-verse-scope-write'?: boolean
  'x-verse-tenant-scope'?: string
  'x-verse-rate-bucket'?: string
  'x-verse-controller'?: string
}

export interface OpenApi3PathItem {
  parameters?: ReadonlyArray<OpenApi3Parameter>
  get?: OpenApi3Operation
  post?: OpenApi3Operation
  put?: OpenApi3Operation
  patch?: OpenApi3Operation
  delete?: OpenApi3Operation
}

export interface OpenApi3ScopeExt {
  code: string
  group: string
  label: string
  description: string
  write: boolean
}

export interface OpenApi3RateLimitsExt {
  readRpm: number
  writeRpm: number
  windowSeconds: number
}

export interface OpenApi3GatewayErrorExt {
  code: string
  message: string
  httpStatus: number
}

export interface OpenApi3Document {
  openapi: string
  info?: {
    title?: string
    version?: string
    description?: string
  }
  paths?: Record<string, OpenApi3PathItem>
  components?: {
    schemas?: Record<string, OpenApi3Schema>
    parameters?: Record<string, OpenApi3Parameter>
  }
  'x-verse-scopes'?: ReadonlyArray<OpenApi3ScopeExt>
  'x-verse-rate-limits'?: OpenApi3RateLimitsExt
  'x-verse-gateway-errors'?: ReadonlyArray<OpenApi3GatewayErrorExt>
}

export const OPENAPI_SPEC_ENDPOINT = '/api/v1/openapi-docs/spec'
const SPEC_TIMEOUT_MS = 10000

/**
 * 拉取后端实时生成的 OpenAPI 3.0 契约 JSON。
 * 不经过主站 JWT 拦截器（credentials: omit），即使未登录也能访问公开契约。
 */
export async function fetchOpenApiSpec(signal?: AbortSignal): Promise<OpenApi3Document> {
  const controller = new AbortController()
  const timeout = globalThis.setTimeout(() => controller.abort(), SPEC_TIMEOUT_MS)
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) {
      controller.abort()
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }

  try {
    const response = await fetch(OPENAPI_SPEC_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`OpenAPI 契约接口返回 HTTP ${response.status}`)
    }

    const payload = (await response.json()) as Partial<OpenApi3Document>
    if (!payload || typeof payload !== 'object' || !payload.paths || typeof payload.paths !== 'object') {
      throw new Error('OpenAPI 契约格式异常：缺少 paths 定义')
    }

    return payload as OpenApi3Document
  } finally {
    globalThis.clearTimeout(timeout)
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort)
    }
  }
}
