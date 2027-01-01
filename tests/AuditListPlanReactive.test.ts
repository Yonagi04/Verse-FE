import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, nextTick, reactive, ssrContextKey, type App } from 'vue'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { ScriptTarget, transpileModule } from 'typescript'
import AuditList from '../src/views/audit/AuditList.vue'

const mocks = vi.hoisted(() => ({
  listAuditLogs: vi.fn(),
  getTenantMembers: vi.fn(),
  tenant: {
    currentTenantId: '10' as string | null,
    currentRole: 'ADMIN' as string | null,
    currentTenant: { tenantId: '10', name: '团队', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' as 'FREE' | 'STANDARD' | 'PREMIUM' },
  },
  plan: {
    planRevision: 0,
    plan: { tenantId: '10' } as { tenantId: string } | null,
    entitlement: { auditEnabled: false } as { auditEnabled: boolean } | null,
    openUpgradeModal: vi.fn(),
  },
}))

vi.mock('@/api/audit', () => ({
  listAuditLogs: (...args: unknown[]) => mocks.listAuditLogs(...args),
}))
vi.mock('@/api/tenant', () => ({
  getTenantMembers: (...args: unknown[]) => mocks.getTenantMembers(...args),
}))
const tenantState = reactive({
  currentTenantId: '10' as string | null,
  currentRole: 'ADMIN' as string | null,
  currentTenant: { tenantId: '10', name: '团队', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' as 'FREE' | 'STANDARD' | 'PREMIUM' },
})
const planState = reactive({
  planRevision: 0,
  plan: { tenantId: '10' } as { tenantId: string } | null,
  entitlement: { auditEnabled: false } as { auditEnabled: boolean } | null,
  openUpgradeModal: mocks.plan.openUpgradeModal,
})

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenantState }))
vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => planState }))
vi.mock('ant-design-vue', () => ({ message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('@/components/PaginationBar.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('pagination-bar') },
}))
vi.mock('../src/views/audit/AuditDetailDrawer.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('audit-drawer') },
}))

interface HostNode {
  type: string
  text: string
  props: Record<string, unknown>
  children: HostNode[]
  parent: HostNode | null
}

const node = (type: string, text = ''): HostNode => ({ type, text, props: {}, children: [], parent: null })
const renderer = createRenderer<HostNode, HostNode>({
  createElement: (type) => node(type),
  createText: (text) => node('text', text),
  createComment: (text) => node('comment', text),
  setText: (target, text) => { target.text = text },
  setElementText: (target, text) => { target.text = text; target.children = [] },
  parentNode: (target) => target.parent,
  nextSibling: (target) => target.parent?.children[target.parent.children.indexOf(target) + 1] ?? null,
  patchProp: (target, key, _old, value) => { target.props[key] = value },
  insert(target, parent, anchor = null) {
    if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1)
    target.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, target)
  },
  remove(target) {
    if (target.parent) target.parent.children.splice(target.parent.children.indexOf(target), 1)
    target.parent = null
  },
})

const filename = new URL('../src/views/audit/AuditList.vue', import.meta.url)
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
const script = compileScript(descriptor, { id: 'auditList' })
const template = compileTemplate({
  source: descriptor.template!.content,
  filename: filename.pathname,
  id: 'auditList',
  compilerOptions: { bindingMetadata: script.bindings },
})
if (template.errors.length) throw new Error(String(template.errors))
const code = template.code
  .replace(/import \{([^}]+)\} from "vue"/g, (_, names: string) => 'const {' + names.replace(/ as /g, ': ') + '} = Vue')
  .replace('export function render', 'return function render')
