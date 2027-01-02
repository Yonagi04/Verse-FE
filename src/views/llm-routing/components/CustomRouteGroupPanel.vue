<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue'
import ProviderLogo from '@/components/ProviderLogo.vue'
import type { TagInfo } from '@/types/llmService'
import {
  CAPABILITY_TIER_LABELS,
  MIN_QUALITY_TIER_OPTIONS,
  ROUTE_STRATEGY_OPTIONS,
  formatPolicyUpdatedAt,
  validateCustomRouteSlug,
  validateCustomWeights,
  type LlmRouteGroupCreateReqDTO,
  type LlmRouteGroupItemRespDTO,
  type LlmRouteGroupUpdateReqDTO,
  type MinQualityTier,
  type ModelRouteProfileItem,
  type RouteStrategy,
  type UnpricedModelPolicy,
} from '@/types/llmRouting'

const props = defineProps<{
  mode: 'create' | 'edit'
  group: LlmRouteGroupItemRespDTO | null
  allModels: ModelRouteProfileItem[]
  tagDictionary?: TagInfo[]
  routingMasterEnabled: boolean
  canEdit: boolean
  saving: boolean
  deleting: boolean
  saveError: string
}>()

const emit = defineEmits<{
  (e: 'create', payload: LlmRouteGroupCreateReqDTO): void
  (e: 'update', policyId: string, payload: LlmRouteGroupUpdateReqDTO): void
  (e: 'delete', policyId: string): void
  (e: 'cancel-create'): void
}>()

const localError = ref('')
const filterKeyword = ref('')
const filterProvider = ref<string | undefined>(undefined)
const filterTier = ref<number | undefined>(undefined)
const filterTag = ref<string | undefined>(undefined)

const draft = reactive({
  slug: '',
  displayName: '',
  description: '',
  enabled: true,
  serviceIds: [] as string[],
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
})

function resetCreateDraft() {
  draft.slug = ''
  draft.displayName = ''
  draft.description = ''
  draft.enabled = true
  draft.serviceIds = []
  draft.defaultStrategy = 'BALANCED'
  draft.minQualityTier = ''
  draft.useCustomWeights = false
  draft.weightCapability = 35
  draft.weightCost = 30
  draft.weightLatency = 20
  draft.weightAvailability = 15
  draft.sessionStickinessEnabled = true
  draft.stickinessTtlSeconds = 1800
  draft.maxFailoverAttempts = 3
  draft.unpricedModelPolicy = 'MEDIAN_FALLBACK'
  localError.value = ''
}

function hydrateFromGroup(group: LlmRouteGroupItemRespDTO) {
  const hasCustom = group.weightCapability != null
    && group.weightCost != null
    && group.weightLatency != null
    && group.weightAvailability != null
  draft.slug = group.slug
  draft.displayName = group.displayName
  draft.description = group.description ?? ''
  draft.enabled = group.enabled
  draft.serviceIds = (group.members ?? []).map((m) => m.serviceId)
  draft.defaultStrategy = group.defaultStrategy
  draft.minQualityTier = (group.minQualityTier ?? '') as MinQualityTier | ''
  draft.useCustomWeights = hasCustom
  draft.weightCapability = hasCustom ? group.weightCapability : group.effectiveWeightCapability
  draft.weightCost = hasCustom ? group.weightCost : group.effectiveWeightCost
  draft.weightLatency = hasCustom ? group.weightLatency : group.effectiveWeightLatency
  draft.weightAvailability = hasCustom ? group.weightAvailability : group.effectiveWeightAvailability
  draft.sessionStickinessEnabled = group.sessionStickinessEnabled
  draft.stickinessTtlSeconds = group.stickinessTtlSeconds
  draft.maxFailoverAttempts = group.maxFailoverAttempts
  draft.unpricedModelPolicy = group.unpricedModelPolicy
  localError.value = ''
}

watch(
  () => [props.mode, props.group] as const,
  ([mode, group]) => {
    filterKeyword.value = ''
    filterProvider.value = undefined
    filterTier.value = undefined
    filterTag.value = undefined
    if (mode === 'create') {
      resetCreateDraft()
    } else if (group) {
      hydrateFromGroup(group)
    }
  },
  { immediate: true },
)

