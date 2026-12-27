import type {
  OpenApi3Document,
  OpenApi3Operation,
  OpenApi3Parameter,
  OpenApi3RateLimitsExt,
  OpenApi3Schema,
} from '@/api/openapiSpec'
import type {
  OpenApiCategoryDoc,
  OpenApiEndpointDoc,
  OpenApiHttpMethod,
  OpenApiParamDoc,
  OpenApiResponseVariant,
  OpenApiSchemaField,
  OpenApiTenantScopeMode,
} from '@/types/openapiDocs'
import type { OpenApiScopeItemDTO } from '@/types/openapiKey'
import { FALLBACK_OPENAPI_SCOPE_CATALOG } from '@/types/openapiKey'
import {
  OPENAPI_ALL_ENDPOINTS,
  OPENAPI_DOC_CATEGORIES,
  OPENAPI_ERROR_CATALOG,
  type OpenApiErrorCatalogEntry,
} from '@/data/openapiDocs'

export interface OpenApiResolvedCatalog {
  categories: ReadonlyArray<OpenApiCategoryDoc>
  endpoints: ReadonlyArray<OpenApiEndpointDoc>
  scopes: ReadonlyArray<OpenApiScopeItemDTO>
  rateLimits: OpenApi3RateLimitsExt
  errors: ReadonlyArray<OpenApiErrorCatalogEntry>
  specVersion: string
}

const DEFAULT_RATE_LIMITS: OpenApi3RateLimitsExt = {
  readRpm: 120,
  writeRpm: 60,
  windowSeconds: 60,
}

const HTTP_METHOD_ENTRIES: ReadonlyArray<readonly [keyof Pick<import('@/api/openapiSpec').OpenApi3PathItem, 'get' | 'post' | 'put' | 'patch' | 'delete'>, OpenApiHttpMethod]> = [
  ['get', 'GET'],
  ['post', 'POST'],
  ['put', 'PUT'],
  ['patch', 'PATCH'],
  ['delete', 'DELETE'],
]

const VALID_TENANT_SCOPE_MODES = new Set<OpenApiTenantScopeMode>([
  'KEY_SELF',
  'GLOBAL_CATALOG',
  'FILTERED_TENANT_LIST',
  'ACCOUNT_UNSCOPED',
  'PATH_TENANT',
])

const CATEGORY_ORDER: ReadonlyArray<{ id: string; name: string; subtitle: string; description: string }> =
  OPENAPI_DOC_CATEGORIES.map((c) => ({
    id: c.id,
    name: c.name,
    subtitle: c.subtitle,
    description: c.description,
  }))

const CURATED_BY_SIGNATURE = new Map<string, OpenApiEndpointDoc>(
  OPENAPI_ALL_ENDPOINTS.map((ep) => [`${ep.method} ${ep.path}`, ep]),
)

const CATEGORY_META_BY_NAME = new Map(CATEGORY_ORDER.map((c) => [c.name, c]))

/** 构造离线静态兜底目录快照 */
export function buildStaticFallbackCatalog(): OpenApiResolvedCatalog {
  return {
    categories: OPENAPI_DOC_CATEGORIES,
    endpoints: OPENAPI_ALL_ENDPOINTS,
    scopes: FALLBACK_OPENAPI_SCOPE_CATALOG.scopes,
    rateLimits: DEFAULT_RATE_LIMITS,
    errors: OPENAPI_ERROR_CATALOG,
    specVersion: 'v1 (static)',
  }
}

function refName(ref: string | undefined): string | null {
  if (!ref) return null
  const prefix = '#/components/schemas/'
  return ref.startsWith(prefix) ? ref.slice(prefix.length) : null
}

