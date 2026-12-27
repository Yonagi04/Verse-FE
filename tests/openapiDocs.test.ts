import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, reactive, ssrContextKey, type App } from 'vue'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers'
import {
  buildOpenApiRelativeUrl,
  findMissingPathParams,
  OPENAPI_KEY_PATTERN,
  sendOpenApiDebugRequest,
} from '../src/api/openapiDebugger'
import {
  generateOpenApiCodeSnippet,
  OPENAPI_CODE_LANGUAGES,
  OPENAPI_KEY_PLACEHOLDER,
} from '../src/utils/openapiCodeGen'
import {
  findEndpointById,
  OPENAPI_ALL_ENDPOINTS,
  OPENAPI_DOC_CATEGORIES,
  OPENAPI_ERROR_CATALOG,
  searchOpenApiDocs,
} from '../src/data/openapiDocs'
import { FALLBACK_OPENAPI_SCOPE_CATALOG } from '../src/types/openapiKey'
import DocsTryItPanel from '../src/views/openapi-docs/components/DocsTryItPanel.vue'

const mocks = vi.hoisted(() => ({
  message: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}))

vi.mock('ant-design-vue', () => ({
  message: mocks.message,
}))

vi.mock('@ant-design/icons-vue', () => {
  const icon = { render: () => null }
  return {
    CheckCircleOutlined: icon,
    CheckOutlined: icon,
    ClearOutlined: icon,
    CodeOutlined: icon,
    CopyOutlined: icon,
    ExclamationCircleOutlined: icon,
    KeyOutlined: icon,
    SendOutlined: icon,
    SettingOutlined: icon,
    StopOutlined: icon,
    ThunderboltOutlined: icon,
    UndoOutlined: icon,
  }
})

vi.mock('@/views/openapi-docs/components/DocsCodeBlock.vue', () => ({
  default: defineComponent({
    name: 'DocsCodeBlock',
    props: { code: String, language: String, title: String },
    setup(props) {
      return () => h('docs-code-block', { language: props.language, title: props.title }, [
        props.title ? h('span', props.title) : null,
        h('pre', props.code ?? ''),
      ])
    },
  }),
}))

interface HostNode {
  type: string
  text: string
  props: Record<string, unknown>
  children: HostNode[]
  parent: HostNode | null
  checked?: boolean
  value?: string
  addEventListener: (...args: unknown[]) => void
  removeEventListener: (...args: unknown[]) => void
}

const createNode = (type: string, text = ''): HostNode => ({
  type,
  text,
  props: {},
  children: [],
  parent: null,
  addEventListener: () => {},
  removeEventListener: () => {},
})

const renderer = createRenderer<HostNode, HostNode>({
  createElement: (type) => createNode(type),
  createText: (text) => createNode('text', text),
  createComment: (text) => createNode('comment', text),
  setText: (target, text) => {
    target.text = text
  },
  setElementText: (target, text) => {
    target.text = text
    target.children = []
  },
  parentNode: (target) => target.parent,
  nextSibling: (target) => target.parent?.children[target.parent.children.indexOf(target) + 1] ?? null,
  patchProp: (target, key, _old, value) => {
    target.props[key] = value
  },
  insert(target, parent, anchor = null) {
    if (target.parent) {
      target.parent.children.splice(target.parent.children.indexOf(target), 1)
    }
    target.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, target)
  },
  remove(target) {
    if (target.parent) {
      target.parent.children.splice(target.parent.children.indexOf(target), 1)
    }
    target.parent = null
  },
})

function attachTemplate(component: { render?: unknown }, relativePath: string, id: string) {
  const filename = new URL(relativePath, import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
  const script = compileScript(descriptor, { id })
  const template = compileTemplate({
    source: descriptor.template!.content,
    filename: filename.pathname,
    id,
    compilerOptions: { bindingMetadata: script.bindings },
  })
  if (template.errors.length) {
    throw new Error(String(template.errors))
  }
  const code = template.code
    .replace(/import \{([^}]+)\} from "vue"/g, (_, names: string) => `const {${names.replace(/ as /g, ': ')}} = Vue`)
    .replace('export function render', 'return function render')
  component.render = new Function('Vue', code)(Vue)
}

