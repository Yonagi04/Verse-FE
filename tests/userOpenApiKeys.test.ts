import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AxiosAdapter } from 'axios'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, reactive, ssrContextKey, type App } from 'vue'
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers'
import request from '../src/api/request'
import {
  createOpenApiKey,
  listOpenApiKeys,
  renameOpenApiKey,
  revokeOpenApiKey,
} from '../src/api/openapiKey'
import OpenApiKeyCreateModal from '../src/views/user/OpenApiKeyCreateModal.vue'
import UserOpenApiKeysPanel from '../src/views/user/UserOpenApiKeysPanel.vue'
import type { OpenApiKeyCreateRespDTO, OpenApiKeyPageRespDTO } from '../src/types/openapiKey'

const mocks = vi.hoisted(() => ({
  message: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  modalConfirm: vi.fn(),
}))

vi.mock('ant-design-vue', () => ({
  message: mocks.message,
  Modal: { confirm: mocks.modalConfirm },
}))
vi.mock('@/utils/auth', () => ({ getToken: () => 'jwt-token', clearAuth: vi.fn() }))
vi.mock('@ant-design/icons-vue', () => {
  const icon = { render: () => null }
  return {
    ApiOutlined: icon,
    CheckOutlined: icon,
    CopyOutlined: icon,
    EditOutlined: icon,
    InfoCircleOutlined: icon,
    KeyOutlined: icon,
    PlusOutlined: icon,
    ReloadOutlined: icon,
    StopOutlined: icon,
  }
})
vi.mock('@/views/user/OpenApiKeyRenameModal.vue', () => ({ default: { render: () => null } }))

interface HostNode {
  type: string
  text: string
  props: Record<string, unknown>
  children: HostNode[]
  parent: HostNode | null
}

