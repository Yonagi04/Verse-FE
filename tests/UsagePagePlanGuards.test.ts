import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, nextTick, reactive, ssrContextKey, type App } from 'vue'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { ScriptTarget, transpileModule } from 'typescript'
import UsagePage from '../src/views/usage/UsagePage.vue'
import { resolvePresetRange } from '../src/utils/usage'
import type { TenantPlanEntitlement } from '../src/types/tenantPlan'

const mocks = vi.hoisted(() => ({
  getUsageTimeseries: vi.fn(),
  getUsageBreakdown: vi.fn(),
  getUsageFilterOptions: vi.fn(),
  downloadUsageExport: vi.fn(),
  getTenantCostStatus: vi.fn(),
  openUpgradeModal: vi.fn(),
  tenant: {
    currentTenantId: '10' as string | null,
    currentTenant: { tenantId: '10', name: '标准团队', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM' },
  },
  plan: {
    currentTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM',
    planRevision: 0,
    plan: null as { tenantId: string } | null,
    entitlement: null as TenantPlanEntitlement | null,
    openUpgradeModal: vi.fn(),
  },
}))

vi.mock('@/api/usage', () => ({
  getUsageTimeseries: (...args: unknown[]) => mocks.getUsageTimeseries(...args),
  getUsageBreakdown: (...args: unknown[]) => mocks.getUsageBreakdown(...args),
  getUsageFilterOptions: (...args: unknown[]) => mocks.getUsageFilterOptions(...args),
  downloadUsageExport: (...args: unknown[]) => mocks.downloadUsageExport(...args),
}))

vi.mock('@/api/tenant', () => ({
  getTenantCostStatus: (...args: unknown[]) => mocks.getTenantCostStatus(...args),
}))

const tenantState = reactive({
  currentTenantId: '10' as string | null,
  currentTenant: { tenantId: '10', name: '标准团队', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM' },
})
const planState = reactive({
  currentTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM',
  planRevision: 0,
  plan: null as { tenantId: string } | null,
  entitlement: null as TenantPlanEntitlement | null,
  openUpgradeModal: mocks.openUpgradeModal,
})

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenantState }))
vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => planState }))
vi.mock('ant-design-vue', () => ({ message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('@/components/PlanFeatureBadge.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('plan-badge') },
}))
vi.mock('../src/views/usage/components/UsageSummaryCards.vue', () => ({
  default: { inheritAttrs: false, setup: (_: unknown, { attrs }: { attrs: Record<string, unknown> }) => () => h('usage-summary', attrs) },
}))
vi.mock('../src/views/usage/components/UsageBudgetStrip.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('usage-budget') },
}))
vi.mock('../src/views/usage/components/UsageTrendChart.vue', () => ({
  default: { inheritAttrs: false, setup: (_: unknown, { attrs }: { attrs: Record<string, unknown> }) => () => h('usage-trend', attrs) },
}))
vi.mock('../src/views/usage/components/UsageStructureCard.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('usage-structure') },
}))
vi.mock('../src/views/usage/components/UsageBreakdownSection.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('usage-breakdown') },
}))
vi.mock('../src/views/usage/components/UsageDetailDrawer.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('usage-drawer') },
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

const filename = new URL('../src/views/usage/UsagePage.vue', import.meta.url)
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
const script = compileScript(descriptor, { id: 'usagePage' })
const template = compileTemplate({
  source: descriptor.template!.content,
  filename: filename.pathname,
  id: 'usagePage',
  compilerOptions: { bindingMetadata: script.bindings },
})
if (template.errors.length) throw new Error(String(template.errors))
const code = template.code
  .replace(/import \{([^}]+)\} from "vue"/g, (_, names: string) => 'const {' + names.replace(/ as /g, ': ') + '} = Vue')
  .replace('export function render', 'return function render')
