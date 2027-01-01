<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { CheckCircleOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import {
  MIN_QUALITY_TIER_OPTIONS,
  ROUTE_STRATEGY_OPTIONS,
  formatPolicyUpdatedAt,
  validateCustomWeights,
  type LlmRoutePolicyRespDTO,
  type LlmRoutePolicyUpdateReqDTO,
  type MinQualityTier,
  type RouteStrategy,
  type UnpricedModelPolicy,
} from '@/types/llmRouting'

const props = defineProps<{
  policy: LlmRoutePolicyRespDTO
  canEdit: boolean
  saving: boolean
  saveError: string
}>()

const emit = defineEmits<{
  (e: 'save', payload: LlmRoutePolicyUpdateReqDTO): void
}>()

const draft = reactive({
  defaultGroupEnabled: true,
  defaultStrategy: 'BALANCED' as RouteStrategy,
  minQualityTier: '' as MinQualityTier | '',
  useCustomWeights: false,
  weightCapability: 35 as number | null,
  weightCost: 30 as number | null,
  weightLatency: 20 as number | null,
  weightAvailability: 15 as number | null,
  sessionStickinessEnabled: true,
  stickinessTtlSeconds: 1800,
  maxFailoverAttempts: 3,
  unpricedModelPolicy: 'MEDIAN_FALLBACK' as UnpricedModelPolicy,
  shadowModeEnabled: false,
})

const localError = ref('')

function hydrate(resp: LlmRoutePolicyRespDTO) {
  const hasCustom = resp.weightCapability != null
    && resp.weightCost != null
    && resp.weightLatency != null
    && resp.weightAvailability != null
  draft.defaultGroupEnabled = resp.defaultGroupEnabled ?? true
  draft.defaultStrategy = resp.defaultStrategy
  draft.minQualityTier = (resp.minQualityTier ?? '') as MinQualityTier | ''
  draft.useCustomWeights = hasCustom
  draft.weightCapability = hasCustom ? resp.weightCapability : resp.effectiveWeightCapability
  draft.weightCost = hasCustom ? resp.weightCost : resp.effectiveWeightCost
  draft.weightLatency = hasCustom ? resp.weightLatency : resp.effectiveWeightLatency
  draft.weightAvailability = hasCustom ? resp.weightAvailability : resp.effectiveWeightAvailability
  draft.sessionStickinessEnabled = resp.sessionStickinessEnabled
  draft.stickinessTtlSeconds = resp.stickinessTtlSeconds
  draft.maxFailoverAttempts = resp.maxFailoverAttempts
  draft.unpricedModelPolicy = resp.unpricedModelPolicy
  draft.shadowModeEnabled = resp.shadowModeEnabled
  localError.value = ''
}

watch(
  () => props.policy,
  (val) => {
    if (val) hydrate(val)
  },
  { immediate: true },
)

const activeStrategyOption = computed(() =>
  ROUTE_STRATEGY_OPTIONS.find((opt) => opt.value === draft.defaultStrategy) ?? ROUTE_STRATEGY_OPTIONS[0],
)

const weightsValidation = computed(() =>
  validateCustomWeights({
    capability: draft.weightCapability,
    cost: draft.weightCost,
    latency: draft.weightLatency,
    availability: draft.weightAvailability,
  }),
)

const participatingCount = computed(() => props.policy.models.filter((m) => m.participateInAuto).length)

function handleSelectStrategy(strategy: RouteStrategy) {
  if (!props.canEdit || props.saving) return
  draft.defaultStrategy = strategy
  if (!draft.useCustomWeights) {
    const opt = ROUTE_STRATEGY_OPTIONS.find((item) => item.value === strategy)
    if (opt) {
      draft.weightCapability = opt.weights.capability
      draft.weightCost = opt.weights.cost
      draft.weightLatency = opt.weights.latency
      draft.weightAvailability = opt.weights.availability
    }
  }
}

function handleToggleCustomWeights(checked: boolean | string | number) {
  const enabled = Boolean(checked)
  draft.useCustomWeights = enabled
  if (enabled && !weightsValidation.value.valid) {
    const opt = activeStrategyOption.value
    draft.weightCapability = opt.weights.capability
    draft.weightCost = opt.weights.cost
    draft.weightLatency = opt.weights.latency
    draft.weightAvailability = opt.weights.availability
  }
}

function handleSubmit() {
  if (!props.canEdit || props.saving) return
  localError.value = ''

  if (draft.useCustomWeights && !weightsValidation.value.valid) {
    localError.value = weightsValidation.value.message ?? '自定义四维权重校验失败'
    return
  }
  const ttl = Math.round(Number(draft.stickinessTtlSeconds))
  if (!Number.isFinite(ttl) || ttl < 60 || ttl > 86400) {
    localError.value = '会话粘性 TTL 须在 60 ~ 86400 秒之间'
    return
  }
  const failover = Math.round(Number(draft.maxFailoverAttempts))
  if (!Number.isFinite(failover) || failover < 1 || failover > 5) {
    localError.value = '最大候选切换次数须在 1 ~ 5 之间'
    return
  }

  emit('save', {
    enabled: props.policy.enabled,
    defaultGroupEnabled: draft.defaultGroupEnabled,
    defaultStrategy: draft.defaultStrategy,
    minQualityTier: draft.minQualityTier || null,
    weightCapability: draft.useCustomWeights ? draft.weightCapability : null,
    weightCost: draft.useCustomWeights ? draft.weightCost : null,
    weightLatency: draft.useCustomWeights ? draft.weightLatency : null,
    weightAvailability: draft.useCustomWeights ? draft.weightAvailability : null,
    sessionStickinessEnabled: draft.sessionStickinessEnabled,
    stickinessTtlSeconds: ttl,
    maxFailoverAttempts: failover,
    unpricedModelPolicy: draft.unpricedModelPolicy,
    shadowModeEnabled: draft.shadowModeEnabled,
    expectedVersion: props.policy.version,
  })
}
</script>

<template>
  <div class="default-policy-panel">
    <div class="panel-header">
      <div class="header-main">
        <div class="title-row">
          <h3>默认路由组</h3>
          <code class="alias-pill">auto</code>
          <a-tag color="blue">系统内置</a-tag>
          <a-tag v-if="!policy.enabled" color="default">受总开关暂停</a-tag>
          <a-tag v-else-if="draft.defaultGroupEnabled" color="green">已启用</a-tag>
          <a-tag v-else color="orange">已停用</a-tag>
        </div>
        <p class="header-desc">
          自动聚合所有开启「参与默认 auto」的启用模型（当前 {{ participatingCount }}/{{ policy.models.length }} 个），同时支持
          <code>auto:balanced</code> / <code>auto:cost</code> / <code>auto:quality</code> / <code>auto:speed</code> 四个内置策略别名。
        </p>
      </div>
    </div>

    <a-alert v-if="localError || saveError" type="warning" show-icon :message="localError || saveError" />

    <div class="policy-card">
      <div class="switch-block">
        <div>
          <div class="block-title">启用默认 <code>auto</code> 路由组</div>
          <div class="block-desc">
            关闭后仅停用默认 <code>auto</code> 及 4 个内置策略别名，<strong>不影响</strong>已启用的自定义命名路由组（<code>auto:&lt;slug&gt;</code>）。若需停用全部智能路由，请使用页面顶部总开关。
          </div>
        </div>
        <a-switch v-model:checked="draft.defaultGroupEnabled" :disabled="!canEdit || saving" />
      </div>
    </div>

    <div class="policy-card">
      <div class="block-title">默认优化策略</div>
      <div class="block-desc">
        调用方直接传入 <code>model: "auto"</code> 且未指定 <code>X-Verse-Route-Strategy</code> 请求头时生效。
      </div>
      <div class="strategy-grid">
        <button
          v-for="opt in ROUTE_STRATEGY_OPTIONS"
          :key="opt.value"
          type="button"
          class="strategy-card"
          :class="{
            selected: draft.defaultStrategy === opt.value,
            disabled: !canEdit || saving,
          }"
          :disabled="!canEdit || saving"
          @click="handleSelectStrategy(opt.value)"
        >
          <div class="strategy-head">
            <span class="strategy-name">{{ opt.label }}</span>
            <code class="strategy-alias">{{ opt.alias }}</code>
          </div>
          <p class="strategy-desc">{{ opt.desc }}</p>
          <div class="strategy-weights">
            能力 {{ opt.weights.capability }}% · 成本 {{ opt.weights.cost }}% · 延迟 {{ opt.weights.latency }}% · 可用 {{ opt.weights.availability }}%
          </div>
        </button>
      </div>
    </div>

    <div class="policy-card">
      <div class="switch-block">
        <div>
          <div class="block-title">自定义四维权重（高级）</div>
          <div class="block-desc">
            开启后覆盖策略默认权重，四项总和须为 100
          </div>
        </div>
        <a-switch
          :checked="draft.useCustomWeights"
          :disabled="!canEdit || saving"
          @change="handleToggleCustomWeights"
        />
      </div>

      <div v-if="draft.useCustomWeights" class="weights-editor">
        <div class="weights-grid">
          <div class="weight-field">
            <label>能力权重（%）</label>
            <a-input-number
              v-model:value="draft.weightCapability"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canEdit || saving"
              style="width: 100%"
            />
          </div>
          <div class="weight-field">
            <label>成本权重（%）</label>
            <a-input-number
              v-model:value="draft.weightCost"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canEdit || saving"
              style="width: 100%"
            />
          </div>
          <div class="weight-field">
            <label>延迟权重（%）</label>
            <a-input-number
              v-model:value="draft.weightLatency"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canEdit || saving"
              style="width: 100%"
            />
          </div>
          <div class="weight-field">
            <label>可用性权重（%）</label>
            <a-input-number
              v-model:value="draft.weightAvailability"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canEdit || saving"
              style="width: 100%"
            />
          </div>
        </div>
        <div class="weights-sum-row">
          <a-tag :color="weightsValidation.valid ? 'green' : 'red'">
            当前合计：{{ weightsValidation.sum }} / 100
          </a-tag>
          <span v-if="weightsValidation.message" class="weights-err">
            {{ weightsValidation.message }}
          </span>
        </div>
      </div>
    </div>

    <div class="policy-card">
      <div class="block-title">最低能力档位保底</div>
      <div class="block-desc">
        可选为默认 <code>auto</code> 组设置质量门槛下限；不限制时按每次请求的复杂度评估动态决定质量门槛。
      </div>
      <a-radio-group
        v-model:value="draft.minQualityTier"
        :disabled="!canEdit || saving"
        class="tier-floor-group"
      >
        <a-radio v-for="opt in MIN_QUALITY_TIER_OPTIONS" :key="opt.value" :value="opt.value">
          <span class="tier-option-label">{{ opt.label }}</span>
        </a-radio>
      </a-radio-group>
    </div>

    <div class="policy-card">
      <div class="block-title">稳定性与全局影子对比</div>
      <div class="advanced-grid">
        <div class="advanced-item">
          <div class="advanced-row">
            <span class="advanced-label">多轮会话粘性</span>
            <a-switch
              v-model:checked="draft.sessionStickinessEnabled"
              size="small"
              :disabled="!canEdit || saving"
            />
          </div>
          <p class="advanced-desc">
            传入 <code>X-Verse-Session-Id</code> 时，同路由组内的同档位追问优先复用已路由模型以保持上下文连贯。
          </p>
          <div v-if="draft.sessionStickinessEnabled" class="inline-input-row">
            <span>粘性 TTL（秒）：</span>
            <a-input-number
              v-model:value="draft.stickinessTtlSeconds"
              :min="60"
              :max="86400"
              :precision="0"
              size="small"
              :disabled="!canEdit || saving"
              style="width: 110px"
            />
          </div>
        </div>

        <div class="advanced-item">
          <div class="advanced-row">
            <span class="advanced-label">最大候选切换次数</span>
            <a-input-number
              v-model:value="draft.maxFailoverAttempts"
              :min="1"
              :max="5"
              :precision="0"
              size="small"
              :disabled="!canEdit || saving"
              style="width: 84px"
            />
          </div>
          <p class="advanced-desc">
            首选模型在首块前遇限流（429）或 5xx 时，按评分顺位自动降级切换的最大尝试次数（1~5）。
          </p>
        </div>

        <div class="advanced-item">
          <span class="advanced-label">未定价模型成本处理</span>
          <a-radio-group
            v-model:value="draft.unpricedModelPolicy"
            :disabled="!canEdit || saving"
            class="policy-radio-group"
          >
            <a-radio value="MEDIAN_FALLBACK">中位价公平参与（推荐）</a-radio>
            <a-radio value="PENALIZE">适度降权</a-radio>
          </a-radio-group>
        </div>

        <div class="advanced-item">
          <div class="advanced-row">
            <span class="advanced-label">影子对比模式（租户全局唯一）</span>
            <a-switch
              v-model:checked="draft.shadowModeEnabled"
              size="small"
              :disabled="!canEdit || saving"
            />
          </div>
          <p class="advanced-desc">
            仅挂载在默认 <code>auto</code> 策略上：对固定模型请求按采样率旁路评估，避免与自定义路由组产生对比歧义。
          </p>
        </div>
      </div>
    </div>

    <div class="reference-strip">
      <InfoCircleOutlined class="ref-icon" />
      <div class="ref-content">
        <strong>调用方式：</strong>
        <span>传入 <code>"model": "auto"</code>（或 <code>auto:cost</code> / <code>auto:quality</code> / <code>auto:speed</code>），响应头返回 <code>X-Verse-Route-Alias</code>、<code>X-Verse-Routed-Model</code> 等可观测字段。</span>
      </div>
    </div>

    <div class="panel-footer">
      <div class="footer-meta">
        <CheckCircleOutlined v-if="policy.entitled && policy.enabled && draft.defaultGroupEnabled" class="status-ok" />
        <span>
          版本 v{{ policy.version }} · {{ policy.updatedAt ? `更新于 ${formatPolicyUpdatedAt(policy.updatedAt)}` : '暂未更新' }}
        </span>
      </div>
      <a-button
        v-if="canEdit"
        type="primary"
        :loading="saving"
        @click="handleSubmit"
      >
        保存默认组策略
      </a-button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.default-policy-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid $color-border;
}