const createNode = (type: string, text = ''): HostNode => ({
  type,
  text,
  props: {},
  children: [],
  parent: null,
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

attachTemplate(OpenApiKeyCreateModal, '../src/views/user/OpenApiKeyCreateModal.vue', 'OpenApiKeyCreateModal')
attachTemplate(UserOpenApiKeysPanel, '../src/views/user/UserOpenApiKeysPanel.vue', 'UserOpenApiKeysPanel')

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

let listResponse: OpenApiKeyPageRespDTO
let createdResponse: OpenApiKeyCreateRespDTO
let app: App | undefined
let root: HostNode

const adapter = vi.fn<AxiosAdapter>(async (config) => {
  const method = (config.method || 'get').toUpperCase()
  let data: unknown = true
  if (method === 'GET' && config.url === '/openapi-keys') {
    data = listResponse
  } else if (method === 'POST' && config.url === '/openapi-keys') {
    data = createdResponse
  } else if (method === 'POST' && config.url?.endsWith('/rename')) {
    data = {
      openApiKeyId: '9001',
      name: '新名称',
      maskedKey: 'vok_112233...aabb',
      status: 'ACTIVE',
      updatedAt: '2026-12-25T12:00:00+08:00',
    }
  } else if (method === 'POST' && config.url?.endsWith('/revoke')) {
    data = true
  }
  return {
    data: { code: '0', message: null, data, requestId: null },
    config,
    status: 200,
    statusText: 'OK',
    headers: {},
  }
})

function registerAntStubs(instance: App) {
  for (const tag of [
    'a-modal',
    'a-alert',
    'a-spin',
    'a-form-item',
    'a-input',
    'a-radio-group',
    'a-radio-button',
    'a-select',
    'a-select-option',
    'a-button',
    'a-tag',
    'a-pagination',
  ]) {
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
  instance.component(
    'a-form',
    defineComponent({
      inheritAttrs: false,
      setup(_, { attrs, slots, expose }) {
        expose({
          validate: () => Promise.resolve(),
          clearValidate: () => undefined,
        })
        return () => h('a-form', attrs, slots.default?.())
      },
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  request.defaults.adapter = adapter
  listResponse = {
    items: [
      {
        openApiKeyId: '9001',
        name: '生产同步脚本',
        maskedKey: 'vok_112233...aabb',
        expiryPolicy: 'THREE_MONTHS',
        status: 'ACTIVE',
        expiresAt: '2027-03-25T12:00:00+08:00',
        lastUsedAt: '2026-12-25T11:00:00+08:00',
        lastUsedIp: '10.0.0.1',
        revokedAt: null,
        createdAt: '2026-12-25T10:00:00+08:00',
      },
      {
        openApiKeyId: '9002',
        name: '历史脚本',
        maskedKey: 'vok_445566...ccdd',
        expiryPolicy: 'ONE_MONTH',
        status: 'EXPIRED',
        expiresAt: '2026-11-25T12:00:00+08:00',
        lastUsedAt: null,
        lastUsedIp: null,
        revokedAt: null,
        createdAt: '2026-10-25T10:00:00+08:00',
      },
    ],
    total: 2,
    totalPages: 1,
    page: 1,
    pageSize: 20,
    activeCount: 1,
    maxActiveLimit: 20,
  }
  createdResponse = {
    openApiKeyId: '9003',
    name: 'CI 自动化',
    secretKey: 'vok_' + 'a'.repeat(64),
    maskedKey: 'vok_aaaaaa...aaaa',
    expiryPolicy: 'NEVER',
    status: 'ACTIVE',
    expiresAt: null,
    createdAt: '2026-12-25T12:00:00+08:00',
    securityNotice: '请立即复制并妥善保存此 OpenAPI 密钥。',
  }
})

afterEach(() => {
  app?.unmount()
  app = undefined
})

it('API 封装按预期路径调用列表、创建、重命名与吊销接口', async () => {
  const page = await listOpenApiKeys(1, 20, 'ACTIVE')
  expect(page.items).toHaveLength(2)
  const created = await createOpenApiKey({ name: 'CI 自动化', expiryPolicy: 'NEVER' })
  expect(created.secretKey).toBe(createdResponse.secretKey)
  const renamed = await renameOpenApiKey('9001', { name: '新名称' })
  expect(renamed.name).toBe('新名称')
  const revoked = await revokeOpenApiKey('9001')
  expect(revoked).toBe(true)

  expect(adapter.mock.calls.map(([cfg]) => `${cfg.method?.toUpperCase()} ${cfg.url}`)).toEqual([
    'GET /openapi-keys',
    'POST /openapi-keys',
    'POST /openapi-keys/9001/rename',
    'POST /openapi-keys/9001/revoke',
  ])
})

it('创建弹窗默认 3 个月不展示告警，切换长期有效即时渲染黄色 warning 框并一次性展示明文', async () => {
  const props = reactive({ open: false })
  const createdHandler = vi.fn()
  root = createNode('root')
  app = renderer.createApp(
    defineComponent({
      setup: () => () => h(OpenApiKeyCreateModal, {
        open: props.open,
        'onUpdate:open': (v: boolean) => {
          props.open = v
        },
        onCreated: createdHandler,
      }),
    }),
  )
  app.provide(ssrContextKey, {})
  registerAntStubs(app)
  app.mount(root)

  props.open = true
  await settle()

  // 默认 THREE_MONTHS，无长期有效 warning 框
  expect(findAll(root, (n) => n.type === 'a-alert' && n.props.type === 'warning')).toHaveLength(0)

  // 切换为 NEVER（长期有效），立即展示黄色 warning 风险提示框
  const select = findAll(root, (n) => n.type === 'a-select')[0]!
  ;(select.props['onUpdate:value'] as (v: string) => void)('NEVER')
  await settle()

  const warnings = findAll(root, (n) => n.type === 'a-alert' && n.props.type === 'warning')
  expect(warnings).toHaveLength(1)
  expect(String(warnings[0]?.props.message)).toContain('长期有效')

  // 空值仅由 required 规则提示，纯空白字符才触发自定义空白校验（避免同时展示两条错误）
  const form = findAll(root, (n) => n.type === 'a-form')[0]!
  const nameRules = (form.props.rules as { name: Array<{ validator?: (r: unknown, v: string) => Promise<void> }> }).name
  const blankValidator = nameRules.find((r) => typeof r.validator === 'function')!.validator!
  await expect(blankValidator({}, '')).resolves.toBeUndefined()
  await expect(blankValidator({}, '   ')).rejects.toThrow('密钥名称不能为空白字符')

  // 输入名称并提交表单 -> 进入一次性明文展示阶段
  const input = findAll(root, (n) => n.type === 'a-input')[0]!
  ;(input.props['onUpdate:value'] as (v: string) => void)('  CI 自动化  ')
  await (form.props.onFinish as () => Promise<void>)()
  await settle()

  expect(createdHandler).toHaveBeenCalledTimes(1)
  expect(textContent(root)).toContain(createdResponse.secretKey)
  expect(textContent(root)).toContain('/openapi/v1/tenants')

  // 关闭后重新打开，旧明文必须清空
  props.open = false
  await settle()
  props.open = true
  await settle()
  expect(textContent(root)).not.toContain(createdResponse.secretKey)
})

it('个人中心 OpenAPI 密钥面板展示脱敏标识、状态与配额，并仅对有效密钥显示重命名按钮', async () => {
  root = createNode('root')
  app = renderer.createApp(defineComponent({ setup: () => () => h(UserOpenApiKeysPanel) }))
  app.provide(ssrContextKey, {})
  registerAntStubs(app)
  app.mount(root)
  await settle()

  const content = textContent(root)
  expect(content).toContain('生产同步脚本')
  expect(content).toContain('vok_112233...aabb')
  expect(content).toContain('10.0.0.1')
  expect(content).toContain('已过期')

  const renameButtons = findAll(root, (n) => n.type === 'a-button' && textContent(n).includes('重命名'))
  expect(renameButtons).toHaveLength(1)

  const revokeButtons = findAll(root, (n) => n.type === 'a-button' && textContent(n).includes('吊销'))
  expect(revokeButtons).toHaveLength(2)
  ;(revokeButtons[0]?.props.onClick as () => void)()
  expect(mocks.modalConfirm).toHaveBeenCalledTimes(1)
})

it('加载中切换筛选不丢请求且忽略过期响应，末页吊销清空后自动回退上一页', async () => {
  type Deferred = { resolve: (value: OpenApiKeyPageRespDTO) => void }
  const pending: Deferred[] = []
  let activeFetchMode: 'race' | 'paginate' = 'race'

  request.defaults.adapter = vi.fn<AxiosAdapter>(async (config) => {
    const method = (config.method || 'get').toUpperCase()
    const params = (config.params || {}) as { pageNum?: number; status?: string }
    if (method === 'GET' && config.url === '/openapi-keys') {
      if (activeFetchMode === 'race') {
        const data = await new Promise<OpenApiKeyPageRespDTO>((resolve) => {
          pending.push({ resolve })
        })
        return { data: { code: '0', message: null, data, requestId: null }, config, status: 200, statusText: 'OK', headers: {} }
      }
      // 第 2 页吊销后返回空 items + total=20 -> 应自动回退拉取第 1 页
      const data: OpenApiKeyPageRespDTO = params.pageNum === 2
        ? { items: [], total: 20, totalPages: 1, page: 2, pageSize: 20, activeCount: 20, maxActiveLimit: 20 }
        : {
          items: [listResponse.items[0]!],
          total: 20,
          totalPages: 1,
          page: 1,
          pageSize: 20,
          activeCount: 20,
          maxActiveLimit: 20,
        }
      return { data: { code: '0', message: null, data, requestId: null }, config, status: 200, statusText: 'OK', headers: {} }
    }
    return { data: { code: '0', message: null, data: true, requestId: null }, config, status: 200, statusText: 'OK', headers: {} }
  })

  root = createNode('root')
  app = renderer.createApp(defineComponent({ setup: () => () => h(UserOpenApiKeysPanel) }))
  app.provide(ssrContextKey, {})
  registerAntStubs(app)
  app.mount(root)
  await settle()

  // 首个 ALL 请求尚未返回时切换为 ACTIVE：必须发出第 2 个请求
  expect(pending).toHaveLength(1)
  const filterGroup = findAll(root, (n) => n.type === 'a-radio-group')[0]!
  ;(filterGroup.props['onUpdate:value'] as (v: string) => void)('ACTIVE')
  ;(filterGroup.props.onChange as () => void)()
  await settle()
  expect(pending).toHaveLength(2)

  // 后发先至：第 2 个 ACTIVE 请求先返回，随后第 1 个过期 ALL 请求返回必须被忽略
  pending[1]!.resolve({
    items: [listResponse.items[0]!],
    total: 21,
    totalPages: 2,
    page: 1,
    pageSize: 20,
    activeCount: 21,
    maxActiveLimit: 20,
  })
  await settle()
  pending[0]!.resolve(listResponse)
  await settle()

  expect(textContent(root)).toContain('生产同步脚本')
  expect(textContent(root)).not.toContain('历史脚本')

  // 切换到第 2 页时遭遇末页空数据（total=20, totalPages=1），自动回退第 1 页并渲染第 1 页数据
  activeFetchMode = 'paginate'
  const pagination = findAll(root, (n) => n.type === 'a-pagination')[0]!
  ;(pagination.props.onChange as (p: number) => void)(2)
  await settle()

  expect(textContent(root)).toContain('生产同步脚本')
  expect(textContent(root)).not.toContain('当前筛选条件下暂无密钥')
})
