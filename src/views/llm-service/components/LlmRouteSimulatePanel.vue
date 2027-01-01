<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import { ExperimentOutlined, ThunderboltOutlined } from '@ant-design/icons-vue'
import { simulateLlmRoute } from '@/api/llmRouting'
import type { TagInfo } from '@/types/llmService'
import {
  CAPABILITY_TIER_LABELS,
  CLASSIFICATION_SOURCE_META,
  CLASSIFIER_MODE_LABELS,
  COMPLEXITY_TIER_META,
  MIN_QUALITY_TIER_LABELS,
  PROFILE_SOURCE_META,
  ROUTE_STRATEGY_LABELS,
  ROUTE_STRATEGY_OPTIONS,
  TASK_DOMAIN_LABELS,
  formatEstimatedCostFen,
  formatRejectionReason,
  type LlmRouteGroupItemRespDTO,
  type LlmRouteSimulateRespDTO,
  type ReasoningEffort,
  type RouteSimulateOperation,
  type RouteStrategy,
} from '@/types/llmRouting'

const props = defineProps<{
  entitled: boolean
  groups?: LlmRouteGroupItemRespDTO[]
  tagDictionary?: TagInfo[]
}>()

const emit = defineEmits<{
  (e: 'upgrade'): void
}>()

const simulating = ref(false)
const result = ref<LlmRouteSimulateRespDTO | null>(null)

const form = reactive({
  operation: 'CHAT_COMPLETIONS' as RouteSimulateOperation,
  routeAlias: 'auto',
  strategy: undefined as RouteStrategy | undefined,
  prompt: '',
  systemPrompt: '',
  stream: false,
  hasTools: false,
  hasImage: false,
  structuredOutput: false,
  reasoningEffort: undefined as ReasoningEffort | undefined,
  maxOutputTokens: null as number | null,
})

const SIMULATE_PRESETS = [
  {
    label: '简单问答（L1）',
    prompt: '你好，请用一句话介绍什么是 HTTP 协议。',
    systemPrompt: '',
    hasTools: false,
    hasImage: false,
    structuredOutput: false,
    reasoningEffort: undefined as ReasoningEffort | undefined,
  },
  {
    label: '代码架构（L3）',
    prompt: '请用 TypeScript 设计一个支持取消、超时、并发上限和指数退避重试的异步任务调度器，并给出完整的边界条件处理说明。',
    systemPrompt: '你是资深前端架构师，回答需要附带关键类型定义与复杂度分析。',
    hasTools: true,
    hasImage: false,
    structuredOutput: false,
    reasoningEffort: undefined as ReasoningEffort | undefined,
  },
  {
    label: '深度推理（L4）',
    prompt: '请严格证明：任意大于 2 的偶数若满足哥德巴赫分拆的下界估计条件，在素数定理框架下应如何推导渐近计数公式？请分步推导并指出每一步的误差阶。',
    systemPrompt: '',
    hasTools: false,
    hasImage: false,
    structuredOutput: false,
    reasoningEffort: 'high' as ReasoningEffort,
  },
]

function applyPreset(preset: typeof SIMULATE_PRESETS[number]) {
  form.prompt = preset.prompt
  form.systemPrompt = preset.systemPrompt
  form.hasTools = preset.hasTools
  form.hasImage = preset.hasImage
  form.structuredOutput = preset.structuredOutput
  form.reasoningEffort = preset.reasoningEffort
}

const complexityMeta = computed(() => {
  const tier = result.value?.complexityTier
  if (!tier) return { label: '-', color: 'default' }
  return COMPLEXITY_TIER_META[tier] ?? { label: tier, color: 'default' }
})

const domainLabel = computed(() => {
  const d = result.value?.taskDomain
  if (!d) return '-'
  return TASK_DOMAIN_LABELS[d] ?? d
})

const effectiveStrategyLabel = computed(() => {
  const s = result.value?.effectiveStrategy
  if (!s) return '-'
  return ROUTE_STRATEGY_LABELS[s] ? `${ROUTE_STRATEGY_LABELS[s]} (${s})` : s
})

const classificationSourceMeta = computed(() => {
  const src = result.value?.classificationSource
  if (!src) return null
  return CLASSIFICATION_SOURCE_META[src] ?? { label: src, color: 'default' }
})

const classifierModeLabel = computed(() => {
  const mode = result.value?.classifierMode
  if (!mode) return null
  return CLASSIFIER_MODE_LABELS[mode] ?? mode
})

function tierLabel(tier: string | null | undefined): string {
  if (!tier) return '-'
  return COMPLEXITY_TIER_META[tier]?.label ?? tier
}