function resolveSchema(
  schema: OpenApi3Schema | undefined,
  schemas: Record<string, OpenApi3Schema>,
  visited = new Set<string>(),
): OpenApi3Schema | undefined {
  if (!schema) return undefined
  let current: OpenApi3Schema = schema

  if (current.$ref) {
    const name = refName(current.$ref)
    if (!name || visited.has(name)) {
      return { type: 'object', description: current.description || (name ? `循环引用 ${name}` : undefined) }
    }
    const target = schemas[name]
    if (!target) return current
    const nextVisited = new Set(visited)
    nextVisited.add(name)
    const resolvedTarget = resolveSchema(target, schemas, nextVisited)
    if (!resolvedTarget) return target
    current = {
      ...resolvedTarget,
      title: resolvedTarget.title || name,
      description: current.description || resolvedTarget.description,
      nullable: current.nullable ?? resolvedTarget.nullable,
    }
  }

  if (current.allOf?.length) {
    const mergedProps: Record<string, OpenApi3Schema> = {}
    const mergedReq = new Set<string>(current.required ?? [])
    let mergedDesc = current.description
    for (const part of current.allOf) {
      const resolvedPart = resolveSchema(part, schemas, visited)
      if (!resolvedPart) continue
      if (resolvedPart.properties) {
        Object.assign(mergedProps, resolvedPart.properties)
      }
      for (const req of resolvedPart.required ?? []) {
        mergedReq.add(req)
      }
      if (!mergedDesc && resolvedPart.description) {
        mergedDesc = resolvedPart.description
      }
    }
    if (Object.keys(mergedProps).length > 0) {
      return {
        ...current,
        type: 'object',
        description: mergedDesc,
        properties: { ...mergedProps, ...(current.properties ?? {}) },
        required: [...mergedReq],
      }
    }
    if (current.allOf.length === 1) {
      return resolveSchema(current.allOf[0], schemas, visited)
    }
  }

  return current
}

function formatSchemaType(schema: OpenApi3Schema | undefined, schemas: Record<string, OpenApi3Schema>): string {
  if (!schema) return 'unknown'
  const resolved = resolveSchema(schema, schemas)
  if (!resolved) return 'unknown'

  if (resolved.oneOf?.length) return 'oneOf'
  if (resolved.type === 'array') {
    const itemType = formatSchemaType(resolved.items, schemas)
    return `array<${itemType}>`
  }
  if (resolved.type === 'integer') {
    return resolved.format === 'int64' ? 'int64' : 'integer'
  }
  if (resolved.type === 'object') {
    if (resolved.additionalProperties && typeof resolved.additionalProperties === 'object') {
      return `object<string,${formatSchemaType(resolved.additionalProperties, schemas)}>`
    }
    return 'object'
  }
  return resolved.type || 'object'
}

function extractConstraints(schema: OpenApi3Schema | undefined): string | undefined {
  if (!schema) return undefined
  const parts: string[] = []
  if (schema.enum?.length) {
    parts.push(schema.enum.map(String).join(' | '))
  }
  if (schema.minLength !== undefined && schema.maxLength !== undefined) {
    parts.push(`${schema.minLength}..${schema.maxLength} 字符`)
  } else if (schema.maxLength !== undefined) {
    parts.push(`最多 ${schema.maxLength} 字符`)
  } else if (schema.minLength !== undefined) {
    parts.push(`至少 ${schema.minLength} 字符`)
  }
  if (schema.minimum !== undefined && schema.maximum !== undefined) {
    parts.push(`${schema.minimum}..${schema.maximum}`)
  } else if (schema.minimum !== undefined) {
    parts.push(`>= ${schema.minimum}`)
  } else if (schema.maximum !== undefined) {
    parts.push(`<= ${schema.maximum}`)
  }
  if (schema.pattern) {
    parts.push(`正则 ${schema.pattern}`)
  }
  if (schema.format === 'date-time') {
    parts.push('ISO-8601 时间')
  }
  return parts.length ? parts.join('，') : undefined
}