;(UsagePage as unknown as { render?: unknown }).render = new Function(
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

function makeEntitlement(tier: 'FREE' | 'STANDARD'): TenantPlanEntitlement {
  return {
    maxMembers: tier === 'FREE' ? 3 : 25,
    maxAdmins: tier === 'FREE' ? 0 : 5,
    joinApprovalEnabled: tier !== 'FREE',
    maxInviteCodesPerDay: tier === 'FREE' ? 3 : 10,
    maxNotificationsPerDay: tier === 'FREE' ? 0 : 5,
    activityRecordingEnabled: tier !== 'FREE',
    activityRetentionDays: tier === 'FREE' ? 0 : 30,
    customLogoEnabled: tier !== 'FREE',
    customBannerEnabled: false,
    maxLlmServices: tier === 'FREE' ? 5 : 30,
    multimodalEnabled: tier !== 'FREE',
    maxMediaBytes: tier === 'FREE' ? 0 : 10 * 1024 * 1024,
    maxImageJsonBytes: tier === 'FREE' ? 0 : 4 * 1024 * 1024,
    openRouterRerankEnabled: tier !== 'FREE',
    enterpriseCloudProtocolEnabled: false,
    fallbackEnabled: tier !== 'FREE',
    smartRoutingEnabled: tier !== 'FREE',
    peakPricingEnabled: false,
    maxApiKeys: tier === 'FREE' ? 5 : 50,
    maxRpm: tier === 'FREE' ? 60 : 600,
    maxTpm: tier === 'FREE' ? 100_000 : 1_000_000,
    modelRateLimitEnabled: tier !== 'FREE',
    tenantCostLimitEnabled: tier !== 'FREE',
    allowedTenantCostPeriods: tier === 'FREE' ? [] : ['MONTH'],
    externalAlertEnabled: tier !== 'FREE',
    allowedAlertChannels: tier === 'FREE' ? ['IN_APP'] : ['IN_APP', 'EMAIL'],
    reconciliationEnabled: tier !== 'FREE',
    reconciliationSmsEnabled: false,
    reconciliationRetentionDays: tier === 'FREE' ? 0 : 30,
    usageMaxRangeDays: tier === 'FREE' ? 7 : 90,
    usageAllGranularitiesEnabled: tier !== 'FREE',
    usageSummaryExportEnabled: tier !== 'FREE',
    usageRawExportEnabled: false,
    auditEnabled: tier !== 'FREE',
    auditRetentionDays: tier === 'FREE' ? 0 : 30,
    playgroundMaxLanes: tier === 'FREE' ? 1 : 2,
    playgroundMaxPresetsPerMember: tier === 'FREE' ? 3 : 30,
    playgroundVersionRestoreEnabled: tier !== 'FREE',
    playgroundRpm: tier === 'FREE' ? 3 : 6,
    playgroundRph: tier === 'FREE' ? 60 : 120,
  }
}

let app: App | undefined
let root: HostNode

async function mountPage() {
  root = node('root')
  app = renderer.createApp(defineComponent({ setup: () => () => h(UsagePage) }))
  app.provide(ssrContextKey, {})
  for (const tag of [
    'a-button', 'a-dropdown', 'a-menu', 'a-menu-item', 'a-menu-divider',
    'a-card', 'a-empty', 'a-radio-group', 'a-radio-button', 'a-range-picker',
    'a-select', 'a-select-option', 'a-tag', 'a-alert',
  ]) {
    app.component(tag, defineComponent({
      inheritAttrs: false,
      setup(_, { attrs, slots }) {
        return () => h(tag, attrs, slots.default?.() ?? [])
      },
    }))
  }
  app.component('router-link', defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => slots.default?.({ href: String(attrs.to ?? ''), navigate: vi.fn() }) ?? null
    },
  }))
  app.mount(root)
  await settle()
}

