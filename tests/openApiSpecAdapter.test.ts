import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OpenApi3Document } from '../src/api/openapiSpec'
import { adaptOpenApi3Spec } from '../src/utils/openApiSpecAdapter'
import { useOpenApiDocsCatalog } from '../src/composables/useOpenApiDocsCatalog'

function buildSampleSpec(): OpenApi3Document {
  return {
    openapi: '3.0.1',
    info: { title: 'Verse OpenAPI', version: 'v1' },
    'x-verse-scopes': [
      { code: 'tenant:read', group: 'tenant', label: '租户与成员只读', description: '查询租户', write: false },
      { code: 'webhook:write', group: 'webhook', label: 'Webhook 管理', description: '管理事件回调', write: true },
    ],
    'x-verse-rate-limits': { readRpm: 180, writeRpm: 90, windowSeconds: 60 },
    'x-verse-gateway-errors': [
      { code: 'A002300', message: '缺少 OpenAPI 密钥', httpStatus: 401 },
      { code: 'A002399', message: '新增网关错误码', httpStatus: 418 },
    ],
    paths: {
      '/openapi/v1/tenants/{tenantId}': {
        get: {
          tags: ['租户管理'],
          summary: '查询指定租户详情',
          description: '查询指定租户详情。',
          'x-verse-scope': 'tenant:read',
          'x-verse-tenant-scope': 'PATH_TENANT',
          parameters: [
            { name: 'tenantId', in: 'path', required: true, schema: { type: 'integer', format: 'int64' } },
          ],
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ResultTenantDetail' },
                },
              },
            },
          },
        },
      },
      '/openapi/v1/tenants/{tenantId}/cost-status': {
        get: {
          tags: ['成本预算与预警'],
          summary: '查询租户成本水位',
          'x-verse-scope': 'budget:read',
          'x-verse-tenant-scope': 'PATH_TENANT',
          parameters: [
            { name: 'tenantId', in: 'path', required: true, schema: { type: 'integer', format: 'int64' } },
          ],
          responses: {
            '200': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ResultTenantCostStatus' },
                },
              },
            },
          },
        },
      },
      // 模拟后端未来新增的全新端点（前端静态目录中完全不存在）
      '/openapi/v1/tenants/{tenantId}/webhooks': {
        post: {
          tags: ['事件订阅 Webhook'],
          summary: '创建租户 Webhook 回调',
          description: '向指定租户注册事件回调地址，支持签名验签。',
          'x-verse-scope': 'webhook:write',
          'x-verse-tenant-scope': 'PATH_TENANT',
          parameters: [
            { name: 'tenantId', in: 'path', required: true, description: '租户 ID', schema: { type: 'integer', format: 'int64' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateWebhookReq' },
              },
            },
          },
          responses: {
            '201': {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ResultWebhookResp' },
                },
              },
            },
          },
        },
      },
      // 非 /openapi/v1/** 路径必须被前端适配器二次过滤
      '/api/v1/internal/secret': {
        get: { summary: '内部接口不应出现' },
      },
    },
    components: {
      schemas: {
        ResultTenantDetail: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            message: { type: 'string' },
            data: { $ref: '#/components/schemas/TenantDetailLive' },
            requestId: { type: 'string' },
          },
        },
        TenantDetailLive: {
          type: 'object',
          properties: {
            tenantId: { type: 'string', description: '租户业务 ID' },
            name: { type: 'string', description: '租户名称' },
            // 模拟后端新增的 DTO 字段
            dataRegion: { type: 'string', description: '租户数据驻留区域' },
          },
        },
        ResultTenantCostStatus: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            data: { $ref: '#/components/schemas/TenantCostPolymorphic' },
          },
        },
        TenantCostPolymorphic: {
          oneOf: [
            { $ref: '#/components/schemas/Full' },
            { $ref: '#/components/schemas/Summary' },
          ],
        },
        Full: {
          type: 'object',
          properties: {
            tenantId: { type: 'string', description: '租户 ID' },
            visibility: { type: 'string', description: 'FULL' },
          },
        },
        Summary: {
          type: 'object',
          properties: {
            tenantId: { type: 'string', description: '租户 ID' },
            visibility: { type: 'string', description: 'SUMMARY' },
            message: { type: 'string', description: '成员提示' },
          },
        },
        CreateWebhookReq: {
          type: 'object',
          required: ['targetUrl', 'events'],
          properties: {
            targetUrl: { type: 'string', maxLength: 256, description: '回调目标 URL' },
            events: { type: 'array', items: { type: 'string', enum: ['COST_ALERT', 'MEMBER_JOINED'] }, description: '订阅事件列表' },
            enabled: { type: 'boolean', description: '是否启用' },
          },
        },
        ResultWebhookResp: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            data: { $ref: '#/components/schemas/WebhookResp' },
          },
        },
        WebhookResp: {
          type: 'object',
          properties: {
            webhookId: { type: 'string', description: 'Webhook ID' },
            targetUrl: { type: 'string', description: '回调地址' },
          },
        },
      },
    },
  }
}