const slugValidation = computed(() => validateCustomRouteSlug(draft.slug))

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

const activeModelIdSet = computed(() => new Set(props.allModels.map((m) => m.serviceId)))

const selectedIdSet = computed(() => new Set(draft.serviceIds))

const selectedActiveCount = computed(() =>
  draft.serviceIds.filter((id) => activeModelIdSet.value.has(id)).length,
)

const invalidMembers = computed(() => {
  if (props.mode !== 'edit' || !props.group) return []
  return (props.group.members ?? []).filter(
    (m) => m.memberStatus !== 'ACTIVE' && selectedIdSet.value.has(m.serviceId),
  )
})

const providerOptions = computed(() =>
  [...new Set(props.allModels.map((m) => m.provider).filter(Boolean))].sort(),
)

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

const tagOptions = computed(() => {
  const set = new Set<string>()
  for (const m of props.allModels) {
    for (const tag of m.tagCodes ?? []) {
      set.add(tag)
    }
  }
  const orderMap = new Map((props.tagDictionary ?? []).map((t, idx) => [t.code, t.sortOrder ?? idx]))
  return [...set]
    .sort((a, b) => (orderMap.get(a) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b))
    .map((code) => ({ code, label: tagDisplayName(code) }))
})

const tierFilterOptions = Object.entries(CAPABILITY_TIER_LABELS).map(([k, label]) => ({
  value: Number(k),
  label,
}))