function domainText(domain: string | null | undefined): string {
  if (!domain) return '-'
  return TASK_DOMAIN_LABELS[domain] ?? domain
}

function formatPercent(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '-'
  return `${Math.round(val * 100)}%`
}

function formatScore(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : '-'
}

function sourceMeta(source: string) {
  return PROFILE_SOURCE_META[source] ?? { label: source, color: 'default' }
}

const customGroups = computed(() => props.groups ?? [])

const tagNameMap = computed(() => {
  const map = new Map<string, string>()
  for (const tag of props.tagDictionary ?? []) {
    map.set(tag.code, tag.displayName)
  }
  return map
})

function tagDisplayName(code: string): string {
  return tagNameMap.value.get(code) ?? code
}

const minQualityTierLabel = computed(() => {
  const floor = result.value?.minQualityTier
  if (!floor) return null
  return MIN_QUALITY_TIER_LABELS[floor] ?? floor
})

async function handleRunSimulate() {
  if (!props.entitled || simulating.value) return
  if (!form.prompt.trim()) {
    message.warning('请输入要评估的模拟 Prompt 内容')
    return
  }
  simulating.value = true
  try {
    result.value = await simulateLlmRoute({
      operation: form.operation,
      ...(form.routeAlias && form.routeAlias !== 'auto' ? { routeAlias: form.routeAlias } : {}),
      prompt: form.prompt.trim(),
      ...(form.systemPrompt.trim() ? { systemPrompt: form.systemPrompt.trim() } : {}),
      ...(form.strategy ? { strategy: form.strategy } : {}),
      stream: form.stream,
      hasTools: form.hasTools,
      hasImage: form.hasImage,
      structuredOutput: form.structuredOutput,
      ...(form.reasoningEffort ? { reasoningEffort: form.reasoningEffort } : {}),
      ...(form.maxOutputTokens != null ? { maxOutputTokens: Math.round(form.maxOutputTokens) } : {}),
    })
  } catch {
    // handled by interceptor
  } finally {
    simulating.value = false
  }
}
</script>

