import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, nextTick, reactive, ssrContextKey, type App } from 'vue'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { ScriptTarget, transpileModule } from 'typescript'
import UpgradePlanModal from '../src/components/UpgradePlanModal.vue'
import type { TenantPlanCatalogItem, TenantPlanEntitlement, TenantPlanRespDTO } from '../src/types/tenantPlan'

const MIB = 1024 * 1024

const TEAM_FREE: TenantPlanEntitlement = {
  maxMembers: 3,
  maxAdmins: 0,
  joinApprovalEnabled: false,
  maxInviteCodesPerDay: 3,
  maxNotificationsPerDay: 0,
  activityRecordingEnabled: false,
  activityRetentionDays: 0,
  customLogoEnabled: false,
  customBannerEnabled: false,
  maxLlmServices: 5,
  multimodalEnabled: false,
  maxMediaBytes: 0,
  maxImageJsonBytes: 0,
  openRouterRerankEnabled: false,
  enterpriseCloudProtocolEnabled: false,
  fallbackEnabled: false,
  peakPricingEnabled: false,
  maxApiKeys: 5,
  maxRpm: 60,
  maxTpm: 100_000,
  modelRateLimitEnabled: false,
  tenantCostLimitEnabled: false,
  allowedTenantCostPeriods: [],
  externalAlertEnabled: false,
  allowedAlertChannels: ['IN_APP'],
  reconciliationEnabled: false,
  reconciliationSmsEnabled: false,
  reconciliationRetentionDays: 0,
  usageMaxRangeDays: 7,
  usageAllGranularitiesEnabled: false,
  usageSummaryExportEnabled: false,
  usageRawExportEnabled: false,
  auditEnabled: false,
  auditRetentionDays: 0,
  playgroundMaxLanes: 1,
  playgroundMaxPresetsPerMember: 3,
  playgroundVersionRestoreEnabled: false,
  playgroundRpm: 3,
  playgroundRph: 60,
}

const TEAM_STANDARD: TenantPlanEntitlement = {
  maxMembers: 25,
  maxAdmins: 5,
  joinApprovalEnabled: true,
  maxInviteCodesPerDay: 10,
  maxNotificationsPerDay: 5,
  activityRecordingEnabled: true,
  activityRetentionDays: 30,
  customLogoEnabled: true,
  customBannerEnabled: false,
  maxLlmServices: 30,
  multimodalEnabled: true,
  maxMediaBytes: 10 * MIB,
  maxImageJsonBytes: 4 * MIB,
  openRouterRerankEnabled: true,
  enterpriseCloudProtocolEnabled: false,
  fallbackEnabled: true,
  peakPricingEnabled: false,
  maxApiKeys: 50,
  maxRpm: 600,
  maxTpm: 1_000_000,
  modelRateLimitEnabled: true,
  tenantCostLimitEnabled: true,
  allowedTenantCostPeriods: ['MONTH'],
  externalAlertEnabled: true,
  allowedAlertChannels: ['IN_APP', 'EMAIL'],
  reconciliationEnabled: true,
  reconciliationSmsEnabled: false,
  reconciliationRetentionDays: 30,
  usageMaxRangeDays: 90,
  usageAllGranularitiesEnabled: true,
  usageSummaryExportEnabled: true,
  usageRawExportEnabled: false,
  auditEnabled: true,
  auditRetentionDays: 30,
  playgroundMaxLanes: 2,
  playgroundMaxPresetsPerMember: 30,
  playgroundVersionRestoreEnabled: true,
  playgroundRpm: 6,
  playgroundRph: 120,
}

const TEAM_PREMIUM: TenantPlanEntitlement = {
  maxMembers: 200,
  maxAdmins: null,
  joinApprovalEnabled: true,
  maxInviteCodesPerDay: 50,
  maxNotificationsPerDay: 20,
  activityRecordingEnabled: true,
  activityRetentionDays: 365,
  customLogoEnabled: true,
  customBannerEnabled: true,
  maxLlmServices: 200,
  multimodalEnabled: true,
  maxMediaBytes: 25 * MIB,
  maxImageJsonBytes: 8 * MIB,
  openRouterRerankEnabled: true,
  enterpriseCloudProtocolEnabled: true,
  fallbackEnabled: true,
  peakPricingEnabled: true,
  maxApiKeys: 500,
  maxRpm: 6_000,
  maxTpm: 10_000_000,
  modelRateLimitEnabled: true,
  tenantCostLimitEnabled: true,
  allowedTenantCostPeriods: ['DAY', 'WEEK', 'MONTH'],
  externalAlertEnabled: true,
  allowedAlertChannels: ['IN_APP', 'EMAIL', 'SMS'],
  reconciliationEnabled: true,
  reconciliationSmsEnabled: true,
  reconciliationRetentionDays: 365,
  usageMaxRangeDays: 366,
  usageAllGranularitiesEnabled: true,
  usageSummaryExportEnabled: true,
  usageRawExportEnabled: true,
  auditEnabled: true,
  auditRetentionDays: 180,
  playgroundMaxLanes: 3,
  playgroundMaxPresetsPerMember: 200,
  playgroundVersionRestoreEnabled: true,
  playgroundRpm: 20,
  playgroundRph: 500,
}

