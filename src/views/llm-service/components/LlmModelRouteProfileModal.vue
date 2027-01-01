<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { UndoOutlined } from '@ant-design/icons-vue'
import { updateLlmServiceRouteProfile } from '@/api/llmRouting'
import ProviderLogo from '@/components/ProviderLogo.vue'
import {
  CAPABILITY_TIER_LABELS,
  PROFILE_SOURCE_META,
  type ModelRouteProfileItem,
} from '@/types/llmRouting'

const props = defineProps<{
  open: boolean
  model: ModelRouteProfileItem | null
  canManage: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved'): void
}>()

const saving = ref(false)
const form = reactive({
  participateInAuto: true,
  capabilityTier: null as number | null,
  generalScore: null as number | null,
  reasoningScore: null as number | null,
  codingScore: null as number | null,
  priorityBoost: 0,
})

const tierOptions = Object.entries(CAPABILITY_TIER_LABELS).map(([k, label]) => ({
  value: Number(k),
  label,
}))

const sourceMeta = computed(() => {
  const src = props.model?.profileSource ?? 'HEURISTIC'
  return PROFILE_SOURCE_META[src] ?? { label: src, color: 'default' }
})

const hasOverride = computed(() =>
  form.capabilityTier != null
  || form.generalScore != null
  || form.reasoningScore != null
  || form.codingScore != null
  || form.priorityBoost !== 0,
)

function syncFromModel(model: ModelRouteProfileItem | null) {
  if (!model) return
  form.participateInAuto = model.participateInAuto
  form.capabilityTier = model.overrideTier ?? null
  form.generalScore = model.overrideGeneralScore ?? null
  form.reasoningScore = model.overrideReasoningScore ?? null
  form.codingScore = model.overrideCodingScore ?? null
  form.priorityBoost = model.priorityBoost ?? 0
}

watch(
  () => [props.open, props.model] as const,
  ([open, model]) => {
    if (open && model) {
      syncFromModel(model)
    }
  },
  { immediate: true },
)

function handleResetOverrides() {
  form.capabilityTier = null
  form.generalScore = null
  form.reasoningScore = null
  form.codingScore = null
  form.priorityBoost = 0
}

function normalizeOptionalInt(val: number | null | undefined): number | null {
  if (val == null || Number.isNaN(val)) return null
  return Math.round(val)
}

async function handleSave() {
  if (!props.model || !props.canManage || saving.value) return
  const tier = normalizeOptionalInt(form.capabilityTier)
  const general = normalizeOptionalInt(form.generalScore)
  const reasoning = normalizeOptionalInt(form.reasoningScore)
  const coding = normalizeOptionalInt(form.codingScore)
  const boost = normalizeOptionalInt(form.priorityBoost) ?? 0

  if (tier != null && (tier < 1 || tier > 4)) {
    message.error('能力档位须在 T1 ~ T4 之间')
    return
  }
  for (const [label, score] of [
    ['通用能力分', general],
    ['推理能力分', reasoning],
    ['代码能力分', coding],
  ] as const) {
    if (score != null && (score < 0 || score > 100)) {
      message.error(`${label}须在 0~100 之间`)
      return
    }
  }
  if (boost < -20 || boost > 20) {
    message.error('优先级偏置须在 -20 ~ +20 之间')
    return
  }

  saving.value = true
  try {
    await updateLlmServiceRouteProfile(props.model.serviceId, {
      participateInAuto: form.participateInAuto,
      capabilityTier: tier,
      generalScore: general,
      reasoningScore: reasoning,
      codingScore: coding,
      priorityBoost: boost,
    })
    message.success(`已更新「${props.model.name}」的路由画像`)
    emit('saved')
    emit('update:open', false)
  } catch {
    // handled by interceptor
  } finally {
    saving.value = false
  }
}

function handleCancel() {
  if (saving.value) return
  emit('update:open', false)
}
</script>