<template>
  <div class="simulate-panel">
    <div v-if="!entitled" class="locked-card">
      <ExperimentOutlined class="locked-icon" />
      <div class="locked-body">
        <strong>路由模拟调试需升级至标准版及以上</strong>
        <p>升级后可在此输入真实 Prompt 与协议特征，零成本预览复杂度判定、硬约束淘汰与多目标四维打分排序。</p>
      </div>
      <a-button type="primary" size="small" @click="emit('upgrade')">查看升级方案</a-button>
    </div>

    <template v-else>
      <div class="preset-bar">
        <span class="preset-label">快速样例：</span>
        <a-button
          v-for="preset in SIMULATE_PRESETS"
          :key="preset.label"
          size="small"
          @click="applyPreset(preset)"
        >
          {{ preset.label }}
        </a-button>
      </div>

      <a-form layout="vertical" class="simulate-form">
        <div class="inline-grid-3">
          <a-form-item label="模拟协议">
            <a-radio-group v-model:value="form.operation" button-style="solid" size="small">
              <a-radio-button value="CHAT_COMPLETIONS">Chat Completions</a-radio-button>
              <a-radio-button value="RESPONSES">Responses API</a-radio-button>
            </a-radio-group>
          </a-form-item>

          <a-form-item label="目标路由组">
            <a-select v-model:value="form.routeAlias" style="width: 100%">
              <a-select-opt-group label="内置默认组">
                <a-select-option value="auto">默认路由组（auto）</a-select-option>
                <a-select-option value="auto:balanced">默认 · 均衡（auto:balanced）</a-select-option>
                <a-select-option value="auto:cost">默认 · 成本优先（auto:cost）</a-select-option>
                <a-select-option value="auto:quality">默认 · 质量优先（auto:quality）</a-select-option>
                <a-select-option value="auto:speed">默认 · 速度优先（auto:speed）</a-select-option>
              </a-select-opt-group>
              <a-select-opt-group v-if="customGroups.length > 0" label="自定义命名路由组">
                <a-select-option
                  v-for="g in customGroups"
                  :key="g.routeAlias"
                  :value="g.routeAlias"
                >
                  {{ g.displayName }}（{{ g.routeAlias }}）{{ g.enabled ? '' : ' [已停用]' }}
                </a-select-option>
              </a-select-opt-group>
            </a-select>
          </a-form-item>

          <a-form-item label="策略头覆盖（可选）">
            <a-select
              v-model:value="form.strategy"
              allow-clear
              placeholder="默认跟随路由组策略"
              style="width: 100%"
            >
              <a-select-option
                v-for="opt in ROUTE_STRATEGY_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}（{{ opt.value }}）
              </a-select-option>
            </a-select>
          </a-form-item>
        </div>

        <a-form-item label="用户 Prompt" required>
          <a-textarea
            v-model:value="form.prompt"
            class="fixed-textarea prompt-textarea"
            :rows="4"
            placeholder="输入测试问题或业务指令，系统将仅做本地 Dry-Run 评分，不触发上游模型调用与计费"
          />
        </a-form-item>

        <a-form-item label="系统提示词（可选）">
          <a-textarea
            v-model:value="form.systemPrompt"
            class="fixed-textarea system-textarea"
            :rows="3"
            placeholder="可选填 system / instructions，用于更准确地评估 Token 与任务领域"
          />
        </a-form-item>

        <div class="feature-row">
          <a-checkbox v-model:checked="form.stream">流式输出（stream）</a-checkbox>
          <a-checkbox v-model:checked="form.hasTools">工具调用（tools）</a-checkbox>
          <a-checkbox v-model:checked="form.hasImage">视觉多模态（image）</a-checkbox>
          <a-checkbox v-model:checked="form.structuredOutput">结构化 JSON 输出</a-checkbox>
        </div>

        <div class="inline-grid">
          <a-form-item label="推理强度（reasoning_effort）">
            <a-select
              v-model:value="form.reasoningEffort"
              allow-clear
              placeholder="未指定"
              style="width: 100%"
            >
              <a-select-option value="low">low（轻量）</a-select-option>
              <a-select-option value="medium">medium（标准）</a-select-option>
              <a-select-option value="high">high（深度推理）</a-select-option>
            </a-select>
          </a-form-item>

          <a-form-item label="最大输出 Token（可选）">
            <a-input-number
              v-model:value="form.maxOutputTokens"
              :min="1"
              :precision="0"
              placeholder="例如 2048"
              style="width: 100%"
            />
          </a-form-item>
        </div>

        <div class="run-bar">
          <span class="run-hint">只读评估：零上游请求、零额度扣减、零限流与熔断副作用</span>
          <a-button type="primary" :loading="simulating" @click="handleRunSimulate">
            <ThunderboltOutlined /> 运行模拟
          </a-button>
        </div>
      </a-form>

      <div v-if="result" class="result-section">
        <div class="decision-card">
          <div class="decision-head">
            <div class="decision-title-group">
              <span class="decision-title">复杂度与策略评估</span>
              <a-tag v-if="result.routeAlias" color="blue" class="source-tag">
                {{ result.routeGroupName ? `${result.routeGroupName} · ${result.routeAlias}` : result.routeAlias }}
              </a-tag>
              <a-tag v-if="minQualityTierLabel" color="purple" class="source-tag">
                保底：{{ minQualityTierLabel }}
              </a-tag>
              <a-tag v-if="classificationSourceMeta" :color="classificationSourceMeta.color" class="source-tag">
                {{ classificationSourceMeta.label }}
              </a-tag>
              <span v-if="classifierModeLabel" class="mode-chip">{{ classifierModeLabel }}</span>
            </div>
            <span class="decision-latency">
              <template v-if="result.classifyLatencyMs != null">分类 {{ result.classifyLatencyMs }} ms · </template>
              路由耗时 {{ result.routeLatencyMs }} ms
            </span>
          </div>
          <div class="decision-grid">
            <div class="decision-cell">
              <span class="cell-label">判定复杂度</span>
              <div class="cell-value-row">
                <a-tag :color="complexityMeta.color">{{ complexityMeta.label }}</a-tag>
                <a-tag v-if="result.escalated" color="gold">保守升档</a-tag>
              </div>
            </div>
            <div class="decision-cell">
              <span class="cell-label">任务领域 / 原始分</span>
              <span class="cell-value">
                {{ domainLabel }} · {{ result.rawComplexityScore }}/100（置信度 {{ Math.round(result.confidence * 100) }}%）
              </span>
            </div>
            <div class="decision-cell">
              <span class="cell-label">生效策略</span>
              <span class="cell-value">{{ effectiveStrategyLabel }}</span>
            </div>
            <div class="decision-cell">
              <span class="cell-label">估算输入 Token</span>
              <span class="cell-value">{{ result.estimatedInputTokens.toLocaleString('zh-CN') }}</span>
            </div>
          </div>

          <div v-if="result.semanticInsight" class="semantic-insight-box">
            <div class="semantic-insight-head">
              <span class="weights-label">语义原型诊断</span>
              <a-tag v-if="result.semanticInsight.observedOnly" color="purple">旁路双跑观测 · 未影响决策</a-tag>
              <a-tag v-else-if="result.semanticInsight.abstained" color="gold">语义低于门槛 · 已弃权</a-tag>
              <a-tag v-else-if="result.semanticInsight.agreedWithHeuristic" color="green">与规则结论一致</a-tag>
              <a-tag v-else color="cyan">语义已修正判定</a-tag>
            </div>
            <div class="semantic-insight-body">
              <span>
                规则基线：<strong>{{ tierLabel(result.semanticInsight.heuristicTier) }}</strong>
                <template v-if="result.semanticInsight.heuristicDomain">
                  （{{ domainText(result.semanticInsight.heuristicDomain) }}）
                </template>
              </span>
              <span>
                语义判定：
                <strong>
                  {{ result.semanticInsight.abstained ? '弃权（置信不足）' : tierLabel(result.semanticInsight.semanticTier) }}
                </strong>
                <template v-if="!result.semanticInsight.abstained && result.semanticInsight.semanticDomain">
                  （{{ domainText(result.semanticInsight.semanticDomain) }}）
                </template>
              </span>
              <span v-if="result.semanticInsight.matchedAnchorCategory">
                命中类目：<strong>{{ result.semanticInsight.matchedAnchorCategory }}</strong>
              </span>
              <span v-if="result.semanticInsight.topSimilarity != null">
                相似度 {{ formatPercent(result.semanticInsight.topSimilarity) }}
                <template v-if="result.semanticInsight.tierProbability != null">
                  · 投票置信 {{ formatPercent(result.semanticInsight.tierProbability) }}
                </template>
                <template v-if="result.semanticInsight.margin != null">
                  · 边际差 {{ formatPercent(result.semanticInsight.margin) }}
                </template>
              </span>
            </div>
          </div>

          <div class="weights-line">
            <span class="weights-label">生效四维权重：</span>
            <span>能力 {{ result.weightCapability }}%</span>
            <span>· 成本 {{ result.weightCost }}%</span>
            <span>· 延迟 {{ result.weightLatency }}%</span>
            <span>· 可用性 {{ result.weightAvailability }}%</span>
          </div>

          <div v-if="result.requiredTags.length > 0" class="tags-line">
            <span class="weights-label">必需能力标签：</span>
            <a-tag v-for="tag in result.requiredTags" :key="tag" color="blue">{{ tagDisplayName(tag) }}</a-tag>
          </div>
        </div>

        <div class="candidate-block">
          <div class="block-head">
            <h4>入围候选模型排序（{{ result.rankedCandidates.length }}）</h4>
          </div>
          <a-alert
            v-if="result.rankedCandidates.length === 0"
            type="warning"
            show-icon
            message="没有满足当前请求条件的可用候选模型"
            description="请检查下方淘汰原因，或在「候选模型与画像」中开启参与智能路由的模型。"
          />
          <div v-else class="ranked-list">
            <div
              v-for="item in result.rankedCandidates"
              :key="item.serviceId"
              class="ranked-item"
              :class="{ winner: item.rank === 1 }"
            >
              <div class="ranked-top">
                <div class="ranked-identity">
                  <span class="rank-pill" :class="{ top1: item.rank === 1 }">#{{ item.rank }}</span>
                  <strong>{{ item.modelAlias }}</strong>
                  <span class="ranked-model">{{ item.provider }} / {{ item.modelName }}</span>
                  <a-tag v-if="item.rank === 1" color="blue">首选推荐</a-tag>
                  <a-tag :color="sourceMeta(item.profileSource).color">
                    {{ sourceMeta(item.profileSource).label }}
                  </a-tag>
                  <a-tag v-if="item.qualityGateRelaxed" color="orange">门槛平滑放宽</a-tag>
                  <a-tag v-if="item.priorityBoost !== 0" color="purple">
                    偏置 {{ item.priorityBoost > 0 ? `+${item.priorityBoost}` : item.priorityBoost }}
                  </a-tag>
                </div>
                <div class="ranked-total">
                  <span class="total-label">综合分</span>
                  <span class="total-value">{{ formatScore(item.totalScore) }}</span>
                </div>
              </div>

              <div class="ranked-meta">
                <span>档位：{{ CAPABILITY_TIER_LABELS[item.effectiveTier] ?? `T${item.effectiveTier}` }}</span>
                <span>领域能力：{{ Math.round(item.effectiveCapability) }}</span>
                <span>预估费用：{{ formatEstimatedCostFen(item.estimatedCostFen, item.unpriced) }}</span>
                <span v-if="item.upstreamProtocol">协议：{{ item.upstreamProtocol }}</span>
              </div>

              <div class="score-breakdown">
                <span>能力 {{ formatScore(item.capabilityScore) }}</span>
                <span>成本 {{ formatScore(item.costScore) }}</span>
                <span>延迟 {{ formatScore(item.latencyScore) }}</span>
                <span>可用性 {{ formatScore(item.availabilityScore) }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-if="result.rejectedCandidates.length > 0" class="candidate-block">
          <div class="block-head">
            <h4>被淘汰候选明细（{{ result.rejectedCandidates.length }}）</h4>
          </div>
          <div class="rejected-list">
            <div
              v-for="rej in result.rejectedCandidates"
              :key="`${rej.serviceId}-${rej.reason}`"
              class="rejected-item"
            >
              <div class="rejected-main">
                <strong>{{ rej.modelAlias }}</strong>
                <span class="rejected-reason">{{ formatRejectionReason(rej.reason) }}</span>
              </div>
              <a-tag :color="rej.runtimeOnly ? 'orange' : 'default'">
                {{ rej.runtimeOnly ? '运行态临时淘汰' : '硬约束淘汰' }}
              </a-tag>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.simulate-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.locked-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid theme-alpha('link', 0.24);
  border-radius: $radius-card;
  background: theme-alpha('link', 0.05);

  .locked-icon {
    font-size: 20px;
    color: $color-primary;
  }

  .locked-body {
    flex: 1;
    min-width: 0;

    strong {
      display: block;
      color: $color-text-primary;
      font-size: 14px;
      margin-bottom: 4px;
    }

    p {
      margin: 0;
      color: $color-text-secondary;
      font-size: $font-size-caption;
      line-height: 1.6;
    }
  }
}

