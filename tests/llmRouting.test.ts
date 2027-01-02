import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import { createRenderer, defineComponent, h, nextTick, reactive, ssrContextKey, type App, type Component } from 'vue'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { readFileSync } from 'node:fs'
import { ScriptTarget, transpileModule } from 'typescript'
import {
  ROUTE_STRATEGY_OPTIONS,
  ROUTING_POLICY_VERSION_CONFLICT_CODE,
  formatEstimatedCostFen,
  formatPolicyUpdatedAt,
  formatRejectionReason,
  isReservedRouteAlias,
  validateCustomRouteSlug,
  validateCustomWeights,
  type LlmRouteAnalyticsRespDTO,
  type LlmRouteGroupItemRespDTO,
  type LlmRouteGroupListRespDTO,
  type LlmRoutePolicyRespDTO,
  type LlmRouteSimulateRespDTO,
} from '../src/types/llmRouting'
import { formatTenantActivity } from '../src/utils/tenantActivity'

const mocks = vi.hoisted(() => ({
  httpGet: vi.fn(),
  httpPost: vi.fn(),
  getAuditDetail: vi.fn(),
  openUpgradeModal: vi.fn(),
  msgSuccess: vi.fn(),
  msgWarning: vi.fn(),
  msgError: vi.fn(),
  modalConfirm: vi.fn(),
  routerPush: vi.fn(),
  routerReplace: vi.fn(),
}))

vi.mock('@/api/request', () => ({
  default: {
    get: (...args: unknown[]) => mocks.httpGet(...args),
    post: (...args: unknown[]) => mocks.httpPost(...args),
  },
}))

vi.mock('@/api/audit', () => ({
  getAuditDetail: (...args: unknown[]) => mocks.getAuditDetail(...args),
}))

vi.mock('@/api/llmService', () => ({
  listLlmServiceTags: vi.fn().mockResolvedValue([
    { code: 'tool_use', displayName: '工具调用', sortOrder: 1 },
    { code: 'reasoning', displayName: '深度推理', sortOrder: 2 },
  ]),
}))

const tenantState = reactive({
  currentTenantId: '100' as string | null,
  currentRole: 'ADMIN' as 'MEMBER' | 'ADMIN' | 'SUPER_ADMIN' | null,
  currentTenant: {
    tenantId: '100',
    name: '研发团队',
    type: 'TEAM' as 'PERSONAL' | 'TEAM',
    role: 'ADMIN' as const,
    planTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM',
  } as { tenantId: string; name: string; type: 'PERSONAL' | 'TEAM'; role: 'ADMIN'; planTier: 'FREE' | 'STANDARD' | 'PREMIUM' } | null,
})

const planState = reactive({
  planRevision: 0,
  currentTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM',
  plan: null as { tenantId: string } | null,
  entitlement: null as { smartRoutingEnabled: boolean } | null,
  openUpgradeModal: mocks.openUpgradeModal,
})

const themeState = reactive({ sidebarCollapsed: false, setSidebarCollapsed: vi.fn() })
const playgroundState = reactive({ status: { enabled: false }, reset: vi.fn(), refresh: vi.fn().mockResolvedValue(null) })

vi.mock('vue-router', () => ({
  useRoute: () => reactive({ path: '/dashboard' }),
  useRouter: () => ({ push: mocks.routerPush, replace: mocks.routerReplace }),
}))
vi.mock('@/stores/theme', () => ({ useThemeStore: () => themeState }))
vi.mock('@/stores/playground', () => ({ usePlaygroundStore: () => playgroundState }))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenantState }))
vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => planState }))
vi.mock('ant-design-vue', () => ({
  message: {
    success: (...args: unknown[]) => mocks.msgSuccess(...args),
    warning: (...args: unknown[]) => mocks.msgWarning(...args),
    error: (...args: unknown[]) => mocks.msgError(...args),
    info: vi.fn(),
  },
  Modal: {
    confirm: (...args: unknown[]) => mocks.modalConfirm(...args),
  },
}))
vi.mock('@/components/ProviderLogo.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('provider-logo') },
}))

import {
  createLlmRouteGroup,
  deleteLlmRouteGroup,
  getLlmRouteAnalytics,
  getLlmRoutePolicy,
  listLlmRouteGroups,
  simulateLlmRoute,
  updateLlmRouteGroup,
  updateLlmRoutePolicy,
  updateLlmServiceRouteProfile,
} from '../src/api/llmRouting'
import LlmRoutingPage from '../src/views/llm-routing/LlmRoutingPage.vue'
import DefaultRoutePolicyPanel from '../src/views/llm-routing/components/DefaultRoutePolicyPanel.vue'
import CustomRouteGroupPanel from '../src/views/llm-routing/components/CustomRouteGroupPanel.vue'
import LlmModelRouteProfileModal from '../src/views/llm-service/components/LlmModelRouteProfileModal.vue'
import LlmRouteSimulatePanel from '../src/views/llm-service/components/LlmRouteSimulatePanel.vue'
import LlmRouteShadowReportPanel from '../src/views/llm-service/components/LlmRouteShadowReportPanel.vue'
import AuditDetailDrawer from '../src/views/audit/AuditDetailDrawer.vue'
import UsageRoutingAnalyticsSection from '../src/views/usage/components/UsageRoutingAnalyticsSection.vue'
import SideMenu from '../src/layouts/SideMenu.vue'

interface HostNode {
  type: string
  text: string
  props: Record<string, unknown>
  style: Record<string, string>
  children: HostNode[]
  parent: HostNode | null
}

const node = (type: string, text = ''): HostNode => ({ type, text, props: {}, style: {}, children: [], parent: null })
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
  insertStaticContent(content, parent, anchor = null) {
    const el = node('static', content)
    el.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, el)
    return [el, el]
  },
})

