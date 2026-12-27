import type {
  OpenApiCategoryDoc,
  OpenApiEndpointDoc,
  OpenApiGuideId,
} from '@/types/openapiDocs'
import { IDENTITY_AND_TENANT_CATEGORIES } from './identityAndTenant'
import { LLM_AND_APIKEY_CATEGORIES } from './llmAndApiKey'
import { USAGE_AND_BUDGET_CATEGORIES } from './usageAndBudget'
import { NOTIFICATION_AND_BILLING_CATEGORIES } from './notificationAndBilling'
import { OPENAPI_GUIDE_ITEMS } from './guides'

export {
  OPENAPI_ERROR_CATALOG,
  OPENAPI_GUIDE_ITEMS,
  TENANT_SCOPE_MODE_META,
  type OpenApiErrorCatalogEntry,
  type TenantScopeModeMeta,
} from './guides'

/** 全部开放平台接口分类（11 个领域分类，完整覆盖后端全部 60 个 OpenAPI 端点） */
export const OPENAPI_DOC_CATEGORIES: ReadonlyArray<OpenApiCategoryDoc> = [
  ...IDENTITY_AND_TENANT_CATEGORIES,
  ...LLM_AND_APIKEY_CATEGORIES,
  ...USAGE_AND_BUDGET_CATEGORIES,
  ...NOTIFICATION_AND_BILLING_CATEGORIES,
]

/** 扁平化的全部 60 个端点清单 */
export const OPENAPI_ALL_ENDPOINTS: ReadonlyArray<OpenApiEndpointDoc> =
  OPENAPI_DOC_CATEGORIES.flatMap((category) => category.endpoints)

const ENDPOINT_BY_ID = new Map<string, OpenApiEndpointDoc>(
  OPENAPI_ALL_ENDPOINTS.map((endpoint) => [endpoint.id, endpoint]),
)

const CATEGORY_BY_ID = new Map<string, OpenApiCategoryDoc>(
  OPENAPI_DOC_CATEGORIES.map((category) => [category.id, category]),
)

const GUIDE_ID_SET = new Set<string>(OPENAPI_GUIDE_ITEMS.map((guide) => guide.id))

export function isGuideDocId(id: string | undefined): id is OpenApiGuideId {
  return typeof id === 'string' && GUIDE_ID_SET.has(id)
}

export function findEndpointById(id: string | undefined): OpenApiEndpointDoc | null {
  if (!id) return null
  return ENDPOINT_BY_ID.get(id) ?? null
}

export function findCategoryById(id: string | undefined): OpenApiCategoryDoc | null {
  if (!id) return null
  return CATEGORY_BY_ID.get(id) ?? null
}

export interface OpenApiSearchResult {
  kind: 'guide' | 'endpoint'
  id: string
  title: string
  subtitle: string
  method?: OpenApiEndpointDoc['method']
  path?: string
  scope?: string
  categoryName: string
}

/** 按关键词模糊检索指南与全部 60 个接口（匹配标题、路径、HTTP 方法、Scope、分类名） */
export function searchOpenApiDocs(rawQuery: string): OpenApiSearchResult[] {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return []

  const results: OpenApiSearchResult[] = []

  for (const guide of OPENAPI_GUIDE_ITEMS) {
    const haystack = `${guide.title} ${guide.subtitle} 指南 鉴权 权限 错误码 限流`.toLowerCase()
    if (haystack.includes(query)) {
      results.push({
        kind: 'guide',
        id: guide.id,
        title: guide.title,
        subtitle: guide.subtitle,
        categoryName: '平台规范',
      })
    }
  }

  for (const category of OPENAPI_DOC_CATEGORIES) {
    for (const endpoint of category.endpoints) {
      const haystack = [
        endpoint.title,
        endpoint.summary,
        endpoint.method,
        endpoint.path,
        endpoint.scope,
        category.name,
        category.subtitle,
      ]
        .join(' ')
        .toLowerCase()
      if (haystack.includes(query)) {
        results.push({
          kind: 'endpoint',
          id: endpoint.id,
          title: endpoint.title,
          subtitle: endpoint.path,
          method: endpoint.method,
          path: endpoint.path,
          scope: endpoint.scope,
          categoryName: category.name,
        })
      }
    }
  }

  return results.slice(0, 24)
}
