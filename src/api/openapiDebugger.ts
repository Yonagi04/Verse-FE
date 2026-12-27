import type {
  OpenApiDebugRequestInput,
  OpenApiDebugResponse,
  OpenApiHttpMethod,
} from '@/types/openapiDocs'

export const OPENAPI_KEY_PATTERN = /^vok_[0-9a-f]{64}$/
export const OPENAPI_REQUEST_ID_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/

const DEFAULT_TIMEOUT_MS = 30000

/** 规范化 Base URL（去除尾部斜杠） */
export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '')
}

/** 将路径模板与路径参数、查询参数组装为相对路径（如 /openapi/v1/tenants/2001?page=1） */
export function buildOpenApiRelativeUrl(
  pathTemplate: string,
  pathParams: Record<string, string>,
  queryParams: Record<string, string>,
): string {
  const resolvedPath = pathTemplate.replace(/\{([^}]+)\}/g, (match, key: string) => {
    const rawValue = pathParams[key]?.trim()
    return rawValue ? encodeURIComponent(rawValue) : match
  })

  const searchParams = new URLSearchParams()
  for (const [key, rawValue] of Object.entries(queryParams)) {
    const trimmed = rawValue.trim()
    if (!trimmed) continue
    searchParams.append(key, trimmed)
  }

  const queryString = searchParams.toString()
  return queryString ? `${resolvedPath}?${queryString}` : resolvedPath
}

/** 判断 HTTP 方法是否允许携带请求体 */
export function methodSupportsBody(method: OpenApiHttpMethod): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH'
}

/** 校验当前路径模板中是否有未填写的必填路径参数 */
export function findMissingPathParams(
  pathTemplate: string,
  pathParams: Record<string, string>,
): string[] {
  const missing: string[] = []
  const matches = pathTemplate.matchAll(/\{([^}]+)\}/g)
  for (const match of matches) {
    const name = match[1]
    if (name && !pathParams[name]?.trim()) {
      missing.push(name)
    }
  }
  return missing
}

/**
 * 执行隔离的 OpenAPI 调试请求：
 * - 不经过主站 src/api/request.ts 拦截器，绝不读取/清理主站 JWT，也不在 401 时触发跳转；
 * - 完整保留真实 HTTP 状态码、响应头（X-Request-Id / X-RateLimit-*）与 Result 信封。
 */
export async function sendOpenApiDebugRequest(
  input: OpenApiDebugRequestInput,
  signal?: AbortSignal,
): Promise<OpenApiDebugResponse> {
  const relativeUrl = buildOpenApiRelativeUrl(
    input.pathTemplate,
    input.pathParams,
    input.queryParams,
  )
  const normalizedBase = normalizeBaseUrl(input.baseUrl)
  const targetUrl = normalizedBase ? `${normalizedBase}${relativeUrl}` : relativeUrl

  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  const trimmedKey = input.apiKey.trim()
  if (trimmedKey) {
    headers.Authorization = `Bearer ${trimmedKey}`
  }

  const trimmedRequestId = input.requestId?.trim()
  if (trimmedRequestId) {
    headers['X-Request-Id'] = trimmedRequestId
  }

  let body: string | undefined
  if (methodSupportsBody(input.method)) {
    const trimmedBody = input.bodyText?.trim()
    if (trimmedBody) {
      headers['Content-Type'] = 'application/json'
      body = trimmedBody
    }
  }

  const controller = new AbortController()
  let timedOut = false
  const timeoutHandle = globalThis.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, DEFAULT_TIMEOUT_MS)

  const handleExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) {
      controller.abort()
    } else {
      signal.addEventListener('abort', handleExternalAbort, { once: true })
    }
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()

  try {
    const response = await fetch(targetUrl, {
      method: input.method,
      headers,
      body,
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
    })

    const rawBody = await response.text()
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const durationMs = Math.max(0, Math.round(endedAt - startedAt))
    const sizeBytes = new TextEncoder().encode(rawBody).length

    const headerList: Array<{ name: string; value: string }> = []
    response.headers.forEach((value, name) => {
      headerList.push({ name, value })
    })
    headerList.sort((a, b) => a.name.localeCompare(b.name))

    let formattedJson: string | null = null
    if (rawBody.trim()) {
      try {
        formattedJson = JSON.stringify(JSON.parse(rawBody), null, 2)
      } catch {
        formattedJson = null
      }
    }

    return {
      ok: true,
      requestUrl: targetUrl,
      status: response.status,
      statusText: response.statusText || '',
      durationMs,
      sizeBytes,
      headers: headerList,
      requestId: response.headers.get('x-request-id'),
      rateLimit: {
        limit: response.headers.get('x-ratelimit-limit'),
        remaining: response.headers.get('x-ratelimit-remaining'),
        reset: response.headers.get('x-ratelimit-reset'),
        retryAfter: response.headers.get('retry-after'),
      },
      rawBody,
      formattedJson,
      errorMessage: null,
    }
  } catch (err) {
    const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const durationMs = Math.max(0, Math.round(endedAt - startedAt))
    const isAbort = err instanceof Error && err.name === 'AbortError'

    let errorMessage: string
    if (isAbort && timedOut) {
      errorMessage = `请求超时（>${DEFAULT_TIMEOUT_MS / 1000} 秒），请检查后端服务状态或网络连通性。`
    } else if (isAbort) {
      errorMessage = '请求已取消。'
    } else if (normalizedBase) {
      errorMessage = '请求发送失败，可能是目标地址不可达或未开放浏览器 CORS 跨域头（留空 Base URL 可通过同源代理调试）。'
    } else {
      errorMessage = '请求发送失败，请确认 Verse 后端服务已启动且网络连接正常。'
    }

    return {
      ok: false,
      aborted: isAbort && !timedOut,
      requestUrl: targetUrl,
      status: 0,
      statusText: '',
      durationMs,
      sizeBytes: 0,
      headers: [],
      requestId: null,
      rateLimit: { limit: null, remaining: null, reset: null, retryAfter: null },
      rawBody: '',
      formattedJson: null,
      errorMessage,
    }
  } finally {
    globalThis.clearTimeout(timeoutHandle)
    if (signal) {
      signal.removeEventListener('abort', handleExternalAbort)
    }
  }
}
