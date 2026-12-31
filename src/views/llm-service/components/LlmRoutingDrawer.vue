<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  CheckCircleOutlined,
  CrownOutlined,
  EditOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SettingOutlined,
  SlidersOutlined,
  ExperimentOutlined,
  LineChartOutlined,
} from '@ant-design/icons-vue'
import {
  getLlmRoutePolicy,
  updateLlmRoutePolicy,
  updateLlmServiceRouteProfile,
} from '@/api/llmRouting'
import ProviderLogo from '@/components/ProviderLogo.vue'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import LlmModelRouteProfileModal from './LlmModelRouteProfileModal.vue'
import LlmRouteSimulatePanel from './LlmRouteSimulatePanel.vue'
import LlmRouteShadowReportPanel from './LlmRouteShadowReportPanel.vue'
import {
  CAPABILITY_TIER_LABELS,
  PROFILE_SOURCE_META,
  ROUTE_STRATEGY_OPTIONS,
  ROUTING_POLICY_VERSION_CONFLICT_CODE,
  validateCustomWeights,
  type LlmRoutePolicyRespDTO,
  type ModelRouteProfileItem,
  type RouteStrategy,
  type UnpricedModelPolicy,
} from '@/types/llmRouting'

const props = defineProps<{
  visible: boolean
  tenantId: string
  canManage: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const tenantStore = useTenantStore()
const planStore = useTenantPlanStore()

const activeTab = ref<'policy' | 'models' | 'simulate' | 'shadow'>('policy')
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const policy = ref<LlmRoutePolicyRespDTO | null>(null)
const togglingServiceId = ref<string | null>(null)
const editingProfileModel = ref<ModelRouteProfileItem | null>(null)
const profileModalOpen = ref(false)
let revision = 0

const draft = reactive({
  enabled: true,
  defaultStrategy: 'BALANCED' as RouteStrategy,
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

const canEdit = computed(() => Boolean(policy.value?.entitled && props.canManage))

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

const models = computed<ModelRouteProfileItem[]>(() => policy.value?.models ?? [])
const participatingCount = computed(() => models.value.filter((m) => m.participateInAuto).length)

function hydrateDraft(resp: LlmRoutePolicyRespDTO) {
  const hasCustom = resp.weightCapability != null
    && resp.weightCost != null
    && resp.weightLatency != null
    && resp.weightAvailability != null
  draft.enabled = resp.enabled
  draft.defaultStrategy = resp.defaultStrategy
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
}

async function reloadPolicy() {
  if (!props.visible || tenantStore.currentTenantId !== props.tenantId) return
  const ticket = ++revision
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  try {
    const resp = await getLlmRoutePolicy()
    if (ticket !== revision) return
    policy.value = resp
    hydrateDraft(resp)
  } catch {
    if (ticket === revision) {
      loadError.value = '智能路由配置暂不可获取，请点击重试。'
    }
  } finally {
    if (ticket === revision) loading.value = false
  }
}

watch(
  () => [props.visible, props.tenantId, tenantStore.currentTenantId, planStore.planRevision] as const,
  ([visible]) => {
    revision++
    saving.value = false
    togglingServiceId.value = null
    if (!visible) {
      profileModalOpen.value = false
      editingProfileModel.value = null
      return
    }
    void reloadPolicy()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  revision++
})

function handleSelectStrategy(strategy: RouteStrategy) {
  if (!canEdit.value || saving.value) return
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

async function handleSavePolicy() {
  if (!policy.value || !canEdit.value || saving.value) return
  saveError.value = ''

  if (draft.useCustomWeights && !weightsValidation.value.valid) {
    saveError.value = weightsValidation.value.message ?? '自定义四维权重校验失败'
    return
  }
  const ttl = Math.round(Number(draft.stickinessTtlSeconds))
  if (!Number.isFinite(ttl) || ttl < 60 || ttl > 86400) {
    saveError.value = '会话粘性 TTL 须在 60 ~ 86400 秒之间'
    return
  }
  const failover = Math.round(Number(draft.maxFailoverAttempts))
  if (!Number.isFinite(failover) || failover < 1 || failover > 5) {
    saveError.value = '最大候选切换次数须在 1 ~ 5 之间'
    return
  }

  const ticket = revision
  saving.value = true
  try {
    const updated = await updateLlmRoutePolicy({
      enabled: draft.enabled,
      defaultStrategy: draft.defaultStrategy,
      weightCapability: draft.useCustomWeights ? draft.weightCapability : null,
      weightCost: draft.useCustomWeights ? draft.weightCost : null,
      weightLatency: draft.useCustomWeights ? draft.weightLatency : null,
      weightAvailability: draft.useCustomWeights ? draft.weightAvailability : null,
      sessionStickinessEnabled: draft.sessionStickinessEnabled,
      stickinessTtlSeconds: ttl,
      maxFailoverAttempts: failover,
      unpricedModelPolicy: draft.unpricedModelPolicy,
      shadowModeEnabled: draft.shadowModeEnabled,
      expectedVersion: policy.value.version,
    })
    if (ticket !== revision) return
    policy.value = updated
    hydrateDraft(updated)
    message.success('智能路由策略已保存并生效')
  } catch (err) {
    if (ticket !== revision) return
    const code = (err as { code?: string })?.code
    if (code === ROUTING_POLICY_VERSION_CONFLICT_CODE) {
      saveError.value = '策略已被其他管理员更新，已自动为您加载最新配置，请确认后再次保存。'
      void reloadPolicy()
    } else {
      saveError.value = '策略保存失败，草稿已保留，请检查输入后重试。'
    }
  } finally {
    if (ticket === revision) saving.value = false
  }
}

async function handleToggleParticipate(model: ModelRouteProfileItem, checked: boolean | string | number) {
  if (!canEdit.value || togglingServiceId.value) return
  const nextVal = Boolean(checked)
  const ticket = revision
  togglingServiceId.value = model.serviceId
  try {
    await updateLlmServiceRouteProfile(model.serviceId, {
      participateInAuto: nextVal,
      capabilityTier: model.overrideTier,
      generalScore: model.overrideGeneralScore,
      reasoningScore: model.overrideReasoningScore,
      codingScore: model.overrideCodingScore,
      priorityBoost: model.priorityBoost,
    })
    if (ticket !== revision) return
    model.participateInAuto = nextVal
    message.success(nextVal ? `「${model.name}」已加入智能路由候选池` : `「${model.name}」已退出智能路由候选池`)
  } catch {
    // handled by interceptor
  } finally {
    if (ticket === revision) togglingServiceId.value = null
  }
}

function openProfileModal(model: ModelRouteProfileItem) {
  editingProfileModel.value = model
  profileModalOpen.value = true
}

function handleProfileSaved() {
  void reloadPolicy()
}

function openUpgrade() {
  planStore.openUpgradeModal('STANDARD')
}

function sourceMeta(source: string) {
  return PROFILE_SOURCE_META[source] ?? { label: source, color: 'default' }
}

function handleClose() {
  emit('update:visible', false)
}
</script>

<template>
  <a-drawer
    :open="visible"
    title="智能模型路由"
    width="min(860px, 100vw)"
    :mask-closable="false"
    @close="handleClose"
  >
    <div class="routing-drawer" :aria-busy="loading">
      <div v-if="policy && !policy.entitled" class="upgrade-banner">
        <CrownOutlined class="upgrade-icon" />
        <div class="upgrade-copy">
          <strong>当前为免费版方案，暂未开放智能模型路由能力</strong>
          <p>升级至标准版或尊享版即可启用 <code>model="auto"</code> 自动选型、自定义四维权重、单模型画像覆写与 Dry-Run 路由模拟调试。</p>
        </div>
        <a-button type="primary" size="small" @click="openUpgrade">升级至标准版</a-button>
      </div>

      <a-alert
        v-if="policy && !policy.globalEnabled"
        type="warning"
        show-icon
        message="平台级智能路由总开关当前已关闭"
        description="总开关关闭期间，model=&quot;auto&quot; 实时转发请求将被拒绝；控制面策略与画像仍可预先调整保存。"
      />

      <a-alert
        v-if="policy && policy.entitled && !canManage"
        type="info"
        show-icon
        message="当前为只读视图"
        description="普通成员可查看租户路由策略、模型画像并执行模拟调试；修改路由策略与画像覆写需要管理员权限。"
      />

      <a-alert
        v-if="loadError"
        type="warning"
        show-icon
        :message="loadError"
      >
        <template #action>
          <a-button size="small" :loading="loading" @click="reloadPolicy">
            <ReloadOutlined /> 重试
          </a-button>
        </template>
      </a-alert>

      <a-skeleton v-if="loading && !policy" active :paragraph="{ rows: 10 }" />

      <a-tabs v-else-if="policy" v-model:activeKey="activeTab" class="routing-tabs">
        <a-tab-pane key="policy">
          <template #tab>
            <SettingOutlined /> 策略配置
          </template>

          <div class="tab-content">
            <a-alert v-if="saveError" type="warning" show-icon :message="saveError" />

            <div class="policy-card">
              <div class="switch-block">
                <div>
                  <div class="block-title">启用智能模型路由</div>
                  <div class="block-desc">
                    开启后，调用方传入 <code>model: "auto"</code> 将按复杂度、能力、成本、延迟与实时可用性自动选择最优模型。
                  </div>
                </div>
                <a-switch v-model:checked="draft.enabled" :disabled="!canEdit || saving" />
              </div>
            </div>

            <div class="policy-card">
              <div class="block-title">默认优化策略</div>
              <div class="block-desc">
                调用方未指定策略后缀（如 <code>auto:cost</code>）或 <code>X-Verse-Route-Strategy</code> 请求头时生效。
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
                    默认沿用上述优化策略的内置权重；如需微调可开启自定义，四项整数之和须严格等于 100。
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
              <div class="block-title">稳定性与高级控制</div>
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
                    传入 <code>X-Verse-Session-Id</code> 时，同档位追问优先复用已路由模型以保持上下文风格一致。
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
                    首选模型在流式首块前遇到限流（429）或 5xx 时，自动按评分顺位切换至下一候选模型的最大尝试次数。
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
                    <a-radio value="PENALIZE">适度降权（鼓励完善定价）</a-radio>
                  </a-radio-group>
                </div>

                <div class="advanced-item">
                  <div class="advanced-row">
                    <span class="advanced-label">影子对比模式（Shadow Mode）</span>
                    <a-switch
                      v-model:checked="draft.shadowModeEnabled"
                      size="small"
                      :disabled="!canEdit || saving"
                    />
                  </div>
                  <p class="advanced-desc">
                    开启后，对指定具体模型的请求异步执行只读路由评估并记录日志，便于上线前对照效果。
                  </p>
                </div>
              </div>
            </div>

            <div class="reference-strip">
              <InfoCircleOutlined class="ref-icon" />
              <div class="ref-content">
                <strong>调用方式速查：</strong>
                <span>请求体传入 <code>"model": "auto"</code>（或 <code>auto:cost</code> / <code>auto:quality</code> / <code>auto:speed</code>），响应将携带真实路由模型名与 <code>X-Verse-Routed-Model</code> 等可观测响应头。</span>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <a-tab-pane key="models">
          <template #tab>
            <SlidersOutlined /> 候选模型与画像（{{ participatingCount }}/{{ models.length }}）
          </template>

          <div class="tab-content">
            <div class="models-summary">
              <span>当前租户共有 <strong>{{ models.length }}</strong> 个启用模型，其中 <strong>{{ participatingCount }}</strong> 个参与智能路由候选池。</span>
              <a-button size="small" :loading="loading" @click="reloadPolicy">
                <ReloadOutlined /> 刷新
              </a-button>
            </div>

            <a-empty
              v-if="models.length === 0"
              description="当前租户暂无已启用的模型服务，请先添加并启用模型。"
            />

            <div v-else class="models-list">
              <div
                v-for="item in models"
                :key="item.serviceId"
                class="model-row"
                :class="{ optedOut: !item.participateInAuto }"
              >
                <div class="model-row-main">
                  <ProviderLogo :slug="item.provider" :size="24" />
                  <div class="model-info">
                    <div class="model-title-line">
                      <strong>{{ item.name }}</strong>
                      <span class="model-id-sub">{{ item.provider }} / {{ item.modelName }}</span>
                      <a-tag :color="sourceMeta(item.profileSource).color">
                        {{ sourceMeta(item.profileSource).label }}
                      </a-tag>
                      <a-tag v-if="item.priorityBoost !== 0" color="purple">
                        偏置 {{ item.priorityBoost > 0 ? `+${item.priorityBoost}` : item.priorityBoost }}
                      </a-tag>
                    </div>
                    <div class="model-metrics-line">
                      <span>{{ CAPABILITY_TIER_LABELS[item.effectiveTier] ?? `T${item.effectiveTier}` }}</span>
                      <span>· 通用 {{ item.effectiveGeneralScore }}</span>
                      <span>· 推理 {{ item.effectiveReasoningScore }}</span>
                      <span>· 代码 {{ item.effectiveCodingScore }}</span>
                      <span>· 速度 {{ item.effectiveSpeedScore }}</span>
                    </div>
                    <div v-if="item.tagCodes.length > 0" class="model-tags-line">
                      <a-tag v-for="code in item.tagCodes" :key="code" class="mini-tag">{{ code }}</a-tag>
                    </div>
                  </div>
                </div>

                <div class="model-row-actions">
                  <div class="participate-toggle">
                    <span class="toggle-label">参与 auto</span>
                    <a-switch
                      :checked="item.participateInAuto"
                      size="small"
                      :disabled="!canEdit"
                      :loading="togglingServiceId === item.serviceId"
                      @change="handleToggleParticipate(item, $event)"
                    />
                  </div>
                  <a-button
                    size="small"
                    @click="openProfileModal(item)"
                  >
                    <EditOutlined /> {{ canEdit ? '编辑画像' : '查看画像' }}
                  </a-button>
                </div>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <a-tab-pane key="simulate">
          <template #tab>
            <ExperimentOutlined /> 路由模拟调试
          </template>
          <LlmRouteSimulatePanel
            :entitled="policy.entitled"
            @upgrade="openUpgrade"
          />
        </a-tab-pane>

        <a-tab-pane key="shadow">
          <template #tab>
            <LineChartOutlined /> 影子评估报表
          </template>
          <LlmRouteShadowReportPanel
            :entitled="policy.entitled"
            :can-manage="canManage"
            :active="visible && activeTab === 'shadow'"
            @upgrade="openUpgrade"
          />
        </a-tab-pane>
      </a-tabs>
    </div>

    <template #footer>
      <div class="drawer-footer">
        <div v-if="policy" class="footer-meta">
          <CheckCircleOutlined v-if="policy.entitled && policy.enabled" class="status-ok" />
          <span>
            版本 v{{ policy.version }} · 当前生效权重 {{ policy.effectiveWeightCapability }}/{{ policy.effectiveWeightCost }}/{{ policy.effectiveWeightLatency }}/{{ policy.effectiveWeightAvailability }}
          </span>
        </div>
        <div class="footer-actions">
          <a-button @click="handleClose">关闭</a-button>
          <a-button
            v-if="activeTab === 'policy' && canEdit"
            type="primary"
            :loading="saving"
            :disabled="loading"
            @click="handleSavePolicy"
          >
            保存策略
          </a-button>
        </div>
      </div>
    </template>

    <LlmModelRouteProfileModal
      v-model:open="profileModalOpen"
      :model="editingProfileModel"
      :can-manage="canEdit"
      @saved="handleProfileSaved"
    />
  </a-drawer>
</template>

<style lang="scss" scoped>
.routing-drawer {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.upgrade-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid theme-alpha('link', 0.28);
  border-radius: $radius-card;
  background: theme-alpha('link', 0.06);

  .upgrade-icon {
    font-size: 20px;
    color: $color-primary;
  }

  .upgrade-copy {
    flex: 1;
    min-width: 0;

    strong {
      display: block;
      font-size: 14px;
      color: $color-text-primary;
      margin-bottom: 4px;
    }

    p {
      margin: 0;
      font-size: $font-size-caption;
      color: $color-text-secondary;
      line-height: 1.6;
    }

    code {
      padding: 0 4px;
      border-radius: 4px;
      background: theme-alpha('link', 0.12);
      color: $color-primary;
    }
  }
}

.routing-tabs {
  :deep(.ant-tabs-nav) {
    margin-bottom: 16px;
  }
}

.tab-content {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  font-size: 14px;
  font-weight: 600;
  color: $color-text-primary;
}

.strategy-alias {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: theme-alpha('link', 0.1);
  color: $color-primary;
  font-family: 'SF Mono', Consolas, 'Courier New', monospace;
}

.strategy-desc {
  margin: 6px 0 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.5;
}

.strategy-weights {
  margin-top: auto;
  font-size: 11px;
  color: $color-text-tertiary;
}

.weights-editor {
  margin-top: 14px;
  padding-top: 14px;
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
  gap: 6px;

  label {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

.weights-sum-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}

.weights-err {
  font-size: $font-size-caption;
  color: $color-danger;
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
  margin: 6px 0 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.55;

  code {
    padding: 0 3px;
    border-radius: 3px;
    background: $color-bg;
  }
}

.inline-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.policy-radio-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.reference-strip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.6;

  .ref-icon {
    margin-top: 3px;
    color: $color-primary;
  }

  code {
    padding: 0 4px;
    border-radius: 3px;
    background: $color-bg;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.models-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  color: $color-text-secondary;
}

.models-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.model-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;

  &.optedOut {
    background: $color-bg-secondary;
    opacity: 0.78;
  }
}

.model-row-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.model-info {
  min-width: 0;
  flex: 1;
}

.model-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  strong {
    font-size: 14px;
    color: $color-text-primary;
  }

  .model-id-sub {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

.model-metrics-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.model-tags-line {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;

  .mini-tag {
    margin-inline-end: 0;
    font-size: 11px;
  }
}

.model-row-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.participate-toggle {
  display: flex;
  align-items: center;
  gap: 6px;

  .toggle-label {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

.drawer-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.footer-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: $font-size-caption;
  color: $color-text-tertiary;

  .status-ok {
    color: $color-success;
  }
}

.footer-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

@media (max-width: 640px) {
  .strategy-grid,
  .advanced-grid,
  .weights-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .model-row {
    flex-direction: column;
    align-items: stretch;
  }

  .model-row-actions {
    justify-content: space-between;
  }
}
</style>