function schemaToFields(
  schema: OpenApi3Schema | undefined,
  schemas: Record<string, OpenApi3Schema>,
  visited = new Set<string>(),
  depth = 0,
): OpenApiSchemaField[] {
  if (!schema || depth > 5) return []
  const resolved = resolveSchema(schema, schemas, visited)
  if (!resolved) return []

  if (resolved.type === 'array' && resolved.items) {
    return schemaToFields(resolved.items, schemas, visited, depth)
  }

  const properties = resolved.properties
  if (!properties) return []

  const requiredSet = new Set<string>(resolved.required ?? [])
  const fields: OpenApiSchemaField[] = []

  for (const [name, rawProp] of Object.entries(properties)) {
    const propRef = refName(rawProp.$ref)
    const nextVisited = new Set(visited)
    if (propRef) nextVisited.add(propRef)

    const prop = resolveSchema(rawProp, schemas, visited)
    const fieldType = formatSchemaType(rawProp, schemas)
    const constraints = extractConstraints(prop)

    let children: OpenApiSchemaField[] | undefined
    if (prop && depth < 5) {
      if (prop.properties && Object.keys(prop.properties).length > 0) {
        children = schemaToFields(prop, schemas, nextVisited, depth + 1)
      } else if (prop.type === 'array' && prop.items) {
        const itemRef = refName(prop.items.$ref)
        const itemVisited = new Set(nextVisited)
        if (itemRef) itemVisited.add(itemRef)
        const itemResolved = resolveSchema(prop.items, schemas, nextVisited)
        if (itemResolved?.properties && Object.keys(itemResolved.properties).length > 0) {
          children = schemaToFields(itemResolved, schemas, itemVisited, depth + 1)
        }
      } else if (prop.additionalProperties && typeof prop.additionalProperties === 'object') {
        const valResolved = resolveSchema(prop.additionalProperties, schemas, nextVisited)
        if (valResolved?.properties && Object.keys(valResolved.properties).length > 0) {
          children = schemaToFields(valResolved, schemas, nextVisited, depth + 1)
        }
      }
    }

    fields.push({
      name,
      type: fieldType,
      required: requiredSet.has(name),
      nullable: prop?.nullable === true ? true : undefined,
      constraints,
      description: prop?.description?.trim() || `${name} 字段`,
      children: children?.length ? children : undefined,
    })
  }

  return fields
}

function synthesizeExample(
  schema: OpenApi3Schema | undefined,
  schemas: Record<string, OpenApi3Schema>,
  fieldName = '',
  visited = new Set<string>(),
  depth = 0,
): unknown {
  if (!schema || depth > 4) return null
  const rName = refName(schema.$ref)
  if (rName && visited.has(rName)) return {}
  const nextVisited = new Set(visited)
  if (rName) nextVisited.add(rName)

  const resolved = resolveSchema(schema, schemas, visited)
  if (!resolved) return null

  if (resolved.example !== undefined) return resolved.example
  if (resolved.default !== undefined) return resolved.default
  if (resolved.enum?.length) return resolved.enum[0]
  if (resolved.oneOf?.length) {
    return synthesizeExample(resolved.oneOf[0], schemas, fieldName, nextVisited, depth + 1)
  }

  if (resolved.type === 'boolean') return true
  if (resolved.type === 'integer') {
    if (resolved.minimum !== undefined) return Math.max(1, resolved.minimum)
    return 1
  }
  if (resolved.type === 'number') {
    if (resolved.minimum !== undefined) return resolved.minimum
    return 100
  }
  if (resolved.type === 'string') {
    const lower = fieldName.toLowerCase()
    if (resolved.format === 'date-time' || lower.endsWith('at')) return '2027-01-01T00:00:00+08:00'
    if (lower.includes('version')) return '0'
    if (lower.includes('fen')) return '10000'
    if (lower.endsWith('id')) return '2001'
    if (lower.includes('url')) return 'https://api.example.com/v1'
    return 'example'
  }
  if (resolved.type === 'array') {
    const itemExample = synthesizeExample(resolved.items, schemas, fieldName, nextVisited, depth + 1)
    return itemExample === null ? [] : [itemExample]
  }
  if (resolved.properties) {
    const obj: Record<string, unknown> = {}
    for (const [key, propSchema] of Object.entries(resolved.properties)) {
      obj[key] = synthesizeExample(propSchema, schemas, key, nextVisited, depth + 1)
    }
    return obj
  }
  return {}
}