;(AuditList as unknown as { render?: unknown }).render = new Function(
  'Vue',
  transpileModule(code, { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText,
)(Vue)

const all = (n: HostNode, type: string): HostNode[] => [
  ...(n.type === type ? [n] : []),
  ...n.children.flatMap((child) => all(child, type)),
]

async function settle() {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve()
    await nextTick()
  }
}

let app: App | undefined
let root: HostNode

async function mountPage() {
  root = node('root')
  app = renderer.createApp(defineComponent({ setup: () => () => h(AuditList) }))
  app.provide(ssrContextKey, {})
  for (const tag of ['a-card', 'a-result', 'a-button', 'a-select', 'a-tag', 'a-empty']) {
    app.component(tag, defineComponent({
      inheritAttrs: false,
      setup(_, { attrs, slots }) {
        return () => h(tag, attrs, slots.default?.() ?? [])
      },
    }))
  }
  app.component('a-table', defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => {
        const rows = (attrs['data-source'] as unknown[] | undefined) ?? []
        return h('a-table', attrs, rows.length === 0 ? (slots.emptyText?.() ?? []) : (slots.default?.() ?? []))
      }
    },
  }))
  app.component('router-link', defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => slots.default?.({ href: String(attrs.to ?? ''), navigate: vi.fn() }) ?? null
    },
  }))
  app.mount(root)
  await settle()
}

describe('AuditList 套餐升级与租户切换防重加载', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getTenantMembers.mockResolvedValue({ tenantMembers: [] })
    mocks.listAuditLogs.mockResolvedValue({ auditList: [], total: 0, totalPages: 0 })
    tenantState.currentTenantId = '10'
    tenantState.currentRole = 'ADMIN'
    tenantState.currentTenant = { tenantId: '10', name: '团队 A', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' }
    planState.planRevision = 0
    planState.plan = { tenantId: '10' }
    planState.entitlement = { auditEnabled: false }
  })

  afterEach(() => {
    app?.unmount()
  })

  it('在线升级同时更新 entitlement 与 planRevision 时只拉取一次审计列表', async () => {
    await mountPage()
    expect(mocks.listAuditLogs).not.toHaveBeenCalled()

    // 模拟 planStore.upgradePlan 在同一 tick 更新 entitlement 并自增 planRevision
    planState.entitlement = { auditEnabled: true }
    planState.planRevision += 1
    await settle()

    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)
    expect(mocks.listAuditLogs).toHaveBeenCalledWith('10', 1, 10, undefined, { silentError: true })
  })

  it('从免费版切换至标准版租户只拉取一次，降级回免费版不触发额外请求', async () => {
    await mountPage()
    expect(mocks.listAuditLogs).not.toHaveBeenCalled()

    tenantState.currentTenant = { tenantId: '20', name: '团队 B', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' }
    tenantState.currentTenantId = '20'
    await settle()

    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)
    expect(mocks.listAuditLogs).toHaveBeenCalledWith('20', 1, 10, undefined, { silentError: true })

    // 延迟 fetchPlan 到达且确认 STANDARD（已解锁），不重复请求
    planState.plan = { tenantId: '20' }
    planState.entitlement = { auditEnabled: true }
    await settle()
    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)

    // 降级为 FREE，不发新请求
    planState.entitlement = { auditEnabled: false }
    await settle()
    expect(mocks.listAuditLogs).toHaveBeenCalledTimes(1)
  })

  it('空态提示在筛选特定成员时明确提示可能尚未产生调用记录', async () => {
    tenantState.currentTenant = { tenantId: '20', name: '团队 B', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' }
    tenantState.currentTenantId = '20'
    planState.plan = { tenantId: '20' }
    planState.entitlement = { auditEnabled: true }
    mocks.getTenantMembers.mockResolvedValue({
      tenantMembers: [{ userId: '101', username: 'alice', nickname: 'Alice', role: 'MEMBER', joinedAt: '' }],
    })

    await mountPage()
    expect(all(root, 'a-empty')[0]?.props.description).toBe(
      '暂无审计记录，可能尚未产生调用记录，或租户未开启「模型调用审计」',
    )

    const memberSelect = all(root, 'a-select')[0]!
    ;(memberSelect.props['onUpdate:value'] as (v: string | null) => void)('101')
    await settle()

    expect(mocks.listAuditLogs).toHaveBeenLastCalledWith('20', 1, 10, '101', { silentError: true })
    expect(all(root, 'a-empty')[0]?.props.description).toBe(
      '该成员暂无审计记录，可能尚未产生调用记录，或租户未开启「模型调用审计」',
    )
  })
})