describe('UsagePage 套餐时间预设、切租户收敛与上周期对比约束', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    })
    mocks.getUsageFilterOptions.mockResolvedValue({ canReadAll: true, services: [], apiKeys: [], members: [] })
    mocks.getTenantCostStatus.mockResolvedValue(null)
    mocks.getUsageTimeseries.mockResolvedValue({
      from: '2026-12-06T00:00:00',
      to: '2026-12-13T00:00:00',
      points: [],
      total: null,
      updatedAt: null,
      dataDelayMinutes: 5,
    })
    mocks.getUsageBreakdown.mockResolvedValue({ items: [], total: null })
  })

  afterEach(() => {
    app?.unmount()
    vi.unstubAllGlobals()
  })

  it('免费版禁用 24h/30d/month 快捷预设与上周期对比，点击受限预设弹出升级窗', async () => {
    tenantState.currentTenantId = '10'
    tenantState.currentTenant = { tenantId: '10', name: '免费团队', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' }
    planState.currentTier = 'FREE'
    planState.plan = { tenantId: '10' }
    planState.entitlement = makeEntitlement('FREE')

    await mountPage()

    const presetButtons = all(root, 'a-radio-button')
    const byVal = (v: string) => presetButtons.find((b) => b.props.value === v)!
    expect(byVal('24h').props.disabled).toBe(true)
    expect(byVal('7d').props.disabled).toBeFalsy()
    expect(byVal('30d').props.disabled).toBe(true)
    expect(byVal('month').props.disabled).toBe(true)

    const trend = all(root, 'usage-trend')[0]!
    expect(trend.props['compare-disabled']).toBe(true)

    const presetGroup = all(root, 'a-radio-group')[0]!
    ;(presetGroup.props['onUpdate:value'] as (v: string) => void)('30d')
    await settle()
    expect(mocks.openUpgradeModal).toHaveBeenCalledWith('STANDARD')
  })

  it('首次进入页面默认选中近 7 天并同步回显起止日期，清空自定义日期后恢复近 7 天范围', async () => {
    tenantState.currentTenantId = '10'
    tenantState.currentTenant = { tenantId: '10', name: '标准团队', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' }
    planState.currentTier = 'STANDARD'
    planState.plan = { tenantId: '10' }
    planState.entitlement = makeEntitlement('STANDARD')

    await mountPage()

    const expectedRange = resolvePresetRange('7d').dateRange
    const presetGroup = all(root, 'a-radio-group')[0]!
    const rangePicker = all(root, 'a-range-picker')[0]!
    expect(presetGroup.props.value).toBe('7d')
    expect(rangePicker.props.value).toEqual(expectedRange)
    expect(all(root, 'a-tag')).toHaveLength(0)

    ;(rangePicker.props['onUpdate:value'] as (v: [string, string] | null) => void)(['2026-12-01', '2026-12-05'])
    await settle()
    expect(presetGroup.props.value).toBe('')
    expect(rangePicker.props.value).toEqual(['2026-12-01', '2026-12-05'])

    ;(rangePicker.props['onUpdate:value'] as (v: [string, string] | null) => void)(null)
    await settle()
    expect(presetGroup.props.value).toBe('7d')
    expect(rangePicker.props.value).toEqual(resolvePresetRange('7d').dateRange)
  })

  it('从标准版（30d/对比开启）切换到免费版租户时自动收敛至 7d/day 并关闭对比，避免 A001812 报错', async () => {
    tenantState.currentTenantId = '10'
    tenantState.currentTenant = { tenantId: '10', name: '标准团队', type: 'TEAM', role: 'ADMIN', planTier: 'STANDARD' }
    planState.currentTier = 'STANDARD'
    planState.plan = { tenantId: '10' }
    planState.entitlement = makeEntitlement('STANDARD')

    await mountPage()
    const presetGroup = all(root, 'a-radio-group')[0]!
    ;(presetGroup.props['onUpdate:value'] as (v: string) => void)('30d')
    const trend = all(root, 'usage-trend')[0]!
    ;(trend.props['onUpdate:compareEnabled'] as (v: boolean) => void)(true)
    await settle()
    mocks.getUsageTimeseries.mockClear()

    // 切换至免费版租户 '20'
    tenantState.currentTenant = { tenantId: '20', name: '免费团队', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' }
    tenantState.currentTenantId = '20'
    await settle()

    const expectedRange = resolvePresetRange('7d').dateRange!
    expect(mocks.getUsageTimeseries).toHaveBeenCalledTimes(1)
    const [calledTenantId, calledParams] = mocks.getUsageTimeseries.mock.calls[0]!
    expect(calledTenantId).toBe('20')
    expect((calledParams as { granularity: string; from?: string }).granularity).toBe('day')
    expect((calledParams as { from?: string }).from).toBe(`${expectedRange[0]}T00:00:00`)
    expect(all(root, 'a-range-picker')[0]!.props.value).toEqual(expectedRange)
    expect(all(root, 'usage-trend')[0]!.props['compare-enabled']).toBe(false)
  })
})