/** 递归合并静态精修字段文案与后端实时字段树：保留新字段、优先使用后端实时字段集合与类型 */
function mergeSchemaFields(
  liveFields: ReadonlyArray<OpenApiSchemaField>,
  curatedFields: ReadonlyArray<OpenApiSchemaField> | undefined,
): ReadonlyArray<OpenApiSchemaField> {
  if (!curatedFields?.length) return liveFields
  const curatedMap = new Map(curatedFields.map((f) => [f.name, f]))
  return liveFields.map((live) => {
    const curated = curatedMap.get(live.name)
    if (!curated) return live
    const useCuratedDesc = !live.description || live.description === `${live.name} 字段`
    return {
      ...live,
      nullable: live.nullable ?? curated.nullable,
      constraints: live.constraints || curated.constraints,
      description: useCuratedDesc ? curated.description : live.description,
      children: live.children?.length
        ? mergeSchemaFields(live.children, curated.children)
        : curated.children,
    }
  })
}

function buildFallbackSlug(method: OpenApiHttpMethod, path: string): string {
  const cleaned = path
    .replace(/^\/openapi\/v1\//, '')
    .replace(/\{([^}]+)\}/g, '$1')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `${method.toLowerCase()}-${cleaned || 'endpoint'}`
}

function normalizeTenantScope(raw: string | undefined, path: string): OpenApiTenantScopeMode {
  if (raw && VALID_TENANT_SCOPE_MODES.has(raw as OpenApiTenantScopeMode)) {
    return raw as OpenApiTenantScopeMode
  }
  return path.includes('{tenantId}') ? 'PATH_TENANT' : 'ACCOUNT_UNSCOPED'
}

function inferRoleRequirement(scope: string, tenantScope: OpenApiTenantScopeMode): string {
  if (tenantScope === 'KEY_SELF') return '任意有效密钥（含租户受限密钥）'
  if (tenantScope === 'GLOBAL_CATALOG') return `任意具备 ${scope} 的有效密钥`
  if (tenantScope === 'ACCOUNT_UNSCOPED') return '账号级（禁止租户白名单受限密钥访问）'
  if (scope.endsWith(':write')) return '租户管理员或资源归属者（按服务端实时权限校验）'
  return '任意有效租户成员（按角色自动裁剪）'
}

function resolveParameter(
  raw: OpenApi3Parameter,
  doc: OpenApi3Document,
): OpenApi3Parameter {
  if (raw.$ref?.startsWith('#/components/parameters/')) {
    const key = raw.$ref.slice('#/components/parameters/'.length)
    return doc.components?.parameters?.[key] ?? raw
  }
  return raw
}

function adaptParameters(
  rawParams: ReadonlyArray<OpenApi3Parameter>,
  doc: OpenApi3Document,
  schemas: Record<string, OpenApi3Schema>,
  curated?: OpenApiEndpointDoc,
): { pathParams: OpenApiParamDoc[]; queryParams: OpenApiParamDoc[] } {
  const curatedPathMap = new Map((curated?.pathParams ?? []).map((p) => [p.name, p]))
  const curatedQueryMap = new Map((curated?.queryParams ?? []).map((p) => [p.name, p]))

  const pathParams: OpenApiParamDoc[] = []
  const queryParams: OpenApiParamDoc[] = []

  for (const item of rawParams) {
    const param = resolveParameter(item, doc)
    if (!param.name || (param.in !== 'path' && param.in !== 'query')) continue
    const resolved = resolveSchema(param.schema, schemas)
    const curatedParam = param.in === 'path' ? curatedPathMap.get(param.name) : curatedQueryMap.get(param.name)

    const adapted: OpenApiParamDoc = {
      name: param.name,
      type: formatSchemaType(param.schema, schemas),
      required: param.in === 'path' ? true : Boolean(param.required),
      defaultValue: resolved?.default !== undefined ? String(resolved.default) : curatedParam?.defaultValue,
      enumValues: resolved?.enum?.length
        ? resolved.enum.map(String)
        : curatedParam?.enumValues,
      constraints: extractConstraints(resolved) || curatedParam?.constraints,
      example: param.example !== undefined
        ? String(param.example)
        : resolved?.example !== undefined
          ? String(resolved.example)
          : curatedParam?.example,
      description: param.description?.trim() || curatedParam?.description || `${param.name} 参数`,
    }

    if (param.in === 'path') {
      pathParams.push(adapted)
    } else {
      queryParams.push(adapted)
    }
  }

  return { pathParams, queryParams }
}