attachTemplate(DocsTryItPanel, '../src/views/openapi-docs/components/DocsTryItPanel.vue', 'DocsTryItPanel')

function findAll(target: HostNode, predicate: (node: HostNode) => boolean): HostNode[] {
  return [...(predicate(target) ? [target] : []), ...target.children.flatMap((child) => findAll(child, predicate))]
}

function textContent(target: HostNode): string {
  return [target.text, ...target.children.map(textContent)].filter(Boolean).join(' ')
}

async function settle() {
  for (let i = 0; i < 6; i++) {
    await new Promise<void>((resolve) => setImmediate(resolve))
  }
}

describe('OpenAPI 文档目录完整性', () => {
  it('覆盖全部 60 个后端端点且分类、ID、方法与路径无重复', () => {
    expect(OPENAPI_DOC_CATEGORIES).toHaveLength(11)
    expect(OPENAPI_ALL_ENDPOINTS).toHaveLength(60)

    const ids = new Set<string>()
    const signatures = new Set<string>()
    const usedScopes = new Set<string>()

    for (const endpoint of OPENAPI_ALL_ENDPOINTS) {
      expect(endpoint.path.startsWith('/openapi/v1/')).toBe(true)
      expect(ids.has(endpoint.id)).toBe(false)
      ids.add(endpoint.id)

      const sig = `${endpoint.method} ${endpoint.path}`
      expect(signatures.has(sig)).toBe(false)
      signatures.add(sig)

      usedScopes.add(endpoint.scope)
    }

    // 所有 14 个标准 Scope 至少被 1 个端点引用
    for (const scope of FALLBACK_OPENAPI_SCOPE_CATALOG.scopes) {
      expect(usedScopes.has(scope.code)).toBe(true)
    }

    expect(OPENAPI_ERROR_CATALOG.length).toBeGreaterThanOrEqual(50)
  })

  it('支持按标题、路径、HTTP 方法与 Scope 检索接口与指南', () => {
    const byPath = searchOpenApiDocs('/users/me')
    expect(byPath.some((item) => item.id === 'get-current-identity')).toBe(true)

    const byScope = searchOpenApiDocs('audit:read')
    expect(byScope.map((item) => item.id)).toEqual(
      expect.arrayContaining(['list-llm-audits', 'get-llm-audit-detail']),
    )

    const byTitle = searchOpenApiDocs('获取租户详情')
    expect(byTitle[0]?.id).toBe('get-tenant')
  })
})