<template>
  <a-modal
    :open="open"
    title="编辑模型路由画像"
    :width="560"
    :mask-closable="!saving"
    :closable="!saving"
    centered
    @cancel="handleCancel"
  >
    <div v-if="model" class="profile-modal">
      <div class="model-summary">
        <ProviderLogo :slug="model.provider" :size="28" />
        <div class="model-summary-text">
          <div class="model-summary-title">
            <strong>{{ model.name }}</strong>
            <a-tag :color="sourceMeta.color">{{ sourceMeta.label }}</a-tag>
          </div>
          <div class="model-summary-sub">
            {{ model.provider }} / {{ model.modelName }}
          </div>
        </div>
      </div>

      <div class="effective-strip">
        <div class="effective-cell">
          <span class="cell-label">当前生效档位</span>
          <span class="cell-value">{{ CAPABILITY_TIER_LABELS[model.effectiveTier] ?? `T${model.effectiveTier}` }}</span>
        </div>
        <div class="effective-cell">
          <span class="cell-label">通用 / 推理 / 代码</span>
          <span class="cell-value">
            {{ model.effectiveGeneralScore }} / {{ model.effectiveReasoningScore }} / {{ model.effectiveCodingScore }}
          </span>
        </div>
        <div class="effective-cell">
          <span class="cell-label">先验速度分</span>
          <span class="cell-value">{{ model.effectiveSpeedScore }}</span>
        </div>
      </div>

      <a-form layout="vertical" class="profile-form">
        <a-form-item label="参与默认 auto 路由组（model=&quot;auto&quot;）">
          <div class="switch-row">
            <a-switch v-model:checked="form.participateInAuto" :disabled="!canManage || saving" />
            <span class="field-hint">
              {{ form.participateInAuto ? '允许进入默认 auto 候选池（自定义路由组不受此项限制）' : '已退出默认 auto 候选池（仍可直连调用或显式加入自定义路由组）' }}
            </span>
          </div>
        </a-form-item>

        <div class="section-head">
          <span class="section-title">能力画像覆写（留空自动沿用平台先验或启发式推断）</span>
          <a-button
            v-if="canManage"
            type="link"
            size="small"
            :disabled="saving || !hasOverride"
            @click="handleResetOverrides"
          >
            <UndoOutlined /> 恢复自动推断
          </a-button>
        </div>

        <a-form-item label="能力档位覆写">
          <a-select
            v-model:value="form.capabilityTier"
            allow-clear
            :disabled="!canManage || saving"
            :placeholder="`自动推断：${CAPABILITY_TIER_LABELS[model.effectiveTier] ?? `T${model.effectiveTier}`}`"
            :options="tierOptions"
          />
        </a-form-item>

        <div class="score-grid">
          <a-form-item label="通用能力分（0~100）">
            <a-input-number
              v-model:value="form.generalScore"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canManage || saving"
              :placeholder="`自动：${model.effectiveGeneralScore}`"
              style="width: 100%"
            />
          </a-form-item>
          <a-form-item label="推理能力分（0~100）">
            <a-input-number
              v-model:value="form.reasoningScore"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canManage || saving"
              :placeholder="`自动：${model.effectiveReasoningScore}`"
              style="width: 100%"
            />
          </a-form-item>
          <a-form-item label="代码能力分（0~100）">
            <a-input-number
              v-model:value="form.codingScore"
              :min="0"
              :max="100"
              :precision="0"
              :disabled="!canManage || saving"
              :placeholder="`自动：${model.effectiveCodingScore}`"
              style="width: 100%"
            />
          </a-form-item>
        </div>

        <a-form-item label="人工优先级偏置（-20 ~ +20）">
          <a-input-number
            v-model:value="form.priorityBoost"
            :min="-20"
            :max="20"
            :precision="0"
            :disabled="!canManage || saving"
            style="width: 160px"
          />
          <div class="field-hint">
            正值提高综合评分权重，负值降低优先级；0 表示不干预多目标打分结果。
          </div>
        </a-form-item>
      </a-form>
    </div>

    <template #footer>
      <a-button :disabled="saving" @click="handleCancel">{{ canManage ? '取消' : '关闭' }}</a-button>
      <a-button
        v-if="canManage"
        type="primary"
        :loading="saving"
        @click="handleSave"
      >
        保存画像
      </a-button>
    </template>
  </a-modal>
</template>

<style lang="scss" scoped>
.profile-modal {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.model-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
}

.model-summary-text {
  min-width: 0;
  flex: 1;
}

.model-summary-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: $color-text-primary;
  font-size: 14px;
}

.model-summary-sub {
  margin-top: 2px;
  color: $color-text-secondary;
  font-size: $font-size-caption;
  word-break: break-all;
}

.effective-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.effective-cell {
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
    font-weight: 600;
    color: $color-text-primary;
  }
}

.profile-form {
  :deep(.ant-form-item) {
    margin-bottom: 14px;
  }
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.section-title {
  font-size: $font-size-caption;
  font-weight: 600;
  color: $color-text-secondary;
}

.switch-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.score-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.field-hint {
  margin-top: 4px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}
</style>