const CATALOG: TenantPlanCatalogItem[] = [
  {
    tier: 'FREE',
    displayName: '免费版',
    tagline: '个人与早期团队',
    monthlyPriceYuan: 0,
    yearlyMonthlyPriceYuan: 0,
    yearlyTotalPriceYuan: 0,
    recommended: false,
    entitlement: TEAM_FREE,
  },
  {
    tier: 'STANDARD',
    displayName: '标准版',
    tagline: '成长型研发团队',
    monthlyPriceYuan: 299,
    yearlyMonthlyPriceYuan: 239,
    yearlyTotalPriceYuan: 2868,
    recommended: true,
    entitlement: TEAM_STANDARD,
  },
  {
    tier: 'PREMIUM',
    displayName: '尊享版',
    tagline: '企业核心业务线',
    monthlyPriceYuan: 999,
    yearlyMonthlyPriceYuan: 799,
    yearlyTotalPriceYuan: 9588,
    recommended: false,
    entitlement: TEAM_PREMIUM,
  },
]

const planState = reactive({
  modalOpen: true,
  loading: false,
  upgrading: false,
  billingCycle: 'MONTHLY' as 'MONTHLY' | 'YEARLY',
  highlightTier: null as 'STANDARD' | 'PREMIUM' | null,
  currentTier: 'FREE' as 'FREE' | 'STANDARD' | 'PREMIUM',
  canUpgrade: true,
  hasSoftLocks: false,
  softLockedItems: [],
  plan: {
    tenantId: '100',
    tenantName: '极光研发团队',
    tenantType: 'TEAM',
    role: 'SUPER_ADMIN',
    planTier: 'FREE',
    planDisplayName: '免费版',
    planVersion: '1',
    planUpdatedAt: null,
    canUpgrade: true,
    upgradeDisabledReason: null,
    entitlement: TEAM_FREE,
    usage: { memberCount: 3, adminCount: 0, llmServiceCount: 2, activeApiKeyCount: 2, playgroundPresetCount: 1 },
    softLockedItems: [],
    catalog: CATALOG,
  } as TenantPlanRespDTO,
  closeUpgradeModal: vi.fn(),
  upgradePlan: vi.fn(),
})

vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => planState }))
vi.mock('ant-design-vue', () => ({ message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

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

const filename = new URL('../src/components/UpgradePlanModal.vue', import.meta.url)
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
const script = compileScript(descriptor, { id: 'upgradePlanModal' })
const template = compileTemplate({
  source: descriptor.template!.content,
  filename: filename.pathname,
  id: 'upgradePlanModal',
  compilerOptions: { bindingMetadata: script.bindings },
})
if (template.errors.length) throw new Error(String(template.errors))
const code = template.code
  .replace(/import \{([^}]+)\} from "vue"/g, (_, names: string) => 'const {' + names.replace(/ as /g, ': ') + '} = Vue')
  .replace('export function render', 'return function render')
;(UpgradePlanModal as unknown as { render?: unknown }).render = new Function(
  'Vue',
  transpileModule(code, { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText,
)(Vue)

const text = (n: HostNode): string => n.text + n.children.map(text).join(' ')
const all = (n: HostNode, type: string): HostNode[] => [
  ...(n.type === type ? [n] : []),
  ...n.children.flatMap((child) => all(child, type)),
]

let app: App | undefined
let root: HostNode

async function mountModal() {
  root = node('root')
  app = renderer.createApp(defineComponent({ setup: () => () => h(UpgradePlanModal) }))
  app.provide(ssrContextKey, {})
  for (const tag of ['a-modal', 'a-spin', 'a-button', 'a-space']) {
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
  await nextTick()
}

describe('UpgradePlanModal 套餐权益文案与后端策略一致', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    planState.modalOpen = true
  })

  afterEach(() => {
    app?.unmount()
  })

  it('标准版卡片不承诺分时段定价，尊享版卡片准确区分 366 天用量、180 天审计与 365 天动态', async () => {
    await mountModal()
    const cards = all(root, 'article')
    expect(cards).toHaveLength(3)

    const standardText = text(cards[1]!)
    expect(standardText).not.toContain('分时段定价')
    expect(standardText).toContain('媒体 10MB / 图片 4MB')
    expect(standardText).toContain('Fallback 与模型级限流')
    expect(standardText).toContain('近 90 天全粒度用量与汇总导出')
    expect(standardText).toContain('30 天 S3 审计')
    expect(standardText).toContain('30 天动态')
    expect(standardText).toContain('版本恢复与 Fork')

    const premiumText = text(cards[2]!)
    expect(premiumText).toContain('高峰/低谷分时段定价')
    expect(premiumText).toContain('全载荷媒体（25MB / 8MB）')
    expect(premiumText).toContain('近 366 天用量回溯与 RAW 逐请求导出')
    expect(premiumText).toContain('180 天 S3 审计')
    expect(premiumText).toContain('365 天动态')
    expect(premiumText).toContain('20 RPM / 500 RPH')
    expect(premiumText).not.toContain('180 天调用审计与动态')
  })
})