describe('OpenAPI 多语言请求代码生成器', () => {
  const sampleKey = 'vok_' + 'a'.repeat(64)

  it('校验 OpenAPI 密钥 68 位 vok_ 格式正则', () => {
    expect(OPENAPI_KEY_PATTERN.test(sampleKey)).toBe(true)
    expect(OPENAPI_KEY_PATTERN.test('sk_' + 'a'.repeat(64))).toBe(false)
    expect(OPENAPI_KEY_PATTERN.test('vok_123')).toBe(false)
  })

  it('为 cURL / Java / Python / Node.js / Go 同步生成含路径参数、查询参数与 JSON 请求体的代码', () => {
    const input = {
      method: 'POST' as const,
      pathTemplate: '/openapi/v1/tenants/{tenantId}/llm-services',
      baseUrl: 'https://api.verse.dev/',
      apiKey: sampleKey,
      pathParams: { tenantId: '2001' },
      queryParams: { dryRun: 'true', empty: '   ' },
      requestId: 'req_test_01',
      bodyText: JSON.stringify({ name: 'gpt-4o', provider: 'openai', enabled: true }),
    }

    expect(OPENAPI_CODE_LANGUAGES.map((l) => l.id)).toEqual(['curl', 'java', 'python', 'nodejs', 'go'])

    const curl = generateOpenApiCodeSnippet('curl', input)
    expect(curl).toContain("curl -X POST 'https://api.verse.dev/openapi/v1/tenants/2001/llm-services?dryRun=true'")
    expect(curl).toContain(`Authorization: Bearer ${sampleKey}`)
    expect(curl).toContain("X-Request-Id: req_test_01")
    expect(curl).toContain("Content-Type: application/json")
    expect(curl).toContain('"name": "gpt-4o"')

    const java = generateOpenApiCodeSnippet('java', input)
    expect(java).toContain('HttpClient.newBuilder()')
    expect(java).toContain('URI.create("https://api.verse.dev/openapi/v1/tenants/2001/llm-services?dryRun=true")')
    expect(java).toContain('.method("POST", HttpRequest.BodyPublishers.ofString(payload))')

    const python = generateOpenApiCodeSnippet('python', input)
    expect(python).toContain('import requests')
    expect(python).toContain('url = "https://api.verse.dev/openapi/v1/tenants/2001/llm-services"')
    expect(python).toContain('"dryRun": "true"')
    expect(python).toContain('"enabled": True')
    expect(python).toContain('json=payload')

    const nodejs = generateOpenApiCodeSnippet('nodejs', input)
    expect(nodejs).toContain("const url = 'https://api.verse.dev/openapi/v1/tenants/2001/llm-services?dryRun=true'")
    expect(nodejs).toContain('body: JSON.stringify(payload)')

    const go = generateOpenApiCodeSnippet('go', input)
    expect(go).toContain('http.NewRequest("POST", endpoint, bytes.NewReader(payload))')
    expect(go).toContain(`req.Header.Set("Authorization", "Bearer ${sampleKey}")`)
  })

  it('开启 maskApiKey 或未填写密钥时使用安全占位符替代明文密钥', () => {
    const masked = generateOpenApiCodeSnippet(
      'curl',
      {
        method: 'GET',
        pathTemplate: '/openapi/v1/users/me',
        baseUrl: '',
        apiKey: sampleKey,
        pathParams: {},
        queryParams: {},
      },
      { maskApiKey: true, defaultOrigin: 'https://verse.local' },
    )
    expect(masked).toContain(`Authorization: Bearer ${OPENAPI_KEY_PLACEHOLDER}`)
    expect(masked).not.toContain(sampleKey)
    expect(masked).toContain('https://verse.local/openapi/v1/users/me')
  })
})

describe('OpenAPI 隔离调试客户端', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('正确组装 URL 与缺失路径参数检测', () => {
    expect(
      buildOpenApiRelativeUrl(
        '/openapi/v1/tenants/{tenantId}/llm-services',
        { tenantId: '2001' },
        { page: '2', size: '50', keyword: '  ' },
      ),
    ).toBe('/openapi/v1/tenants/2001/llm-services?page=2&size=50')

    expect(
      findMissingPathParams('/openapi/v1/tenants/{tenantId}/members/{memberId}', { tenantId: '2001', memberId: '' }),
    ).toEqual(['memberId'])
  })

  it('直接携带 OpenAPI Key 发送请求并完整解析状态码、限流头、X-Request-Id 与 401/429 错误体', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          code: 'A002303',
          message: '请求过于频繁，请稍后重试',
          data: null,
          requestId: 'req_rate_001',
        }),
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Id': 'req_rate_001',
            'X-RateLimit-Limit': '120',
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': '45',
            'Retry-After': '45',
          },
        },
      ),
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const key = 'vok_' + 'b'.repeat(64)
    const resp = await sendOpenApiDebugRequest({
      method: 'GET',
      pathTemplate: '/openapi/v1/users/me',
      baseUrl: '',
      apiKey: key,
      pathParams: {},
      queryParams: {},
      requestId: 'req_client_001',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(calledUrl).toBe('/openapi/v1/users/me')
    expect(calledInit.credentials).toBe('omit')
    expect((calledInit.headers as Record<string, string>).Authorization).toBe(`Bearer ${key}`)
    expect((calledInit.headers as Record<string, string>)['X-Request-Id']).toBe('req_client_001')

    expect(resp.ok).toBe(true)
    expect(resp.status).toBe(429)
    expect(resp.requestId).toBe('req_rate_001')
    expect(resp.rateLimit).toEqual({
      limit: '120',
      remaining: '0',
      reset: '45',
      retryAfter: '45',
    })
    expect(resp.formattedJson).toContain('"code": "A002303"')
  })
})