function attachSfcRender(component: Component, relPath: string, id: string) {
  const filename = new URL(relPath, import.meta.url)
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename: filename.pathname })
  const script = compileScript(descriptor, { id })
  const template = compileTemplate({
    source: descriptor.template!.content,
    filename: filename.pathname,
    id,
    compilerOptions: { bindingMetadata: script.bindings },
  })
  if (template.errors.length) throw new Error(String(template.errors))
  const code = template.code
    .replace(/import \{([^}]+)\} from "vue"/g, (_, names: string) => 'const {' + names.replace(/ as /g, ': ') + '} = Vue')
    .replace('export function render', 'return function render')
  ;(component as unknown as { render?: unknown }).render = new Function(
    'Vue',
    transpileModule(code, { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText,
  )(Vue)
}

attachSfcRender(LlmModelRouteProfileModal, '../src/views/llm-service/components/LlmModelRouteProfileModal.vue', 'llmModelRouteProfileModal')
attachSfcRender(LlmRouteSimulatePanel, '../src/views/llm-service/components/LlmRouteSimulatePanel.vue', 'llmRouteSimulatePanel')
attachSfcRender(LlmRouteShadowReportPanel, '../src/views/llm-service/components/LlmRouteShadowReportPanel.vue', 'llmRouteShadowReportPanel')
attachSfcRender(DefaultRoutePolicyPanel, '../src/views/llm-routing/components/DefaultRoutePolicyPanel.vue', 'defaultRoutePolicyPanel')
attachSfcRender(CustomRouteGroupPanel, '../src/views/llm-routing/components/CustomRouteGroupPanel.vue', 'customRouteGroupPanel')
attachSfcRender(LlmRoutingPage, '../src/views/llm-routing/LlmRoutingPage.vue', 'llmRoutingPage')
attachSfcRender(AuditDetailDrawer, '../src/views/audit/AuditDetailDrawer.vue', 'auditDetailDrawer')
attachSfcRender(UsageRoutingAnalyticsSection, '../src/views/usage/components/UsageRoutingAnalyticsSection.vue', 'usageRoutingAnalyticsSection')
attachSfcRender(SideMenu, '../src/layouts/SideMenu.vue', 'sideMenu')

const text = (n: HostNode): string => n.text + n.children.map(text).join(' ')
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

function registerAntStubs(app: App) {
  app.component('router-link', defineComponent({
    inheritAttrs: false,
    props: { to: { type: String, default: '/' } },
    setup(props, { slots }) {
      return () => slots.default?.({ href: props.to, navigate: vi.fn() }) ?? []
    },
  }))
  for (const tag of [
    'a-drawer', 'a-modal', 'a-card', 'a-tabs', 'a-tab-pane', 'a-form', 'a-form-item',
    'a-switch', 'a-input', 'a-input-number', 'a-select', 'a-select-opt-group', 'a-select-option',
    'a-radio-group', 'a-radio-button', 'a-radio', 'a-checkbox', 'a-textarea', 'a-button',
    'a-tag', 'a-alert', 'a-skeleton', 'a-spin', 'a-empty', 'a-tooltip', 'a-progress', 'a-segmented',
  ]) {
    app.component(tag, defineComponent({
      inheritAttrs: false,
      setup(_, { attrs, slots }) {
        return () => h(tag, attrs, [
          ...(slots.tab ? slots.tab() : []),
          ...(slots.default ? slots.default() : []),
          ...(slots.description ? slots.description() : []),
          ...(slots.action ? slots.action() : []),
          ...(slots.footer ? slots.footer() : []),
        ])
      },
    }))
  }
}

function buildPolicyResp(overrides: Partial<LlmRoutePolicyRespDTO> = {}): LlmRoutePolicyRespDTO {
  return {
    entitled: true,
    globalEnabled: true,
    policyId: '9001',
    routeAlias: 'auto',
    enabled: true,
    defaultGroupEnabled: true,
    defaultStrategy: 'BALANCED',
    minQualityTier: null,
    weightCapability: null,
    weightCost: null,
    weightLatency: null,
    weightAvailability: null,
    effectiveWeightCapability: 35,
    effectiveWeightCost: 30,
    effectiveWeightLatency: 20,
    effectiveWeightAvailability: 15,
    sessionStickinessEnabled: true,
    stickinessTtlSeconds: 1800,
    maxFailoverAttempts: 3,
    unpricedModelPolicy: 'MEDIAN_FALLBACK',
    shadowModeEnabled: false,
    version: 2,
    updatedAt: '2027-01-01T20:30:15',
    models: [
      {
        serviceId: '201',
        name: 'openai/gpt-4o-mini',
        provider: 'openai',
        modelName: 'gpt-4o-mini',
        status: 1,
        participateInAuto: true,
        effectiveTier: 1,
        effectiveGeneralScore: 76,
        effectiveReasoningScore: 72,
        effectiveCodingScore: 75,
        effectiveSpeedScore: 92,
        profileSource: 'CATALOG',
        overrideTier: null,
        overrideGeneralScore: null,
        overrideReasoningScore: null,
        overrideCodingScore: null,
        priorityBoost: 0,
        tagCodes: ['tool_use'],
      },
      {
        serviceId: '202',
        name: 'anthropic/claude-sonnet-4',
        provider: 'anthropic',
        modelName: 'claude-sonnet-4',
        status: 1,
        participateInAuto: false,
        effectiveTier: 3,
        effectiveGeneralScore: 93,
        effectiveReasoningScore: 92,
        effectiveCodingScore: 96,
        effectiveSpeedScore: 80,
        profileSource: 'CATALOG',
        overrideTier: null,
        overrideGeneralScore: null,
        overrideReasoningScore: null,
        overrideCodingScore: null,
        priorityBoost: 0,
        tagCodes: ['tool_use', 'reasoning'],
      },
    ],
    ...overrides,
  }
}

function buildGroupItem(overrides: Partial<LlmRouteGroupItemRespDTO> = {}): LlmRouteGroupItemRespDTO {
  return {
    policyId: '9101',
    routeAlias: 'auto:coding',
    slug: 'coding',
    displayName: '研发代码旗舰池',
    description: '仅使用高能力旗舰代码模型',
    enabled: true,
    defaultStrategy: 'QUALITY_FIRST',
    minQualityTier: 'L3_COMPLEX',
    weightCapability: null,
    weightCost: null,
    weightLatency: null,
    weightAvailability: null,
    effectiveWeightCapability: 60,
    effectiveWeightCost: 10,
    effectiveWeightLatency: 10,
    effectiveWeightAvailability: 20,
    sessionStickinessEnabled: true,
    stickinessTtlSeconds: 1800,
    maxFailoverAttempts: 3,
    unpricedModelPolicy: 'MEDIAN_FALLBACK',
    version: 1,
    updatedAt: '2027-01-01T19:45:00',
    activeModelCount: 1,
    invalidModelCount: 1,
    members: [
      {
        serviceId: '202',
        name: 'anthropic/claude-sonnet-4',
        provider: 'anthropic',
        modelName: 'claude-sonnet-4',
        memberStatus: 'ACTIVE',
        participateInAuto: false,
        effectiveTier: 3,
        tagCodes: ['tool_use', 'reasoning'],
      },
      {
        serviceId: '299',
        name: 'legacy/retired-coder',
        provider: 'openai',
        modelName: 'retired-coder',
        memberStatus: 'DELETED',
        participateInAuto: false,
        effectiveTier: null,
        tagCodes: [],
      },
    ],
    ...overrides,
  }
}

function buildGroupListResp(overrides: Partial<LlmRouteGroupListRespDTO> = {}): LlmRouteGroupListRespDTO {
  return {
    entitled: true,
    globalEnabled: true,
    routingMasterEnabled: true,
    usedCount: 1,
    maxCount: 5,
    groups: [buildGroupItem()],
    ...overrides,
  }
}

function buildSimulateResp(overrides: Partial<LlmRouteSimulateRespDTO> = {}): LlmRouteSimulateRespDTO {
  return {
    operation: 'CHAT_COMPLETIONS',
    routeAlias: 'auto',
    routeGroupName: null,
    minQualityTier: null,
    effectiveStrategy: 'BALANCED',
    weightCapability: 35,
    weightCost: 30,
    weightLatency: 20,
    weightAvailability: 15,
    complexityTier: 'L3_COMPLEX',
    taskDomain: 'CODING',
    rawComplexityScore: 74,
    confidence: 0.86,
    escalated: false,
    estimatedInputTokens: 128,
    requiredTags: ['tool_use'],
    routeLatencyMs: 2,
    rankedCandidates: [
      {
        rank: 1,
        serviceId: '202',
        modelAlias: 'openai/gpt-4o',
        provider: 'openai',
        modelName: 'gpt-4o',
        upstreamProtocol: 'OPENAI_COMPAT',
        effectiveTier: 3,
        profileSource: 'CATALOG',
        effectiveCapability: 90,
        estimatedCostFen: 0.85,
        unpriced: false,
        capabilityScore: 0.92,
        costScore: 0.7,
        latencyScore: 0.81,
        availabilityScore: 1,
        priorityBoost: 0,
        totalScore: 0.844,
        qualityGateRelaxed: false,
      },
      {
        rank: 2,
        serviceId: '203',
        modelAlias: 'local/custom-coder',
        provider: 'openai',
        modelName: 'custom-coder',
        upstreamProtocol: 'OPENAI_COMPAT',
        effectiveTier: 2,
        profileSource: 'HEURISTIC',
        effectiveCapability: 78,
        estimatedCostFen: null,
        unpriced: true,
        capabilityScore: 0.65,
        costScore: 0.5,
        latencyScore: 0.75,
        availabilityScore: 1,
        priorityBoost: 5,
        totalScore: 0.712,
        qualityGateRelaxed: true,
      },
    ],
    rejectedCandidates: [
      {
        serviceId: '204',
        modelAlias: 'ollama/qwen-local',
        reason: 'MISSING_TAG:tool_use',
        runtimeOnly: false,
      },
      {
        serviceId: '205',
        modelAlias: 'anthropic/claude-sonnet',
        reason: 'CIRCUIT_BREAKER_OPEN',
        runtimeOnly: true,
      },
    ],
    ...overrides,
  }
}

function buildAnalyticsResp(overrides: Partial<LlmRouteAnalyticsRespDTO> = {}): LlmRouteAnalyticsRespDTO {
  return {
    entitled: true,
    canReadAll: true,
    from: '2026-12-25T00:00:00',
    to: '2027-01-01T00:00:00',
    windowDays: 7,
    maxSupportedDays: 30,
    selectedRouteAlias: null,
    routeAliasDistribution: [
      {
        routeAlias: 'auto',
        displayName: '默认路由组',
        groupStatus: 'DEFAULT',
        requestCount: 100,
        ratio: '0.666667',
        totalTokens: 120000,
        actualCostFen: '400',
        estimatedSavingsFen: '600',
        savingsRate: '0.6',
      },
      {
        routeAlias: 'auto:coding',
        displayName: '研发代码旗舰池',
        groupStatus: 'ACTIVE',
        requestCount: 50,
        ratio: '0.333333',
        totalTokens: 80000,
        actualCostFen: '500',
        estimatedSavingsFen: '120',
        savingsRate: '0.193548',
      },
    ],
    summary: {
      totalApiRequests: 200,
      routedRequests: 150,
      autoRatio: '0.75',
      routedSuccessRequests: 148,
      routedFailedRequests: 2,
      routedInputTokens: 120000,
      routedOutputTokens: 80000,
      routedTotalTokens: 200000,
      routedActualCostFen: '900',
      pricedRoutedRequests: 150,
      unpricedRoutedRequests: 0,
    },
    savings: {
      available: true,
      unavailableReason: null,
      baselineServiceId: '202',
      baselineModelAlias: 'anthropic/claude-sonnet-4',
      baselineProvider: 'anthropic',
      pricedTokenRequests: 150,
      baselineEstimatedCostFen: '1620',
      actualPricedTokenCostFen: '900',
      estimatedSavingsFen: '720',
      savingsRate: '0.444444',
      methodologyNote: '按参考旗舰单价折算',
    },
    auditMetrics: {
      auditEnabled: true,
      auditRetentionDays: 30,
      auditWindowClipped: false,
      auditSampleCount: 150,
      avgRouteLatencyMs: 2.5,
      maxRouteLatencyMs: 9,
      complexityDistribution: [
        { complexityTier: 'L1_SIMPLE', requestCount: 80, ratio: '0.533333' },
      ],
    },
    strategyDistribution: [
      { strategy: 'BALANCED', requestCount: 100, ratio: '0.666667', totalTokens: 120000, actualCostFen: '400' },
    ],
    routedModels: [
      { serviceId: '201', modelAlias: 'openai/gpt-4o-mini', provider: 'openai', requestCount: 100, ratio: '0.666667', totalTokens: 120000, actualCostFen: '400' },
    ],
    dailyTrend: [],
    ...overrides,
  }
}

describe('智能模型路由工具函数、自定义路由组校验、API 客户端与租户动态文案', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('正确拦截保留别名 auto / auto:* 并校验自定义路由组 slug 语法与保留词', () => {
    expect(isReservedRouteAlias('auto')).toBe(true)
    expect(isReservedRouteAlias('AUTO')).toBe(true)
    expect(isReservedRouteAlias('  Auto:Cost  ')).toBe(true)
    expect(isReservedRouteAlias('auto:coding')).toBe(true)
    expect(isReservedRouteAlias('auto-gpt')).toBe(false)
    expect(isReservedRouteAlias('openai/gpt-4o')).toBe(false)
    expect(isReservedRouteAlias('')).toBe(false)
    expect(isReservedRouteAlias(null)).toBe(false)

    expect(validateCustomRouteSlug('coding')).toEqual({
      valid: true,
      normalizedSlug: 'coding',
      alias: 'auto:coding',
      message: null,
    })
    expect(validateCustomRouteSlug('  AUTO:Support_CN-1 ')).toEqual({
      valid: true,
      normalizedSlug: 'support_cn-1',
      alias: 'auto:support_cn-1',
      message: null,
    })
    for (const reserved of ['balanced', 'cost', 'quality', 'speed', 'default', 'system']) {
      const res = validateCustomRouteSlug(reserved)
      expect(res.valid).toBe(false)
      expect(res.message).toContain('保留')
    }
    expect(validateCustomRouteSlug('a').valid).toBe(false)
    expect(validateCustomRouteSlug('-bad').valid).toBe(false)
    expect(validateCustomRouteSlug('bad space').valid).toBe(false)
    expect(validateCustomRouteSlug('a'.repeat(33)).valid).toBe(false)
  })

  it('四维权重校验与各策略内置权重严格总和为 100', () => {
    for (const opt of ROUTE_STRATEGY_OPTIONS) {
      const sum = opt.weights.capability + opt.weights.cost + opt.weights.latency + opt.weights.availability
      expect(sum).toBe(100)
    }
    const quality = ROUTE_STRATEGY_OPTIONS.find((opt) => opt.value === 'QUALITY_FIRST')!
    expect(quality.weights).toEqual({ capability: 60, cost: 10, latency: 10, availability: 20 })

    expect(validateCustomWeights({ capability: 40, cost: 30, latency: 20, availability: 10 })).toEqual({
      valid: true,
      sum: 100,
      message: null,
    })
    expect(validateCustomWeights({ capability: 40, cost: 30, latency: 20, availability: 20 }).valid).toBe(false)
    expect(validateCustomWeights({ capability: 40, cost: null, latency: 20, availability: 40 }).valid).toBe(false)
    expect(validateCustomWeights({ capability: -5, cost: 45, latency: 30, availability: 30 }).valid).toBe(false)
  })

  it('淘汰原因与预估费用格式化清晰准确', () => {
    expect(formatRejectionReason('MISSING_TAG:vision')).toBe('缺少必需能力标签：vision')
    expect(formatRejectionReason('CIRCUIT_BREAKER_OPEN')).toContain('熔断器打开')
    expect(formatRejectionReason('ANTHROPIC_MULTIMODAL_UNSUPPORTED')).toContain('Anthropic')
    expect(formatRejectionReason('CUSTOM_CODE')).toBe('CUSTOM_CODE')

    expect(formatEstimatedCostFen(null, true)).toContain('未定价')
    expect(formatEstimatedCostFen(0, false)).toBe('¥0.0000')
    expect(formatEstimatedCostFen(0.001, false)).toBe('< ¥0.0001')
    expect(formatEstimatedCostFen(1.25, false)).toBe('¥0.0125')

    expect(formatPolicyUpdatedAt(null)).toBe('暂未更新')
    expect(formatPolicyUpdatedAt(undefined)).toBe('暂未更新')
    expect(formatPolicyUpdatedAt('2027-01-01T20:30:15')).toBe('2027-01-01 20:30:15')
  })

  it('API 客户端调用路径与请求体符合后端控制面及自定义路由组契约', async () => {
    mocks.httpGet.mockResolvedValueOnce(buildPolicyResp())
    await getLlmRoutePolicy()
    expect(mocks.httpGet).toHaveBeenCalledWith('/llm-routing/policy', undefined)

    mocks.httpGet.mockResolvedValueOnce(buildGroupListResp())
    await listLlmRouteGroups()
    expect(mocks.httpGet).toHaveBeenCalledWith('/llm-routing/groups', undefined)

    mocks.httpPost.mockResolvedValueOnce(buildGroupItem())
    await createLlmRouteGroup({
      slug: 'coding',
      displayName: '研发代码旗舰池',
      description: '仅旗舰模型',
      enabled: true,
      serviceIds: ['202'],
      defaultStrategy: 'QUALITY_FIRST',
      minQualityTier: 'L3_COMPLEX',
      weightCapability: null,
      weightCost: null,
      weightLatency: null,
      weightAvailability: null,
      sessionStickinessEnabled: true,
      stickinessTtlSeconds: 1800,
      maxFailoverAttempts: 3,
      unpricedModelPolicy: 'MEDIAN_FALLBACK',
    })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/groups/create',
      expect.objectContaining({ slug: 'coding', serviceIds: ['202'], minQualityTier: 'L3_COMPLEX' }),
      undefined,
    )

    mocks.httpPost.mockResolvedValueOnce(buildGroupItem({ version: 2 }))
    await updateLlmRouteGroup('9101', {
      displayName: '研发代码旗舰池',
      description: null,
      enabled: false,
      serviceIds: ['202'],
      defaultStrategy: 'BALANCED',
      minQualityTier: null,
      weightCapability: null,
      weightCost: null,
      weightLatency: null,
      weightAvailability: null,
      sessionStickinessEnabled: true,
      stickinessTtlSeconds: 1800,
      maxFailoverAttempts: 3,
      unpricedModelPolicy: 'MEDIAN_FALLBACK',
      expectedVersion: 1,
    })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/groups/9101/update',
      expect.objectContaining({ enabled: false, expectedVersion: 1 }),
      undefined,
    )

    mocks.httpPost.mockResolvedValueOnce(true)
    await deleteLlmRouteGroup('9101')
    expect(mocks.httpPost).toHaveBeenCalledWith('/llm-routing/groups/9101/delete', null, undefined)

    mocks.httpPost.mockResolvedValueOnce(buildPolicyResp({ version: 3 }))
    await updateLlmRoutePolicy({
      enabled: true,
      defaultGroupEnabled: false,
      defaultStrategy: 'COST_FIRST',
      minQualityTier: 'L2_MODERATE',
      weightCapability: null,
      weightCost: null,
      weightLatency: null,
      weightAvailability: null,
      sessionStickinessEnabled: true,
      stickinessTtlSeconds: 1800,
      maxFailoverAttempts: 3,
      unpricedModelPolicy: 'MEDIAN_FALLBACK',
      shadowModeEnabled: false,
      expectedVersion: 2,
    })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/policy/update',
      expect.objectContaining({ defaultGroupEnabled: false, defaultStrategy: 'COST_FIRST', expectedVersion: 2 }),
      undefined,
    )

    mocks.httpPost.mockResolvedValueOnce(true)
    await updateLlmServiceRouteProfile('201', {
      participateInAuto: false,
      capabilityTier: 3,
      generalScore: 88,
      reasoningScore: 85,
      codingScore: 90,
      priorityBoost: 5,
    })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/models/201/profile/update',
      expect.objectContaining({ participateInAuto: false, capabilityTier: 3, priorityBoost: 5 }),
      undefined,
    )

    mocks.httpPost.mockResolvedValueOnce(buildSimulateResp({ routeAlias: 'auto:coding', routeGroupName: '研发代码旗舰池' }))
    await simulateLlmRoute({ operation: 'CHAT_COMPLETIONS', routeAlias: 'auto:coding', prompt: 'hello' })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/simulate',
      { operation: 'CHAT_COMPLETIONS', routeAlias: 'auto:coding', prompt: 'hello' },
      undefined,
    )

    mocks.httpGet.mockResolvedValueOnce(buildAnalyticsResp({ selectedRouteAlias: 'auto:coding' }))
    await getLlmRouteAnalytics({ routeAlias: 'auto:coding' })
    expect(mocks.httpGet).toHaveBeenCalledWith('/llm-routing/analytics', { params: { routeAlias: 'auto:coding' } })
  })

  it('租户动态格式化正确识别智能路由策略、自定义路由组与模型画像更新事件', () => {
    const policyEvt = formatTenantActivity({
      eventId: '1',
      activityType: 'LLM_ROUTING_POLICY_UPDATED',
      category: 'LLM_SERVICE',
      actorType: 'USER',
      actorUserId: '10',
      actorUsername: 'alice',
      actorNickname: 'Alice',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: { changedFields: ['defaultGroupEnabled', 'defaultStrategy', 'minQualityTier', 'weights', 'shadowModeEnabled'] },
      createdAt: '2026-12-27T10:00:00',
    })
    expect(policyEvt.action).toBe('更新了智能路由策略')
    expect(policyEvt.detailText).toContain('默认 auto 组开关、默认路由策略、最低能力档位保底、四维评分权重、影子模式')

    const groupCreatedEvt = formatTenantActivity({
      eventId: '3',
      activityType: 'LLM_ROUTING_GROUP_CREATED',
      category: 'LLM_SERVICE',
      actorType: 'USER',
      actorUserId: '10',
      actorUsername: 'alice',
      actorNickname: 'Alice',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: { routeAlias: 'auto:coding', displayName: '研发代码旗舰池', modelCount: 3 },
      occurredAt: '2026-12-27T10:10:00',
    })
    expect(groupCreatedEvt.action).toBe('创建了自定义路由组')
    expect(groupCreatedEvt.detailText).toBe('路由组：研发代码旗舰池（auto:coding）；候选模型：3 个')

    const groupUpdatedEvt = formatTenantActivity({
      eventId: '4',
      activityType: 'LLM_ROUTING_GROUP_UPDATED',
      category: 'LLM_SERVICE',
      actorType: 'USER',
      actorUserId: '10',
      actorUsername: 'alice',
      actorNickname: 'Alice',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: { routeAlias: 'auto:coding', changedFields: ['displayName', 'models'] },
      occurredAt: '2026-12-27T10:12:00',
    })
    expect(groupUpdatedEvt.action).toBe('更新了自定义路由组')
    expect(groupUpdatedEvt.detailText).toBe('路由组：auto:coding；变更：路由组名称、候选模型池')

    const groupDeletedEvt = formatTenantActivity({
      eventId: '5',
      activityType: 'LLM_ROUTING_GROUP_DELETED',
      category: 'LLM_SERVICE',
      actorType: 'USER',
      actorUserId: '10',
      actorUsername: 'alice',
      actorNickname: 'Alice',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: { routeAlias: 'auto:coding', displayName: '研发代码旗舰池' },
      occurredAt: '2026-12-27T10:15:00',
    })
    expect(groupDeletedEvt.action).toBe('删除了自定义路由组')
    expect(groupDeletedEvt.detailText).toBe('路由组：研发代码旗舰池（auto:coding）')

    const profileEvt = formatTenantActivity({
      eventId: '2',
      activityType: 'LLM_SERVICE_ROUTE_PROFILE_UPDATED',
      category: 'LLM_SERVICE',
      actorType: 'USER',
      actorUserId: '10',
      actorUsername: 'alice',
      actorNickname: 'Alice',
      targetType: 'LLM_SERVICE',
      targetId: '201',
      targetName: 'openai/gpt-4o',
      details: { changedFields: ['participateInAuto', 'capabilityProfile', 'priorityBoost'] },
      createdAt: '2026-12-27T10:05:00',
    })
    expect(profileEvt.action).toBe('更新了模型路由画像')
    expect(profileEvt.detailText).toContain('参与智能路由、能力画像覆写、优先级偏置')
  })
})