describe('OpenAPI 3.0 实时契约适配器', () => {
  it('自动发现后端新增端点、新 DTO 字段、oneOf 多态变体与扩展元数据，并忽略非开放平台路径', () => {
    const resolved = adaptOpenApi3Spec(buildSampleSpec())

    // 非 /openapi/v1/** 被过滤，保留 3 个开放端点
    expect(resolved.endpoints).toHaveLength(3)
    expect(resolved.endpoints.some((e) => e.path.startsWith('/api/v1/'))).toBe(false)

    // 已有端点保持稳定 slug 并自动吸收后端新增字段 dataRegion
    const getTenant = resolved.endpoints.find((e) => e.path === '/openapi/v1/tenants/{tenantId}')!
    expect(getTenant.id).toBe('get-tenant')
    expect(getTenant.responseFields?.some((f) => f.name === 'dataRegion' && f.description === '租户数据驻留区域')).toBe(true)

    // 多态 oneOf 自动拆分为管理员视图 (FULL) 与普通成员视图 (SUMMARY)
    const costStatus = resolved.endpoints.find((e) => e.path === '/openapi/v1/tenants/{tenantId}/cost-status')!
    expect(costStatus.responseDataKind).toBe('polymorphic')
    expect(costStatus.responseVariants).toHaveLength(2)
    expect(costStatus.responseVariants?.[0]?.key).toBe('full')
    expect(costStatus.responseVariants?.[1]?.key).toBe('summary')

    // 全新后端端点（前端从未硬编码）自动出现在新分类、带完整参数/请求体字段与自动合成的 JSON 示例
    const webhook = resolved.endpoints.find((e) => e.path === '/openapi/v1/tenants/{tenantId}/webhooks')!
    expect(webhook).toBeDefined()
    expect(webhook.method).toBe('POST')
    expect(webhook.successStatus).toBe(201)
    expect(webhook.scope).toBe('webhook:write')
    expect(webhook.tenantScope).toBe('PATH_TENANT')
    expect(webhook.title).toBe('创建租户 Webhook 回调')
    expect(webhook.pathParams?.[0]?.name).toBe('tenantId')
    expect(webhook.requestBodyFields?.map((f) => f.name)).toEqual(['targetUrl', 'events', 'enabled'])
    expect(webhook.requestBodyFields?.[0]?.required).toBe(true)
    expect(webhook.requestBodyExample).toEqual({
      targetUrl: 'https://api.example.com/v1',
      events: ['COST_ALERT'],
      enabled: true,
    })

    // 顶层动态限流、Scope 与新增网关错误码生效
    expect(resolved.rateLimits).toEqual({ readRpm: 180, writeRpm: 90, windowSeconds: 60 })
    expect(resolved.scopes).toHaveLength(2)
    expect(resolved.errors.some((e) => e.code === 'A002399' && e.httpStatus === 418)).toBe(true)
  })
})

describe('useOpenApiDocsCatalog 实时同步与降级', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('拉取成功时切换为 live 实时契约，拉取失败时平滑回退到 fallback 静态快照', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify(buildSampleSpec()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch

    const catalog = useOpenApiDocsCatalog()
    await catalog.syncFromBackend(true)
    expect(catalog.source.value).toBe('live')
    expect(catalog.endpoints.value).toHaveLength(3)
    expect(catalog.searchDocs('Webhook').some((r) => r.path === '/openapi/v1/tenants/{tenantId}/webhooks')).toBe(true)

    globalThis.fetch = vi.fn(async () => new Response('down', { status: 503 })) as unknown as typeof fetch
    await catalog.syncFromBackend(true)
    expect(catalog.source.value).toBe('fallback')
    expect(catalog.loadError.value).toContain('503')
  })
})