const filteredModels = computed(() => {
  const kw = filterKeyword.value.trim().toLowerCase()
  return props.allModels.filter((m) => {
    if (filterProvider.value && m.provider !== filterProvider.value) return false
    if (filterTier.value != null && m.effectiveTier !== filterTier.value) return false
    if (filterTag.value && !(m.tagCodes ?? []).includes(filterTag.value)) return false
    if (kw) {
      const hay = `${m.name} ${m.provider} ${m.modelName}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

function toggleModel(serviceId: string) {
  if (!props.canEdit || props.saving) return
  if (selectedIdSet.value.has(serviceId)) {
    draft.serviceIds = draft.serviceIds.filter((id) => id !== serviceId)
  } else {
    draft.serviceIds = [...draft.serviceIds, serviceId]
  }
}

function selectAllFiltered() {
  if (!props.canEdit || props.saving) return
  const merged = new Set(draft.serviceIds)
  for (const m of filteredModels.value) {
    merged.add(m.serviceId)
  }
  draft.serviceIds = [...merged]
}

function clearAllSelected() {
  if (!props.canEdit || props.saving) return
  draft.serviceIds = []
}

function removeInvalidMembers() {
  if (!props.canEdit || props.saving) return
  draft.serviceIds = draft.serviceIds.filter((id) => activeModelIdSet.value.has(id))
}

function invalidMemberStatusLabel(status: string): string {
  if (status === 'DELETED') return '已删除'
  if (status === 'UNSUPPORTED') return '不支持对话路由'
  return '已停用'
}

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

  if (props.mode === 'create' && !slugValidation.value.valid) {
    localError.value = slugValidation.value.message ?? '路由别名格式不正确'
    return
  }
  const trimmedName = draft.displayName.trim()
  if (!trimmedName) {
    localError.value = '请填写路由组展示名称'
    return
  }
  if (trimmedName.length > 64) {
    localError.value = '路由组展示名称不能超过 64 个字符'
    return
  }
  if (draft.description.trim().length > 255) {
    localError.value = '路由组说明不能超过 255 个字符'
    return
  }
  if (props.mode === 'create' && selectedActiveCount.value === 0) {
    localError.value = '新建自定义路由组至少需要勾选 1 个当前已启用的候选模型'
    return
  }
  if (props.mode === 'edit' && draft.enabled && selectedActiveCount.value === 0) {
    localError.value = '启用状态的自定义路由组至少需要包含 1 个有效启用模型'
    return
  }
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

  const common = {
    displayName: trimmedName,
    description: draft.description.trim() || null,
    enabled: draft.enabled,
    serviceIds: [...draft.serviceIds],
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
  }

  if (props.mode === 'create') {
    emit('create', {
      slug: slugValidation.value.normalizedSlug,
      ...common,
    })
  } else if (props.group) {
    emit('update', props.group.policyId, {
      ...common,
      expectedVersion: props.group.version,
    })
  }
}

function handleConfirmDelete() {
  if (!props.group || !props.canEdit || props.deleting) return
  const target = props.group
  Modal.confirm({
    title: `删除自定义路由组「${target.displayName}」？`,
    content: `删除后调用 model: "${target.routeAlias}" 将立即返回路由组不存在错误（历史调用日志与用量记录保留，不受影响）。`,
    okText: '确认删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: () => {
      emit('delete', target.policyId)
    },
  })
}
</script>

<template>
  <div class="custom-group-panel">
    <div class="panel-header">
      <div class="header-main">
        <div class="title-row">
          <h3>{{ mode === 'create' ? '新建自定义命名路由组' : group?.displayName }}</h3>
          <code v-if="mode === 'edit' && group" class="alias-pill">{{ group.routeAlias }}</code>
          <code v-else-if="slugValidation.normalizedSlug" class="alias-pill">{{ slugValidation.alias }}</code>
          <template v-if="mode === 'edit' && group">
            <a-tag v-if="!routingMasterEnabled" color="default">受总开关暂停</a-tag>
            <a-tag v-else-if="draft.enabled" color="green">已启用</a-tag>
            <a-tag v-else color="orange">已停用</a-tag>
          </template>
        </div>
        <p class="header-desc">
          {{
            mode === 'create'
              ? '为特定业务线（如研发代码、合规客服）建立专属候选模型池与策略配置，调用时直接传入 model: "auto:<slug>"。'
              : '别名创建后不可修改；调用请求携带 X-Verse-Route-Strategy 请求头时仅在本组候选模型池内临时覆盖排序策略。'
          }}
        </p>
      </div>
    </div>

    <a-alert v-if="localError || saveError" type="warning" show-icon :message="localError || saveError" />

    <div class="policy-card">
      <div class="block-title">基础信息</div>
      <div class="basic-grid">
        <div class="field-group">
          <label class="field-label">路由别名 <span v-if="mode === 'create'" class="req">*</span></label>
          <template v-if="mode === 'create'">
            <a-input
              v-model:value="draft.slug"
              addon-before="auto:"
              placeholder="例如 coding、support-cn"
              :maxlength="32"
              :disabled="!canEdit || saving"
            />
            <span
              v-if="draft.slug && !slugValidation.valid"
              class="field-error"
            >
              {{ slugValidation.message }}
            </span>
            <span v-else class="field-hint">
              2~32 位小写字母、数字、<code>-</code> 或 <code>_</code>，禁止使用 balanced / cost / quality / speed / default / system
            </span>
          </template>
          <template v-else>
            <div class="readonly-alias">
              <code>{{ group?.routeAlias }}</code>
              <span class="field-hint">别名创建后不可更改</span>
            </div>
          </template>
        </div>

        <div class="field-group">
          <label class="field-label">展示名称 <span class="req">*</span></label>
          <a-input
            v-model:value="draft.displayName"
            placeholder="例如：研发代码旗舰池"
            :maxlength="64"
            :disabled="!canEdit || saving"
          />
        </div>
      </div>

      <div class="field-group desc-field">
        <label class="field-label">用途说明（可选）</label>
        <a-textarea
          v-model:value="draft.description"
          class="fixed-desc-textarea"
          :rows="3"
          :maxlength="255"
          placeholder="说明该路由组服务的业务线、成本或合规约束（例如：仅限国内合规模型，用于客服问答）"
          :disabled="!canEdit || saving"
        />
      </div>

      <div class="switch-block enable-row">
        <div>
          <div class="sub-label">启用该自定义路由组</div>
          <div class="field-hint">
            {{
              routingMasterEnabled
                ? '启用且池内存在可用模型时，自动在 OpenAI /models 与 PlayGround 中透出。'
                : '当前租户智能路由总开关已关闭，本组暂不对外服务；仍可预先编辑保存启停配置。'
            }}
          </div>
        </div>
        <a-switch v-model:checked="draft.enabled" :disabled="!canEdit || saving" />
      </div>
    </div>

    <div class="policy-card">
      <div class="pool-header">
        <div>
          <div class="block-title">候选模型池</div>
          <div class="block-desc">
            自定义路由组<strong>不受</strong>模型全局「参与默认 auto」开关限制，可将未加入默认 auto 的旗舰或专有模型加入本组。
          </div>
        </div>
        <a-tag :color="selectedActiveCount > 0 ? 'blue' : 'orange'">
          已选 {{ selectedActiveCount }} 个有效模型
        </a-tag>
      </div>

      <a-alert
        v-if="invalidMembers.length > 0"
        type="warning"
        show-icon
        class="invalid-alert"
        :message="`当前包含 ${invalidMembers.length} 个已停用、已删除或不支持对话路由的模型（运行时将自动跳过）`"
      >
        <template #description>
          <div class="invalid-members-body">
            <div class="invalid-chips">
              <a-tag v-for="m in invalidMembers" :key="m.serviceId" color="orange">
                {{ m.name }}（{{ invalidMemberStatusLabel(m.memberStatus) }}）
              </a-tag>
            </div>
            <a-button v-if="canEdit" size="small" @click="removeInvalidMembers">
              一键移除失效模型
            </a-button>
          </div>
        </template>
      </a-alert>

      <div class="picker-toolbar">
        <a-input
          v-model:value="filterKeyword"
          allow-clear
          size="small"
          placeholder="搜索模型别名 / 上游模型"
          class="picker-search"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-select
          v-model:value="filterProvider"
          allow-clear
          size="small"
          placeholder="全部厂商"
          class="picker-filter"
        >
          <a-select-option v-for="p in providerOptions" :key="p" :value="p">{{ p }}</a-select-option>
        </a-select>
        <a-select
          v-model:value="filterTier"
          allow-clear
          size="small"
          placeholder="能力档位"
          class="picker-filter"
          :options="tierFilterOptions"
        />
        <a-select
          v-model:value="filterTag"
          allow-clear
          size="small"
          placeholder="能力标签"
          class="picker-filter"
        >
          <a-select-option v-for="t in tagOptions" :key="t.code" :value="t.code">{{ t.label }}</a-select-option>
        </a-select>
        <div v-if="canEdit" class="picker-quick-actions">
          <a-button size="small" @click="selectAllFiltered">全选筛选</a-button>
          <a-button size="small" :disabled="draft.serviceIds.length === 0" @click="clearAllSelected">清空</a-button>
        </div>
      </div>

      <a-empty
        v-if="allModels.length === 0"
        description="当前租户暂无已启用的模型服务，请先在「服务管理」中添加并启用模型。"
      />
      <a-empty
        v-else-if="filteredModels.length === 0"
        description="当前筛选条件下没有匹配的启用模型"
      />
      <div v-else class="model-picker-list">
        <label
          v-for="m in filteredModels"
          :key="m.serviceId"
          class="picker-row"
          :class="{ selected: selectedIdSet.has(m.serviceId), readonly: !canEdit || saving }"
        >
          <a-checkbox
            :checked="selectedIdSet.has(m.serviceId)"
            :disabled="!canEdit || saving"
            @change="toggleModel(m.serviceId)"
          />
          <ProviderLogo :slug="m.provider" :size="20" />
          <div class="picker-row-main">
            <div class="picker-row-top">
              <strong>{{ m.name }}</strong>
              <span class="picker-sub">{{ m.provider }} / {{ m.modelName }}</span>
              <a-tag class="mini-tag">{{ CAPABILITY_TIER_LABELS[m.effectiveTier] ?? `T${m.effectiveTier}` }}</a-tag>
              <a-tag v-if="!m.participateInAuto" color="default" class="mini-tag">未参与默认 auto</a-tag>
            </div>
            <div v-if="m.tagCodes.length > 0" class="picker-tags">
              <a-tag v-for="code in m.tagCodes" :key="code" class="mini-tag">{{ tagDisplayName(code) }}</a-tag>
            </div>
          </div>
        </label>
      </div>
    </div>

    <div class="policy-card">
      <div class="block-title">组默认优化策略</div>
      <div class="block-desc">
        调用 <code>model: "{{ mode === 'edit' && group ? group.routeAlias : (slugValidation.alias || 'auto:<slug>') }}"</code> 且未传策略头时生效；请求头 <code>X-Verse-Route-Strategy</code> 可临时覆盖权重（严格限定在本组候选池内）。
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
            <span class="strategy-code">{{ opt.value }}</span>
          </div>
          <p class="strategy-desc">{{ opt.desc }}</p>
          <div class="strategy-weights">
            能力 {{ opt.weights.capability }}% · 成本 {{ opt.weights.cost }}% · 延迟 {{ opt.weights.latency }}% · 可用 {{ opt.weights.availability }}%
          </div>
        </button>
      </div>

      <div class="weights-toggle-row">
        <div>
          <div class="sub-label">自定义四维权重（高级）</div>
          <div class="field-hint">开启后覆盖策略默认权重，四项总和须为 100</div>
        </div>
        <a-switch
          :checked="draft.useCustomWeights"
          size="small"
          :disabled="!canEdit || saving"
          @change="handleToggleCustomWeights"
        />
      </div>

      <div v-if="draft.useCustomWeights" class="weights-editor">
        <div class="weights-grid">
          <div class="weight-field">
            <label>能力权重（%）</label>
            <a-input-number v-model:value="draft.weightCapability" :min="0" :max="100" :precision="0" :disabled="!canEdit || saving" style="width: 100%" />
          </div>
          <div class="weight-field">
            <label>成本权重（%）</label>
            <a-input-number v-model:value="draft.weightCost" :min="0" :max="100" :precision="0" :disabled="!canEdit || saving" style="width: 100%" />
          </div>
          <div class="weight-field">
            <label>延迟权重（%）</label>
            <a-input-number v-model:value="draft.weightLatency" :min="0" :max="100" :precision="0" :disabled="!canEdit || saving" style="width: 100%" />
          </div>
          <div class="weight-field">
            <label>可用性权重（%）</label>
            <a-input-number v-model:value="draft.weightAvailability" :min="0" :max="100" :precision="0" :disabled="!canEdit || saving" style="width: 100%" />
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
      <div class="block-title">最低能力档位保底与稳定性控制</div>
      <div class="floor-block">
        <span class="sub-label">最低能力档位保底</span>
        <a-radio-group
          v-model:value="draft.minQualityTier"
          :disabled="!canEdit || saving"
          class="tier-floor-group"
        >
          <a-radio v-for="opt in MIN_QUALITY_TIER_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </a-radio>
        </a-radio-group>
      </div>

      <div class="advanced-grid">
        <div class="advanced-item">
          <div class="advanced-row">
            <span class="advanced-label">多轮会话粘性（按组隔离）</span>
            <a-switch
              v-model:checked="draft.sessionStickinessEnabled"
              size="small"
              :disabled="!canEdit || saving"
            />
          </div>
          <p class="advanced-desc">
            同一会话先后调用不同路由组时粘性状态互相隔离，绝不跨池串模。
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
            首选模型遇限流或 5xx 时，仅在本组候选模型池内顺位降级尝试的最大次数（1~5）。
          </p>
        </div>

        <div class="advanced-item full-span">
          <span class="advanced-label">未定价模型成本处理</span>
          <a-radio-group
            v-model:value="draft.unpricedModelPolicy"
            :disabled="!canEdit || saving"
            class="policy-radio-inline"
          >
            <a-radio value="MEDIAN_FALLBACK">中位价公平参与（推荐）</a-radio>
            <a-radio value="PENALIZE">适度降权</a-radio>
          </a-radio-group>
        </div>
      </div>
    </div>

    <div class="reference-strip">
      <InfoCircleOutlined class="ref-icon" />
      <span>
        影子模式仅挂载在默认 <code>auto</code> 策略上；模型能力画像（档位/通用/代码/推理分与偏置分）全局共享，可在「候选模型画像」Tab 中统一微调。
      </span>
    </div>

    <div class="panel-footer">
      <div class="footer-meta">
        <template v-if="mode === 'edit' && group">
          <CheckCircleOutlined v-if="routingMasterEnabled && group.enabled" class="status-ok" />
          <span>
            版本 v{{ group.version }} · {{ group.updatedAt ? `更新于 ${formatPolicyUpdatedAt(group.updatedAt)}` : '暂未更新' }}
          </span>
        </template>
        <template v-else>
          <ExclamationCircleOutlined />
          <span>路由别名创建后不可修改，请确认拼写</span>
        </template>
      </div>

      <div class="footer-actions">
        <template v-if="mode === 'create'">
          <a-button :disabled="saving" @click="emit('cancel-create')">取消</a-button>
          <a-button v-if="canEdit" type="primary" :loading="saving" @click="handleSubmit">
            创建路由组
          </a-button>
        </template>
        <template v-else>
          <a-button
            v-if="canEdit"
            danger
            :loading="deleting"
            :disabled="saving"
            @click="handleConfirmDelete"
          >
            <DeleteOutlined /> 删除路由组
          </a-button>
          <a-button v-if="canEdit" type="primary" :loading="saving" :disabled="deleting" @click="handleSubmit">
            保存修改
          </a-button>
        </template>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.custom-group-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-header {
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
}

.policy-card {
  padding: 14px 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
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

.basic-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.desc-field {
  margin-top: 12px;
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-primary;
}

.req {
  color: $color-danger;
}

.field-hint {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.5;

  code {
    padding: 0 3px;
    border-radius: 3px;
    background: $color-bg-secondary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.field-error {
  font-size: $font-size-caption;
  color: $color-danger;
}

.readonly-alias {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;

  code {
    padding: 3px 10px;
    border-radius: 6px;
    background: $color-bg-secondary;
    border: 1px solid $color-border;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
    font-size: 13px;
  }
}

.fixed-desc-textarea {
  height: 76px !important;
  resize: none !important;
  overflow-y: auto !important;
}

.switch-block {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.enable-row {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed $color-border;
}

.sub-label {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.pool-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.invalid-alert {
  margin-top: 12px;
}

.invalid-members-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 6px;
}

.invalid-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.picker-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.picker-search {
  width: 210px;
}

.picker-filter {
  width: 124px;
}

.picker-quick-actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}

.model-picker-list {
  margin-top: 10px;
  max-height: 290px;
  overflow-y: auto;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.picker-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: $radius-button;
  background: $color-bg;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover:not(.readonly) {
    border-color: theme-alpha('link', 0.45);
  }

  &.selected {
    border-color: $color-primary;
    background: theme-alpha('link', 0.05);
  }

  &.readonly {
    cursor: default;
  }
}

.picker-row-main {
  min-width: 0;
  flex: 1;
}

.picker-row-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  strong {
    font-size: 13px;
    color: $color-text-primary;
  }
}

.picker-sub {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.picker-tags {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.mini-tag {
  margin: 0;
  font-size: 11px;
  line-height: 18px;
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

.strategy-code {
  font-size: 11px;
  color: $color-text-tertiary;
  font-family: 'SF Mono', Consolas, 'Courier New', monospace;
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

.weights-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed $color-border;
}

.weights-editor {
  margin-top: 12px;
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

.floor-block {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tier-floor-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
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

  &.full-span {
    grid-column: span 2;
  }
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
}

.inline-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  margin-top: 4px;
}

.policy-radio-inline {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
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
  flex-wrap: wrap;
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

.footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

@media (max-width: 780px) {
  .basic-grid,
  .strategy-grid,
  .advanced-grid,
  .weights-grid {
    grid-template-columns: 1fr;
  }

  .advanced-item.full-span {
    grid-column: span 1;
  }

  .picker-quick-actions {
    margin-left: 0;
  }
}
</style>