.title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

.alias-pill {
  padding: 2px 8px;
  border-radius: 6px;
  background: theme-alpha('link', 0.1);
  color: $color-primary;
  font-size: 12px;
  font-family: 'SF Mono', Consolas, 'Courier New', monospace;
}

.header-desc {
  margin: 6px 0 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.6;

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.policy-card {
  padding: 14px 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
}

.switch-block {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.block-title {
  font-size: 14px;
  font-weight: 600;
  color: $color-text-primary;

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
    font-size: 13px;
  }
}

.block-desc {
  margin-top: 4px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.6;

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.strategy-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.strategy-card {
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover:not(.disabled) {
    border-color: $color-primary;
  }

  &.selected {
    border-color: $color-primary;
    background: theme-alpha('link', 0.06);
  }

  &.disabled {
    cursor: not-allowed;
    opacity: 0.75;
  }
}

.strategy-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.strategy-name {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.strategy-alias {
  font-size: 11px;
  color: $color-primary;
  background: theme-alpha('link', 0.1);
  padding: 1px 6px;
  border-radius: 4px;
}

.strategy-desc {
  margin: 6px 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.5;
  flex: 1;
}

.strategy-weights {
  font-size: 11px;
  color: $color-text-tertiary;
}

.weights-editor {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed $color-border;
}

.weights-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.weight-field {
  display: flex;
  flex-direction: column;
  gap: 4px;

  label {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

.weights-sum-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.weights-err {
  font-size: $font-size-caption;
  color: $color-danger;
}

.tier-floor-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  margin-top: 10px;
}

.tier-option-label {
  font-size: 13px;
  color: $color-text-primary;
}

.advanced-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.advanced-item {
  padding: 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.advanced-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.advanced-label {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.advanced-desc {
  margin: 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.5;

  code {
    padding: 0 3px;
    border-radius: 3px;
    background: $color-bg;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.inline-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  margin-top: 4px;
}

.policy-radio-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 2px;
}

.reference-strip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.6;

  .ref-icon {
    margin-top: 2px;
    color: $color-primary;
  }

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.panel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid $color-border;
}

.footer-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.status-ok {
  color: $color-success;
}

@media (max-width: 780px) {
  .strategy-grid,
  .advanced-grid,
  .weights-grid {
    grid-template-columns: 1fr;
  }
}
</style>