function pickSuccessResponse(operation: OpenApi3Operation): { status: number; schema?: OpenApi3Schema } {
  const responses = operation.responses ?? {}
  for (const code of ['201', '200', '202', '204']) {
    const resp = responses[code]
    if (!resp) continue
    const media = resp.content?.['application/json'] ?? Object.values(resp.content ?? {})[0]
    return { status: Number(code), schema: media?.schema }
  }
  const first2xx = Object.entries(responses).find(([code]) => code.startsWith('2'))
  if (first2xx) {
    const media = first2xx[1].content?.['application/json'] ?? Object.values(first2xx[1].content ?? {})[0]
    return { status: Number(first2xx[0]) || 200, schema: media?.schema }
  }
  return { status: 200 }
}

function unwrapResultDataSchema(
  envelopeSchema: OpenApi3Schema | undefined,
  schemas: Record<string, OpenApi3Schema>,
): OpenApi3Schema | undefined {
  if (!envelopeSchema) return undefined
  const resolved = resolveSchema(envelopeSchema, schemas)
  if (!resolved?.properties) return resolved
  const hasResultEnvelope = 'code' in resolved.properties && 'data' in resolved.properties
  return hasResultEnvelope ? resolved.properties.data : resolved
}

function labelPolymorphicVariant(schema: OpenApi3Schema, idx: number): string {
  const name = refName(schema.$ref) || schema.title || `Variant${idx + 1}`
  if (/full/i.test(name)) return '管理员视图 (FULL)'
  if (/summary/i.test(name)) return '普通成员视图 (SUMMARY)'
  return name
}

function adaptResponseData(
  dataSchema: OpenApi3Schema | undefined,
  schemas: Record<string, OpenApi3Schema>,
  curated?: OpenApiEndpointDoc,
): Pick<
  OpenApiEndpointDoc,
  'responseDataKind' | 'responseFields' | 'responseExampleData' | 'responseVariants'
> {
  const resolved = resolveSchema(dataSchema, schemas)
  if (!resolved) {
    return {
      responseDataKind: curated?.responseDataKind ?? 'object',
      responseFields: curated?.responseFields,
      responseExampleData: curated?.responseExampleData,
      responseVariants: curated?.responseVariants,
    }
  }

  // 多态 oneOf 响应（例如 Java 21 sealed interface：Full / Summary）
  if (resolved.oneOf && resolved.oneOf.length > 1) {
    const variants: OpenApiResponseVariant[] = resolved.oneOf.map((branch, idx) => {
      const label = labelPolymorphicVariant(branch, idx)
      const key = /full/i.test(label) ? 'full' : /summary/i.test(label) ? 'summary' : `variant-${idx + 1}`
      const curatedVariant = curated?.responseVariants?.find((v) => v.key === key)
      const liveFields = schemaToFields(branch, schemas)
      return {
        key,
        label: curatedVariant?.label || label,
        description: resolveSchema(branch, schemas)?.description || curatedVariant?.description,
        fields: mergeSchemaFields(liveFields, curatedVariant?.fields),
        exampleData: curatedVariant?.exampleData ?? synthesizeExample(branch, schemas),
      }
    })
    return {
      responseDataKind: 'polymorphic',
      responseVariants: variants,
    }
  }

  if (resolved.type === 'array') {
    const liveFields = schemaToFields(resolved.items, schemas)
    return {
      responseDataKind: 'array',
      responseFields: mergeSchemaFields(liveFields, curated?.responseFields),
      responseExampleData: curated?.responseExampleData ?? synthesizeExample(resolved, schemas),
    }
  }

  const propKeys = Object.keys(resolved.properties ?? {})
  let kind: OpenApiEndpointDoc['responseDataKind'] = 'object'
  if (propKeys.includes('items') && propKeys.includes('totalPages') && propKeys.includes('page')) {
    kind = 'page'
  } else if (propKeys.includes('items') && propKeys.includes('nextCursor') && propKeys.includes('hasMore')) {
    kind = 'cursor-page'
  }

  const liveFields = schemaToFields(resolved, schemas)
  return {
    responseDataKind: kind,
    responseFields: mergeSchemaFields(liveFields, curated?.responseFields),
    responseExampleData: curated?.responseExampleData ?? synthesizeExample(resolved, schemas),
  }
}