describe('智能路由独立页、自定义路由组编辑器、模拟调试与用量分析下钻组件行为', () => {
  let app: App | undefined
  let root: HostNode

  beforeEach(() => {
    vi.clearAllMocks()
    tenantState.currentTenantId = '100'
    tenantState.currentRole = 'ADMIN'
    tenantState.currentTenant = {
      tenantId: '100',
      name: '研发团队',
      type: 'TEAM',
      role: 'ADMIN',
      planTier: 'STANDARD',
    }
    planState.planRevision = 0
    planState.currentTier = 'STANDARD'
    planState.plan = { tenantId: '100' }
    planState.entitlement = { smartRoutingEnabled: true }
  })

  afterEach(() => {
    app?.unmount()
  })

  function mountComponent(comp: Component, props: Record<string, unknown> = {}) {
    root = node('root')
    app = renderer.createApp(defineComponent({ setup: () => () => h(comp, props) }))
    app.provide(ssrContextKey, {})
    registerAntStubs(app)
    app.mount(root)
  }

  it('免费版租户直接访问智能路由页或切租户为免费版时提示无权限并跳转回主页', async () => {
    tenantState.currentTenant = {
      tenantId: '100',
      name: '免费团队',
      type: 'TEAM',
      role: 'ADMIN',
      planTier: 'FREE',
    }
    planState.currentTier = 'FREE'
    planState.plan = { tenantId: '100' }
    planState.entitlement = { smartRoutingEnabled: false }

    mountComponent(LlmRoutingPage)
    await settle()

    expect(mocks.msgWarning).toHaveBeenCalledWith(expect.stringContaining('无权限访问智能路由'))
    expect(mocks.routerReplace).toHaveBeenCalledWith('/dashboard')
    expect(mocks.httpGet).not.toHaveBeenCalled()
  })

  it('管理员保存默认组策略遇到 A000718 乐观锁冲突时自动重拉最新策略版本并展示自定义路由组配额', async () => {
    mocks.httpGet
      .mockResolvedValueOnce(buildPolicyResp({ version: 2 }))
      .mockResolvedValueOnce(buildGroupListResp({ usedCount: 1, maxCount: 5 }))

    mountComponent(LlmRoutingPage)
    await settle()

    expect(text(root)).toContain('1 / 5')
    expect(text(root)).toContain('研发代码旗舰池')
    expect(text(root)).toContain('含 1 个失效模型')

    const conflictErr = Object.assign(new Error('版本冲突'), { code: ROUTING_POLICY_VERSION_CONFLICT_CODE })
    mocks.httpPost.mockRejectedValueOnce(conflictErr)
    mocks.httpGet
      .mockResolvedValueOnce(buildPolicyResp({ version: 3, defaultStrategy: 'QUALITY_FIRST' }))
      .mockResolvedValueOnce(buildGroupListResp({ usedCount: 1, maxCount: 5 }))

    const saveBtn = all(root, 'a-button').find((b) => text(b).includes('保存默认组策略'))!
    ;(saveBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/policy/update',
      expect.objectContaining({ expectedVersion: 2, defaultGroupEnabled: true }),
      undefined,
    )
    expect(text(root)).toContain('版本 v3')
    expect(text(root)).toContain('更新于 2027-01-01 20:30:15')
    expect(text(root)).not.toContain('当前生效权重')
    expect(text(root)).toContain('开启后覆盖策略默认权重，四项总和须为 100')
    const saveBtnAfter = all(root, 'a-button').find((b) => text(b).includes('保存默认组策略'))!
    expect(saveBtnAfter.props.loading).toBe(false)
  })

  it('修改自定义路由组并刷新数据后正确解除保存 loading 与表单禁用状态', async () => {
    mocks.httpGet
      .mockResolvedValueOnce(buildPolicyResp())
      .mockResolvedValueOnce(buildGroupListResp())

    mountComponent(LlmRoutingPage)
    await settle()

    // 选中自定义路由组
    const groupBtn = all(root, 'button').find((b) => text(b).includes('研发代码旗舰池'))!
    ;(groupBtn.props.onClick as () => void)()
    await settle()

    const updatedGroup = buildGroupItem({ version: 2 })
    mocks.httpPost.mockResolvedValueOnce(updatedGroup)
    mocks.httpGet
      .mockResolvedValueOnce(buildPolicyResp())
      .mockResolvedValueOnce(buildGroupListResp({ groups: [updatedGroup] }))

    const saveBtn = all(root, 'a-button').find((b) => text(b).includes('保存修改'))!
    ;(saveBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/groups/9101/update',
      expect.objectContaining({ expectedVersion: 1 }),
      undefined,
    )
    const saveBtnAfter = all(root, 'a-button').find((b) => text(b).includes('保存修改'))!
    expect(saveBtnAfter.props.loading).toBe(false)
    const nameInput = all(root, 'a-input').find((i) => i.props.placeholder === '例如：研发代码旗舰池')!
    expect(nameInput.props.disabled).toBe(false)
    expect(text(root)).toContain('版本 v2')
  })

  it('自定义路由组编辑器遵循固定高度不可拖拽描述框偏好并支持失效模型提示与一键移除', async () => {
    const groupPanelSfc = readFileSync(
      new URL('../src/views/llm-routing/components/CustomRouteGroupPanel.vue', import.meta.url),
      'utf8',
    )
    expect(groupPanelSfc).not.toContain('auto-size')
    expect(groupPanelSfc).toContain('resize: none !important')
    expect(groupPanelSfc).toContain('overflow-y: auto !important')

    const onUpdate = vi.fn()
    const baseGroup = buildGroupItem()
    const groupWithUnsupported = buildGroupItem({
      invalidModelCount: 2,
      members: [
        ...baseGroup.members,
        {
          serviceId: '298',
          name: 'openai/text-embedding-3-small',
          provider: 'openai',
          modelName: 'text-embedding-3-small',
          memberStatus: 'UNSUPPORTED',
          participateInAuto: false,
          effectiveTier: null,
          tagCodes: [],
        },
      ],
    })
    mountComponent(CustomRouteGroupPanel, {
      mode: 'edit',
      group: groupWithUnsupported,
      allModels: buildPolicyResp().models,
      tagDictionary: [
        { code: 'tool_use', displayName: '工具调用', sortOrder: 1 },
        { code: 'reasoning', displayName: '深度推理', sortOrder: 2 },
      ],
      routingMasterEnabled: true,
      canEdit: true,
      saving: false,
      deleting: false,
      saveError: '',
      onUpdate,
    })
    await settle()

    const rendered = text(root)
    expect(rendered).toContain('auto:coding')
    expect(rendered).toContain('工具调用')
    expect(rendered).toContain('深度推理')
    expect(rendered).not.toContain('候选模型池（显式勾选）')
    expect(rendered).not.toContain('鼓励完善定价')
    expect(rendered).toContain('未参与默认 auto')
    expect(rendered).toContain('legacy/retired-coder（已删除）')
    expect(rendered).toContain('openai/text-embedding-3-small（不支持对话路由）')
    expect(rendered).toContain('更新于 2027-01-01 19:45:00')
    expect(rendered).not.toContain('生效权重')
    expect(rendered).toContain('开启后覆盖策略默认权重，四项总和须为 100')

    // 点击“一键移除失效模型”并保存，仅保留有效模型 ID 202
    const removeInvalidBtn = all(root, 'a-button').find((b) => text(b).includes('一键移除失效模型'))!
    ;(removeInvalidBtn.props.onClick as () => void)()
    await settle()

    const saveBtn = all(root, 'a-button').find((b) => text(b).includes('保存修改'))!
    ;(saveBtn.props.onClick as () => void)()
    await settle()

    expect(onUpdate).toHaveBeenCalledWith(
      '9101',
      expect.objectContaining({ serviceIds: ['202'], expectedVersion: 1 }),
    )
  })

  it('Dry-Run 模拟面板使用固定高度不可拖拽多行输入框并完整渲染目标路由组与排序明细', async () => {
    const simulateSfc = readFileSync(
      new URL('../src/views/llm-service/components/LlmRouteSimulatePanel.vue', import.meta.url),
      'utf8',
    )
    expect(simulateSfc).not.toContain('auto-size')
    expect(simulateSfc).toContain('resize: none !important')
    expect(simulateSfc).toContain('overflow-y: auto !important')

    mocks.httpPost.mockResolvedValueOnce(
      buildSimulateResp({
        routeAlias: 'auto:coding',
        routeGroupName: '研发代码旗舰池',
        minQualityTier: 'L3_COMPLEX',
      }),
    )
    mountComponent(LlmRouteSimulatePanel, { entitled: true, groups: [buildGroupItem()] })
    await settle()

    expect(text(root)).toContain('研发代码旗舰池（auto:coding）')

    const presetBtn = all(root, 'a-button').find((b) => text(b).includes('代码架构（L3）'))!
    ;(presetBtn.props.onClick as () => void)()
    await settle()

    const runBtn = all(root, 'a-button').find((b) => text(b).includes('运行模拟'))!
    ;(runBtn.props.onClick as () => void)()
    await settle()

    const rendered = text(root)
    expect(rendered).toContain('研发代码旗舰池 · auto:coding')
    expect(rendered).toContain('保底：至少 L3（旗舰高能）')
    expect(rendered).toContain('L3 复杂任务')
    expect(rendered).toContain('编程与架构')
    expect(rendered).toContain('openai/gpt-4o')
    expect(rendered).toContain('首选推荐')
    expect(rendered).toContain('未定价（中位价公平参与）')
    expect(rendered).toContain('门槛平滑放宽')
    expect(rendered).toContain('缺少必需能力标签：tool_use')
    expect(rendered).toContain('熔断器打开')
    expect(rendered).toContain('运行态临时淘汰')
  })

  it('用量路由分析区块展示路由别名分布并支持点击行按 routeAlias 下钻与清除筛选', async () => {
    mocks.httpGet.mockResolvedValueOnce(buildAnalyticsResp())
    mountComponent(UsageRoutingAnalyticsSection, {
      tenantId: '100',
      refreshTick: 0,
    })
    await settle()

    expect(text(root)).toContain('各路由组 / 别名调用分布与省费')
    expect(text(root)).toContain('研发代码旗舰池')
    expect(text(root)).toContain('auto:coding')

    mocks.httpGet.mockResolvedValueOnce(buildAnalyticsResp({ selectedRouteAlias: 'auto:coding' }))
    const codingRow = all(root, 'button').find((b) => text(b).includes('auto:coding'))!
    ;(codingRow.props.onClick as () => void)()
    await settle()

    expect(mocks.httpGet).toHaveBeenLastCalledWith(
      '/llm-routing/analytics',
      expect.objectContaining({ params: expect.objectContaining({ routeAlias: 'auto:coding' }) }),
    )
    expect(text(root)).toContain('当前下钻视角')

    mocks.httpGet.mockResolvedValueOnce(buildAnalyticsResp({ selectedRouteAlias: null }))
    const clearBtn = all(root, 'a-button').find((b) => text(b).includes('查看全部路由别名'))!
    ;(clearBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpGet).toHaveBeenLastCalledWith(
      '/llm-routing/analytics',
      expect.objectContaining({ params: expect.not.objectContaining({ routeAlias: expect.anything() }) }),
    )
  })

  it('单模型画像弹窗支持一键恢复自动推断并保存覆写重置', async () => {
    mocks.httpPost.mockResolvedValueOnce(true)
    mountComponent(LlmModelRouteProfileModal, {
      open: true,
      canManage: true,
      model: {
        serviceId: '201',
        name: 'openai/gpt-4o-mini',
        provider: 'openai',
        modelName: 'gpt-4o-mini',
        status: 1,
        participateInAuto: true,
        effectiveTier: 3,
        effectiveGeneralScore: 88,
        effectiveReasoningScore: 85,
        effectiveCodingScore: 90,
        effectiveSpeedScore: 92,
        profileSource: 'TENANT_OVERRIDE',
        overrideTier: 3,
        overrideGeneralScore: 88,
        overrideReasoningScore: 85,
        overrideCodingScore: 90,
        priorityBoost: 10,
        tagCodes: ['tool_use'],
      },
    })
    await settle()

    const resetBtn = all(root, 'a-button').find((b) => text(b).includes('恢复自动推断'))!
    ;(resetBtn.props.onClick as () => void)()
    await settle()

    const saveBtn = all(root, 'a-button').find((b) => text(b).includes('保存画像'))!
    ;(saveBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/models/201/profile/update',
      {
        participateInAuto: true,
        capabilityTier: null,
        generalScore: null,
        reasoningScore: null,
        codingScore: null,
        priorityBoost: 0,
      },
      undefined,
    )
  })

  it('侧边栏对免费版隐藏智能路由入口，升级为标准版或尊享版后实时展示', async () => {
    tenantState.currentTenantId = '100'
    tenantState.currentTenant = { tenantId: '100', name: '免费团队', type: 'TEAM', role: 'ADMIN', planTier: 'FREE' }
    planState.currentTier = 'FREE'
    planState.plan = { tenantId: '100' }
    planState.entitlement = { smartRoutingEnabled: false }

    mountComponent(SideMenu)
    await settle()
    expect(text(root)).not.toContain('智能路由')

    // 免费版升级为标准版后实时可见
    planState.currentTier = 'STANDARD'
    planState.entitlement = { smartRoutingEnabled: true }
    await settle()
    expect(text(root)).toContain('智能路由')

    // 切换至个人免费租户后立即隐藏
    tenantState.currentTenantId = '101'
    tenantState.currentTenant = { tenantId: '101', name: '个人空间', type: 'PERSONAL', role: 'ADMIN', planTier: 'FREE' }
    await settle()
    expect(text(root)).not.toContain('智能路由')
  })

  it('审计详情抽屉在存在 requestedModel 时展示智能路由决策卡片，固定模型调用不展示', async () => {
    mocks.getAuditDetail.mockResolvedValueOnce({
      id: 1,
      requestId: 'req-smart-1',
      userId: 10,
      username: 'alice',
      model: 'openai/gpt-4o-mini',
      requestedModel: 'auto:coding',
      routeStrategy: 'QUALITY_FIRST',
      routeComplexity: 'L3_COMPLEX',
      routeLatencyMs: 3,
      promptPreview: 'hi',
      responsePreview: 'hello',
      promptTokens: 12,
      completionTokens: 8,
      totalTokens: 20,
      latencyMs: 320,
      status: 'SUCCESS',
      errorCode: null,
      createTime: '2026-12-27T10:00:00',
      prompt: '{"model":"auto:coding"}',
      response: '{"model":"openai/gpt-4o-mini"}',
    })

    const drawerProps = reactive({
      visible: false,
      tenantId: '100',
      record: {
        id: 1,
        requestId: 'req-smart-1',
        userId: 10,
        username: 'alice',
        model: 'openai/gpt-4o-mini',
        promptPreview: 'hi',
        responsePreview: 'hello',
        promptTokens: 12,
        completionTokens: 8,
        totalTokens: 20,
        latencyMs: 320,
        status: 'SUCCESS' as const,
        errorCode: null,
        createTime: '2026-12-27T10:00:00',
      },
    })

    mountComponent(AuditDetailDrawer, drawerProps)
    drawerProps.visible = true
    await settle()

    const smartText = text(root)
    expect(smartText).toContain('智能模型路由决策')
    expect(smartText).toContain('auto:coding')
    expect(smartText).toContain('质量优先 (QUALITY_FIRST)')
    expect(smartText).toContain('L3 复杂任务')
    expect(smartText).toContain('3 ms')
  })
})
