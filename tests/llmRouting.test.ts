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
  formatRejectionReason,
  isReservedRouteAlias,
  validateCustomWeights,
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

const tenantState = reactive({
  currentTenantId: '100' as string | null,
})

const planState = reactive({
  planRevision: 0,
  currentTier: 'STANDARD' as 'FREE' | 'STANDARD' | 'PREMIUM',
  openUpgradeModal: mocks.openUpgradeModal,
})

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenantState }))
vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => planState }))
vi.mock('ant-design-vue', () => ({
  message: {
    success: (...args: unknown[]) => mocks.msgSuccess(...args),
    warning: (...args: unknown[]) => mocks.msgWarning(...args),
    error: (...args: unknown[]) => mocks.msgError(...args),
    info: vi.fn(),
  },
}))
vi.mock('@/components/ProviderLogo.vue', () => ({
  default: { inheritAttrs: false, setup: () => () => h('provider-logo') },
}))

import {
  getLlmRoutePolicy,
  simulateLlmRoute,
  updateLlmRoutePolicy,
  updateLlmServiceRouteProfile,
} from '../src/api/llmRouting'
import LlmRoutingDrawer from '../src/views/llm-service/components/LlmRoutingDrawer.vue'
import LlmModelRouteProfileModal from '../src/views/llm-service/components/LlmModelRouteProfileModal.vue'
import LlmRouteSimulatePanel from '../src/views/llm-service/components/LlmRouteSimulatePanel.vue'
import AuditDetailDrawer from '../src/views/audit/AuditDetailDrawer.vue'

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
attachSfcRender(LlmRoutingDrawer, '../src/views/llm-service/components/LlmRoutingDrawer.vue', 'llmRoutingDrawer')
attachSfcRender(AuditDetailDrawer, '../src/views/audit/AuditDetailDrawer.vue', 'auditDetailDrawer')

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
  for (const tag of [
    'a-drawer', 'a-modal', 'a-tabs', 'a-tab-pane', 'a-form', 'a-form-item',
    'a-switch', 'a-input-number', 'a-select', 'a-select-option', 'a-radio-group',
    'a-radio-button', 'a-radio', 'a-checkbox', 'a-textarea', 'a-button',
    'a-tag', 'a-alert', 'a-skeleton', 'a-spin', 'a-empty',
  ]) {
    app.component(tag, defineComponent({
      inheritAttrs: false,
      setup(_, { attrs, slots }) {
        return () => h(tag, attrs, [
          ...(slots.tab ? slots.tab() : []),
          ...(slots.default ? slots.default() : []),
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
    defaultStrategy: 'BALANCED',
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
    ],
    ...overrides,
  }
}

function buildSimulateResp(overrides: Partial<LlmRouteSimulateRespDTO> = {}): LlmRouteSimulateRespDTO {
  return {
    operation: 'CHAT_COMPLETIONS',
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

describe('智能模型路由工具函数、API 客户端与租户动态文案', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('正确拦截保留别名 auto / auto:* 并放行正常模型名', () => {
    expect(isReservedRouteAlias('auto')).toBe(true)
    expect(isReservedRouteAlias('AUTO')).toBe(true)
    expect(isReservedRouteAlias('  Auto:Cost  ')).toBe(true)
    expect(isReservedRouteAlias('auto:quality')).toBe(true)
    expect(isReservedRouteAlias('auto-gpt')).toBe(false)
    expect(isReservedRouteAlias('openai/gpt-4o')).toBe(false)
    expect(isReservedRouteAlias('')).toBe(false)
    expect(isReservedRouteAlias(null)).toBe(false)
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
  })

  it('API 客户端调用路径与请求体符合后端控制面契约', async () => {
    mocks.httpGet.mockResolvedValueOnce(buildPolicyResp())
    await getLlmRoutePolicy()
    expect(mocks.httpGet).toHaveBeenCalledWith('/llm-routing/policy', undefined)

    mocks.httpPost.mockResolvedValueOnce(buildPolicyResp({ version: 3 }))
    await updateLlmRoutePolicy({
      enabled: true,
      defaultStrategy: 'COST_FIRST',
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
      expect.objectContaining({ defaultStrategy: 'COST_FIRST', expectedVersion: 2 }),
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

    mocks.httpPost.mockResolvedValueOnce(buildSimulateResp())
    await simulateLlmRoute({ operation: 'CHAT_COMPLETIONS', prompt: 'hello' })
    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/simulate',
      { operation: 'CHAT_COMPLETIONS', prompt: 'hello' },
      undefined,
    )
  })

  it('租户动态格式化正确识别智能路由策略与模型画像更新事件', () => {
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
      details: { changedFields: ['defaultStrategy', 'weights', 'shadowModeEnabled'] },
      createdAt: '2026-12-27T10:00:00',
    })
    expect(policyEvt.action).toBe('更新了智能路由策略')
    expect(policyEvt.detailText).toContain('默认路由策略、四维评分权重、影子模式')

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

describe('智能路由控制面、Dry-Run 模拟与审计详情组件行为', () => {
  let app: App | undefined
  let root: HostNode

  beforeEach(() => {
    vi.clearAllMocks()
    tenantState.currentTenantId = '100'
    planState.planRevision = 0
    planState.currentTier = 'STANDARD'
  })

  afterEach(() => {
    app?.unmount()
  })

  function mountComponent(comp: Component, props: Record<string, unknown>) {
    root = node('root')
    app = renderer.createApp(defineComponent({ setup: () => () => h(comp, props) }))
    app.provide(ssrContextKey, {})
    registerAntStubs(app)
    app.mount(root)
  }

  it('免费版租户打开智能路由抽屉时展示升级引导并触发升级弹窗，不展示保存按钮', async () => {
    mocks.httpGet.mockResolvedValueOnce(buildPolicyResp({ entitled: false, enabled: false }))
    mountComponent(LlmRoutingDrawer, { visible: true, tenantId: '100', canManage: true })
    await settle()

    const fullText = text(root)
    expect(fullText).toContain('当前为免费版方案，暂未开放智能模型路由能力')
    expect(fullText).not.toContain('保存策略')

    const upgradeBtn = all(root, 'a-button').find((b) => text(b).includes('升级至标准版'))!
    ;(upgradeBtn.props.onClick as () => void)()
    expect(mocks.openUpgradeModal).toHaveBeenCalledWith('STANDARD')
  })

  it('管理员保存策略遇到 A000718 乐观锁冲突时自动重拉最新策略版本', async () => {
    mocks.httpGet.mockResolvedValueOnce(buildPolicyResp({ version: 2 }))
    mountComponent(LlmRoutingDrawer, { visible: true, tenantId: '100', canManage: true })
    await settle()

    const conflictErr = Object.assign(new Error('版本冲突'), { code: ROUTING_POLICY_VERSION_CONFLICT_CODE })
    mocks.httpPost.mockRejectedValueOnce(conflictErr)
    mocks.httpGet.mockResolvedValueOnce(buildPolicyResp({ version: 3, defaultStrategy: 'QUALITY_FIRST' }))

    const saveBtn = all(root, 'a-button').find((b) => text(b).includes('保存策略'))!
    ;(saveBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/policy/update',
      expect.objectContaining({ expectedVersion: 2 }),
      undefined,
    )
    expect(mocks.httpGet).toHaveBeenCalledTimes(2)
    expect(text(root)).toContain('版本 v3')
  })

  it('Dry-Run 模拟面板使用固定高度不可拖拽多行输入框并完整渲染排序与淘汰明细', async () => {
    const simulateSfc = readFileSync(
      new URL('../src/views/llm-service/components/LlmRouteSimulatePanel.vue', import.meta.url),
      'utf8',
    )
    expect(simulateSfc).not.toContain('auto-size')
    expect(simulateSfc).toContain('resize: none !important')
    expect(simulateSfc).toContain('overflow-y: auto !important')

    mocks.httpPost.mockResolvedValueOnce(buildSimulateResp())
    mountComponent(LlmRouteSimulatePanel, { entitled: true })
    await settle()

    // 先点击预设按钮填入 Prompt，再运行模拟
    const presetBtn = all(root, 'a-button').find((b) => text(b).includes('代码架构（L3）'))!
    ;(presetBtn.props.onClick as () => void)()
    await settle()

    const runBtn = all(root, 'a-button').find((b) => text(b).includes('运行模拟'))!
    ;(runBtn.props.onClick as () => void)()
    await settle()

    expect(mocks.httpPost).toHaveBeenCalledWith(
      '/llm-routing/simulate',
      expect.objectContaining({ operation: 'CHAT_COMPLETIONS', hasTools: true }),
      undefined,
    )

    const rendered = text(root)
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

  it('Dry-Run 模拟面板在 HYBRID 与 SHADOW_COMPARE 模式下清晰展示分类来源与语义原型对比洞察', async () => {
    mocks.httpPost.mockResolvedValueOnce(
      buildSimulateResp({
        classifierMode: 'HYBRID',
        classificationSource: 'SEMANTIC_HYBRID',
        classifyLatencyMs: 5,
        semanticInsight: {
          observedOnly: false,
          heuristicTier: 'L1_SIMPLE',
          heuristicDomain: 'GENERAL',
          semanticTier: 'L3_COMPLEX',
          semanticDomain: 'CODING',
          agreedWithHeuristic: false,
          topSimilarity: 0.91,
          tierProbability: 0.95,
          margin: 0.88,
          matchedAnchorId: 'l3-concurrency-1',
          matchedAnchorCategory: '底层并发与锁机制',
          abstained: false,
        },
      }),
    )
    mountComponent(LlmRouteSimulatePanel, { entitled: true })
    await settle()

    const presetBtn = all(root, 'a-button').find((b) => text(b).includes('代码架构（L3）'))!
    ;(presetBtn.props.onClick as () => void)()
    await settle()

    const runBtn = all(root, 'a-button').find((b) => text(b).includes('运行模拟'))!
    ;(runBtn.props.onClick as () => void)()
    await settle()

    const hybridText = text(root)
    expect(hybridText).toContain('本地语义融合')
    expect(hybridText).toContain('语义混合模式')
    expect(hybridText).toContain('分类 5 ms')
    expect(hybridText).toContain('语义已修正判定')
    expect(hybridText).toContain('底层并发与锁机制')
    expect(hybridText).toContain('相似度 91%')

    mocks.httpPost.mockResolvedValueOnce(
      buildSimulateResp({
        classifierMode: 'SHADOW_COMPARE',
        classificationSource: 'HEURISTIC',
        classifyLatencyMs: 1,
        semanticInsight: {
          observedOnly: true,
          heuristicTier: 'L1_SIMPLE',
          heuristicDomain: 'GENERAL',
          semanticTier: 'L3_COMPLEX',
          semanticDomain: 'CODING',
          agreedWithHeuristic: false,
          topSimilarity: 0.86,
          tierProbability: 0.92,
          margin: 0.81,
          matchedAnchorId: 'l3-arch-1',
          matchedAnchorCategory: '高并发系统架构设计',
          abstained: false,
        },
      }),
    )
    ;(runBtn.props.onClick as () => void)()
    await settle()

    const shadowText = text(root)
    expect(shadowText).toContain('启发式规则')
    expect(shadowText).toContain('语义影子双跑')
    expect(shadowText).toContain('旁路双跑观测 · 未影响决策')
    expect(shadowText).toContain('高并发系统架构设计')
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

  it('审计详情抽屉在存在 requestedModel 时展示智能路由决策卡片，固定模型调用不展示', async () => {
    mocks.getAuditDetail.mockResolvedValueOnce({
      id: 1,
      requestId: 'req-smart-1',
      userId: 10,
      username: 'alice',
      model: 'openai/gpt-4o-mini',
      requestedModel: 'auto:cost',
      routeStrategy: 'COST_FIRST',
      routeComplexity: 'L1_SIMPLE',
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
      prompt: '{"model":"auto:cost"}',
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
    expect(smartText).toContain('auto:cost')
    expect(smartText).toContain('成本优先 (COST_FIRST)')
    expect(smartText).toContain('L1 简单任务')
    expect(smartText).toContain('3 ms')
  })
})