function resolveCategoryIdentity(
  tagName: string,
  curated?: OpenApiEndpointDoc,
): { id: string; name: string; subtitle: string; description: string } {
  if (curated) {
    const matched = CATEGORY_ORDER.find((c) => c.id === curated.categoryId)
    if (matched) return matched
  }
  const byName = CATEGORY_META_BY_NAME.get(tagName)
  if (byName) return byName

  const slug = tagName
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'custom'
  return {
    id: `cat-${slug}`,
    name: tagName,
    subtitle: 'OpenAPI',
    description: `${tagName} 相关开放平台接口（由后端实时契约自动发现）。`,
  }
}

function mergeErrorCatalog(doc: OpenApi3Document): ReadonlyArray<OpenApiErrorCatalogEntry> {
  const liveGateway = doc['x-verse-gateway-errors']
  if (!liveGateway?.length) return OPENAPI_ERROR_CATALOG

  const liveGatewayMap = new Map(liveGateway.map((e) => [e.code, e]))
  const updated = OPENAPI_ERROR_CATALOG.map((entry) => {
    const live = liveGatewayMap.get(entry.code)
    if (!live) return entry
    liveGatewayMap.delete(entry.code)
    return {
      ...entry,
      httpStatus: live.httpStatus,
      description: live.message || entry.description,
    }
  })

  for (const extra of liveGatewayMap.values()) {
    updated.push({
      domain: '网关与协议',
      httpStatus: extra.httpStatus,
      code: extra.code,
      description: extra.message,
    })
  }
  return updated
}

/**
 * 将后端实时返回的 OpenAPI 3.0 JSON 转换为文档站统一的数据目录模型。
 *
 * - 端点列表、路径、方法、Scope、参数、字段树均以服务端实时 Spec 为唯一权威来源；
 * - 已有端点叠加本地精修中文说明/业务约束/错误码表；
 * - 后端新增加的任意端点与 DTO 字段无需改动前端即可自动展示、调试与生成五语言代码。
 */
