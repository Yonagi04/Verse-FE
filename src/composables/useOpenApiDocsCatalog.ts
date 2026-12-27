import { computed, ref } from 'vue'
import { fetchOpenApiSpec } from '@/api/openapiSpec'
import {
  adaptOpenApi3Spec,
  buildStaticFallbackCatalog,
  type OpenApiResolvedCatalog,
} from '@/utils/openApiSpecAdapter'
import { OPENAPI_GUIDE_ITEMS, type OpenApiSearchResult } from '@/data/openapiDocs'
import type { OpenApiCategoryDoc, OpenApiEndpointDoc } from '@/types/openapiDocs'

export type OpenApiCatalogSource = 'live' | 'fallback'

const catalog = ref<OpenApiResolvedCatalog>(buildStaticFallbackCatalog())
const source = ref<OpenApiCatalogSource>('fallback')
const loading = ref(false)
const loadError = ref<string | null>(null)
const lastSyncedAt = ref<string | null>(null)

let inflightRequest: Promise<void> | null = null

export function useOpenApiDocsCatalog() {
  const categories = computed(() => catalog.value.categories)
  const endpoints = computed(() => catalog.value.endpoints)
  const scopes = computed(() => catalog.value.scopes)
  const rateLimits = computed(() => catalog.value.rateLimits)
  const errors = computed(() => catalog.value.errors)

  const endpointById = computed(() => {
    const map = new Map<string, OpenApiEndpointDoc>()
    for (const ep of endpoints.value) {
      map.set(ep.id, ep)
    }
    return map
  })

  const categoryById = computed(() => {
    const map = new Map<string, OpenApiCategoryDoc>()
    for (const cat of categories.value) {
      map.set(cat.id, cat)
    }
    return map
  })

  function findEndpoint(id: string | undefined): OpenApiEndpointDoc | null {
    if (!id) return null
    return endpointById.value.get(id) ?? null
  }

  function findCategory(id: string | undefined): OpenApiCategoryDoc | null {
    if (!id) return null
    return categoryById.value.get(id) ?? null
  }

  function searchDocs(rawQuery: string): OpenApiSearchResult[] {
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

    for (const category of categories.value) {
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

  async function syncFromBackend(force = false): Promise<void> {
    if (inflightRequest && !force) {
      return inflightRequest
    }
    loading.value = true
    loadError.value = null

    const run = (async () => {
      try {
        const doc = await fetchOpenApiSpec()
        const adapted = adaptOpenApi3Spec(doc)
        if (adapted.endpoints.length > 0) {
          catalog.value = adapted
          source.value = 'live'
          lastSyncedAt.value = new Date().toISOString()
        } else {
          source.value = 'fallback'
          loadError.value = '服务端契约未返回任何开放平台端点，已使用内置快照'
        }
      } catch (err) {
        source.value = 'fallback'
        loadError.value = err instanceof Error ? err.message : '无法连接后端实时契约接口'
      } finally {
        loading.value = false
        inflightRequest = null
      }
    })()

    inflightRequest = run
    return run
  }

  return {
    categories,
    endpoints,
    scopes,
    rateLimits,
    errors,
    source,
    loading,
    loadError,
    lastSyncedAt,
    findEndpoint,
    findCategory,
    searchDocs,
    syncFromBackend,
  }
}