.preset-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.preset-label {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.simulate-form {
  :deep(.ant-form-item) {
    margin-bottom: 12px;
  }
}

.inline-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.inline-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
}

.fixed-textarea {
  resize: none !important;
  overflow-y: auto !important;
}

.prompt-textarea {
  height: 96px !important;
}

.system-textarea {
  height: 72px !important;
}

.feature-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  margin-bottom: 14px;
}

.run-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

.run-hint {
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

.result-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 8px;
  border-top: 1px solid $color-border;
}

.decision-card {
  padding: 14px 16px;
  border: 1px solid theme-alpha('link', 0.24);
  border-radius: $radius-card;
  background: theme-alpha('link', 0.04);
}

.decision-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.decision-title-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.source-tag {
  margin: 0;
  font-size: 11px;
}

.mode-chip {
  font-size: 11px;
  color: $color-text-tertiary;
}

.decision-title {
  font-size: 13px;
  font-weight: 600;
  color: $color-primary;
}

.decision-latency {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-variant-numeric: tabular-nums;
}

.semantic-insight-box {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px dashed theme-alpha('link', 0.35);
  border-radius: $radius-button;
  background: $color-bg;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.semantic-insight-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  :deep(.ant-tag) {
    margin: 0;
    font-size: 11px;
  }
}