export function adaptOpenApi3Spec(doc: OpenApi3Document): OpenApiResolvedCatalog {
  const schemas = doc.components?.schemas ?? {}
  const paths = doc.paths ?? {}

  const categoryBuckets = new Map<
    string,
    { meta: { id: string; name: string; subtitle: string; description: string }; endpoints: OpenApiEndpointDoc[] }
  >()

  let autoIndex = 1
  const usedIds = new Set<string>()

  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem || !path.startsWith('/openapi/v1/')) continue
    const sharedParams = pathItem.parameters ?? []

    for (const [methodKey, method] of HTTP_METHOD_ENTRIES) {
      const operation = pathItem[methodKey]
      if (!operation) continue

      const signature = `${method} ${path}`
      const curated = CURATED_BY_SIGNATURE.get(signature)

      let id = curated?.id || buildFallbackSlug(method, path)
      while (usedIds.has(id)) {
        id = `${id}-${autoIndex}`
      }
      usedIds.add(id)

      const tagName = operation.tags?.[0]?.trim() || '其他接口'
      const categoryMeta = resolveCategoryIdentity(tagName, curated)

      const scope = operation['x-verse-scope'] || curated?.scope || 'identity:read'
      const tenantScope = normalizeTenantScope(operation['x-verse-tenant-scope'] || curated?.tenantScope, path)

      const allRawParams = [...sharedParams, ...(operation.parameters ?? [])]
      const { pathParams, queryParams } = adaptParameters(allRawParams, doc, schemas, curated)

      const reqMedia = operation.requestBody?.content?.['application/json']
        ?? Object.values(operation.requestBody?.content ?? {})[0]
      const liveReqFields = reqMedia?.schema ? schemaToFields(reqMedia.schema, schemas) : []
      const mergedReqFields = liveReqFields.length
        ? mergeSchemaFields(liveReqFields, curated?.requestBodyFields)
        : curated?.requestBodyFields

      let requestBodyExample = curated?.requestBodyExample
      if (!requestBodyExample && reqMedia?.schema) {
        const synthesized = synthesizeExample(reqMedia.schema, schemas)
        if (synthesized && typeof synthesized === 'object' && !Array.isArray(synthesized)) {
          requestBodyExample = synthesized as Record<string, unknown>
        }
      }

      const { status: successStatus, schema: responseEnvelopeSchema } = pickSuccessResponse(operation)
      const dataSchema = unwrapResultDataSchema(responseEnvelopeSchema, schemas)
      const adaptedResp = adaptResponseData(dataSchema, schemas, curated)

      const title = curated?.title || operation.summary?.trim() || `${method} ${path}`
      const summary = curated?.summary || operation.description?.trim() || operation.summary?.trim() || title

      const endpointDoc: OpenApiEndpointDoc = {
        id,
        categoryId: categoryMeta.id,
        index: curated?.index ?? 1000 + autoIndex,
        method,
        path,
        title,
        summary,
        scope,
        tenantScope,
        roleRequirement: curated?.roleRequirement || inferRoleRequirement(scope, tenantScope),
        planRequirement: curated?.planRequirement,
        successStatus,
        specialHeaders: curated?.specialHeaders,
        notes: curated?.notes,
        pathParams: pathParams.length ? pathParams : undefined,
        queryParams: queryParams.length ? queryParams : undefined,
        requestBodyOptional: operation.requestBody ? operation.requestBody.required === false : curated?.requestBodyOptional,
        requestBodyDescription: operation.requestBody?.description || curated?.requestBodyDescription,
        requestBodyFields: mergedReqFields?.length ? mergedReqFields : undefined,
        requestBodyExample,
        ...adaptedResp,
        errors: curated?.errors,
      }

      let bucket = categoryBuckets.get(categoryMeta.id)
      if (!bucket) {
        bucket = { meta: categoryMeta, endpoints: [] }
        categoryBuckets.set(categoryMeta.id, bucket)
      }
      bucket.endpoints.push(endpointDoc)
      autoIndex++
    }
  }

  // 按预设领域顺序排列已知分类，新增自定义分类顺延排在后方；分类内按 index 升序稳定排序
  const orderedIds = CATEGORY_ORDER.map((c) => c.id)
  const sortedCategories: OpenApiCategoryDoc[] = [...categoryBuckets.values()]
    .sort((a, b) => {
      const ia = orderedIds.indexOf(a.meta.id)
      const ib = orderedIds.indexOf(b.meta.id)
      if (ia !== -1 && ib !== -1) return ia - ib
      if (ia !== -1) return -1
      if (ib !== -1) return 1
      return a.meta.name.localeCompare(b.meta.name, 'zh-CN')
    })
    .map((bucket) => ({
      id: bucket.meta.id,
      name: bucket.meta.name,
      subtitle: bucket.meta.subtitle,
      description: bucket.meta.description,
      endpoints: [...bucket.endpoints].sort((a, b) => a.index - b.index || a.path.localeCompare(b.path)),
    }))

  // 统一重排连续展示序号 1..N
  let seq = 1
  const normalizedCategories = sortedCategories.map((cat) => ({
    ...cat,
    endpoints: cat.endpoints.map((ep) => ({ ...ep, index: seq++ })),
  }))

  const endpoints = normalizedCategories.flatMap((cat) => cat.endpoints)
  const scopes = doc['x-verse-scopes']?.length
    ? doc['x-verse-scopes']
    : FALLBACK_OPENAPI_SCOPE_CATALOG.scopes
  const rateLimits = doc['x-verse-rate-limits'] ?? DEFAULT_RATE_LIMITS

  return {
    categories: normalizedCategories,
    endpoints,
    scopes,
    rateLimits,
    errors: mergeErrorCatalog(doc),
    specVersion: doc.info?.version || 'v1',
  }
}