describe('DocsTryItPanel 交互调试面板', () => {
  const originalFetch = globalThis.fetch
  let app: App | undefined
  let root: HostNode

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    app?.unmount()
    app = undefined
  })

  function registerStubs(instance: App) {
    for (const tag of ['a-input-password', 'a-input', 'a-select', 'a-select-option', 'a-button', 'a-alert', 'a-spin', 'router-link']) {
      instance.component(
        tag,
        defineComponent({
          inheritAttrs: false,
          setup(_, { attrs, slots }) {
            return () => h(tag, attrs, slots.default?.())
          },
        }),
      )
    }
  }

  it('校验缺失路径参数、实时切换五语言代码，并在发送后渲染真实响应和限流配额', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          code: '0',
          message: null,
          data: { tenantId: '2001', name: '研发中心' },
          requestId: 'req_ok_99',
        }),
        {
          status: 200,
          statusText: 'OK',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Id': 'req_ok_99',
            'X-RateLimit-Limit': '120',
            'X-RateLimit-Remaining': '119',
            'X-RateLimit-Reset': '59',
          },
        },
      ),
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const endpoint = findEndpointById('get-tenant')!
    const key = 'vok_' + 'c'.repeat(64)
    const state = reactive({
      apiKey: key,
      baseUrl: '',
      sharedPathParams: {} as Record<string, string>,
    })

    root = createNode('root')
    app = renderer.createApp(
      defineComponent({
        setup: () => () =>
          h(DocsTryItPanel, {
            endpoint,
            apiKey: state.apiKey,
            baseUrl: state.baseUrl,
            sharedPathParams: state.sharedPathParams,
            'onUpdate:apiKey': (v: string) => { state.apiKey = v },
            'onUpdate:baseUrl': (v: string) => { state.baseUrl = v },
            'onUpdateSharedPathParam': (k: string, v: string) => { state.sharedPathParams[k] = v },
          }),
      }),
    )
    app.provide(ssrContextKey, {})
    registerStubs(app)
    app.mount(root)
    await settle()

    // 未填 tenantId 时点击发送，应拦截并提示必填路径参数，不发起网络请求
    const sendBtn = findAll(root, (n) => n.type === 'a-button' && textContent(n).includes('发送请求'))[0]!
    await (sendBtn.props.onClick as () => Promise<void>)()
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(0)
    const alert = findAll(root, (n) => n.type === 'a-alert')[0]
    expect(String(alert?.props.message)).toContain('tenantId')

    // 填写路径参数 tenantId = 2001
    const tenantInput = findAll(root, (n) => n.type === 'a-input' && n.props.id === 'path-tenantId')[0]!
    ;(tenantInput.props['onUpdate:value'] as (v: string) => void)('2001')
    await settle()

    expect(state.sharedPathParams.tenantId).toBe('2001')
    expect(textContent(root)).toContain('/openapi/v1/tenants/2001')

    // 切换语言 Tab 为 Go，检查生成代码包含 net/http 与实时 tenantId
    const goTab = findAll(root, (n) => n.type === 'button' && textContent(n).trim() === 'Go')[0]!
    ;(goTab.props.onClick as () => void)()
    await settle()
    expect(textContent(root)).toContain('Go · 随参数实时更新')
    expect(textContent(root)).toContain('http.NewRequest("GET", endpoint, nil)')
    expect(textContent(root)).toContain('/openapi/v1/tenants/2001')

    // 发送请求并验证响应渲染
    await (sendBtn.props.onClick as () => Promise<void>)()
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const rendered = textContent(root)
    expect(rendered).toContain('HTTP 200')
    expect(rendered).toContain('req_ok_99')
    expect(rendered).toContain('限流剩余 119 / 120')
    expect(rendered).toContain('"name": "研发中心"')
  })
})