.semantic-insight-body {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: $font-size-caption;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
    font-weight: 600;
  }
}

.decision-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.decision-cell {
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;

  .cell-label {
    display: block;
    font-size: $font-size-caption;
    color: $color-text-tertiary;
    margin-bottom: 4px;
  }

  .cell-value {
    font-size: 13px;
    font-weight: 500;
    color: $color-text-primary;
  }

  .cell-value-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }
}

.weights-line,
.tags-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.weights-label {
  font-weight: 600;
  color: $color-text-primary;
}

.candidate-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.block-head {
  h4 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

.ranked-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ranked-item {
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;

  &.winner {
    border-color: theme-alpha('link', 0.45);
    background: theme-alpha('link', 0.03);
  }
}

.ranked-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ranked-identity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.rank-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11px;
  font-weight: 700;

  &.top1 {
    background: $color-primary-solid;
    color: $color-on-primary;
  }
}

.ranked-model {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.ranked-total {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;

  .total-label {
    font-size: 11px;
    color: $color-text-tertiary;
  }

  .total-value {
    font-size: 16px;
    font-weight: 700;
    color: $color-primary;
    line-height: 1.2;
  }
}

.ranked-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.score-breakdown {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed $color-border;
  font-size: $font-size-caption;
  color: $color-text-primary;
}

.rejected-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rejected-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
}

.rejected-main {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  min-width: 0;

  strong {
    font-size: 13px;
    color: $color-text-primary;
  }

  .rejected-reason {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

@media (max-width: 640px) {
  .inline-grid,
  .decision-grid,
  .score-breakdown {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
