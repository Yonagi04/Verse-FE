<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Modal, message } from 'ant-design-vue'
import {
  ArrowRightOutlined,
  CrownOutlined,
  DeleteOutlined,
  ReloadOutlined,
} from '@ant-design/icons-vue'
import { getLlmRouteShadowReport, resetLlmRouteShadowReport } from '@/api/llmRouting'
import ProviderLogo from '@/components/ProviderLogo.vue'
import {
  COMPLEXITY_TIER_META,
  formatFenStringToYuan,
  formatRatioPercent,
  type LlmRouteShadowReportRespDTO,
} from '@/types/llmRouting'

const props = defineProps<{
  entitled: boolean
  canManage: boolean
  active: boolean
}>()

const emit = defineEmits<{
  (e: 'upgrade'): void
}>()

const days = ref(7)
const loading = ref(false)
const resetting = ref(false)
const report = ref<LlmRouteShadowReportRespDTO | null>(null)
let seq = 0

const savingsVal = computed(() => Number(report.value?.sampledSavingsFen ?? '0'))

async function loadReport() {
  if (!props.entitled) {
    report.value = null
    return
  }
  const ticket = ++seq
  loading.value = true
  try {
    const resp = await getLlmRouteShadowReport(days.value)
    if (ticket !== seq) return
    report.value = resp
  } catch {
    // handled by interceptor
  } finally {
    if (ticket === seq) loading.value = false
  }
}

watch(
  () => [props.active, props.entitled, days.value],
  ([isActive, isEntitled]) => {
    if (isActive && isEntitled) {
      void loadReport()
    }
  },
  { immediate: true },
)

function handleReset() {
  if (!props.canManage || resetting.value) return
  Modal.confirm({
    title: '重置影子评估统计？',
    content: '将清空当前租户最近 35 天的影子模式滚动评估计数，不影响历史真实调用与计费数据。',
    okText: '确认重置',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      resetting.value = true
      try {
        await resetLlmRouteShadowReport()
        message.success('影子评估统计已重置')
        await loadReport()
      } catch {
        // handled by interceptor
      } finally {
        resetting.value = false
      }
    },
  })
}

function tierMeta(tier: string) {
  return COMPLEXITY_TIER_META[tier] ?? { label: tier, color: 'default' }
}
</script>

<template>
  <div class="shadow-report-panel">
    <div v-if="!entitled" class="unentitled-box">
      <CrownOutlined class="crown" />
      <strong>影子评估报表仅对标准版与尊享版开放</strong>
      <p>开启影子模式后，网关会在固定模型调用旁路按采样率异步模拟智能路由决策，帮你零风险评估切流后的模型分布与预计省费比例。</p>
      <a-button type="primary" size="small" @click="emit('upgrade')">升级至标准版</a-button>
    </div>

    <template v-else>
      <div class="toolbar">
        <div class="toolbar-left">
          <a-segmented
            v-model:value="days"
            size="small"
            :options="[
              { label: '近 7 天', value: 7 },
              { label: '近 14 天', value: 14 },
              { label: '近 30 天', value: 30 },
            ]"
          />
          <a-tag v-if="report?.shadowModeEnabled" color="green">影子采集生效中</a-tag>
          <a-tag v-else-if="report" color="default">影子模式未开启</a-tag>
          <span v-if="report" class="sample-note">
            当前按 {{ Math.round(report.sampleRate * 100) }}% 采样评估 · 保留近 30 天滚动数据
          </span>
        </div>

        <div class="toolbar-right">
          <a-button size="small" :loading="loading" @click="loadReport">
            <ReloadOutlined /> 刷新
          </a-button>
          <a-button
            v-if="canManage"
            size="small"
            danger
            :loading="resetting"
            :disabled="!report || report.totalSamples === 0"
            @click="handleReset"
          >
            <DeleteOutlined /> 重置统计
          </a-button>
        </div>
      </div>

      <a-alert
        v-if="report?.degraded"
        type="warning"
        show-icon
        message="影子统计存储暂不可用，已降级展示（不影响主转发链路）"
      />

      <a-alert
        v-else-if="report && !report.shadowModeEnabled && report.totalSamples === 0"
        type="info"
        show-icon
        message="当前尚未开启影子模式"
        description="请在「路由组与策略」中选择默认 auto 组并开启“影子对比模式（租户全局唯一）”后保存，系统将对固定模型调用自动按采样率运行无干扰对比评估。"
      />

      <a-skeleton v-if="loading && !report" active :paragraph="{ rows: 6 }" />

      <a-spin v-else-if="report" :spinning="loading">
        <div class="kpi-grid">
          <div class="kpi-box">
            <span class="kpi-label">采样评估次数</span>
            <strong class="kpi-val tabular">{{ report.totalSamples.toLocaleString() }}</strong>
            <span class="kpi-sub tabular">
              一致 {{ report.matchedSamples }} · 分歧 {{ report.divergedSamples }}
            </span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">模型切换分歧率</span>
            <strong class="kpi-val tabular">{{ formatRatioPercent(report.divergenceRate) }}</strong>
            <span class="kpi-sub">影子推荐与原固定模型不同的比例</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">同口径预估省费率</span>
            <strong
              class="kpi-val tabular"
              :class="{ positive: savingsVal > 0, negative: savingsVal < 0 }"
            >
              {{ report.pricedSamples > 0 ? formatRatioPercent(report.estimatedSavingsRate) : '--' }}
            </strong>
            <span class="kpi-sub tabular">
              <template v-if="report.pricedSamples > 0">
                采样省 {{ formatFenStringToYuan(report.sampledSavingsFen) }}（双边定价 {{ report.pricedSamples }} 次）
              </template>
              <template v-else>
                尚无双边已定价对比样本
              </template>
            </span>
          </div>
          <div class="kpi-box">
            <span class="kpi-label">平均路由决策耗时</span>
            <strong class="kpi-val tabular">
              {{ report.avgRouteLatencyMs != null ? `${report.avgRouteLatencyMs} ms` : '--' }}
            </strong>
            <span class="kpi-sub">纯旁路评估，对原请求零耗时增量</span>
          </div>
        </div>

        <a-empty
          v-if="report.totalSamples === 0"
          class="empty-state"
          description="统计窗口内暂无影子采样记录"
        />

        <template v-else>
          <div v-if="report.complexityDistribution.length" class="section-block">
            <div class="section-title">采样请求复杂度分布</div>
            <div class="tier-chips">
              <a-tag
                v-for="item in report.complexityDistribution"
                :key="item.complexityTier"
                :color="tierMeta(item.complexityTier).color"
              >
                {{ tierMeta(item.complexityTier).label }} · {{ item.sampleCount }} 次（{{ formatRatioPercent(item.ratio) }}）
              </a-tag>
            </div>
          </div>

          <div class="section-block">
            <div class="section-title">Top 分歧迁移流向（原固定模型 → 影子推荐模型）</div>
            <a-empty
              v-if="report.topTransitions.length === 0"
              description="采样期内影子推荐与原模型 100% 一致，暂无分歧迁移"
            />
            <div v-else class="transition-list">
              <div
                v-for="(t, idx) in report.topTransitions"
                :key="`${t.actualServiceId ?? 'other'}-${t.shadowServiceId ?? idx}`"
                class="transition-row"
              >
                <div class="pair-cell">
                  <span class="model-pill">
                    <ProviderLogo v-if="t.actualProvider" :slug="t.actualProvider" :size="16" />
                    <strong>{{ t.actualModelAlias }}</strong>
                  </span>
                  <ArrowRightOutlined class="arrow" />
                  <span class="model-pill target">
                    <ProviderLogo v-if="t.shadowProvider" :slug="t.shadowProvider" :size="16" />
                    <strong>{{ t.shadowModelAlias }}</strong>
                  </span>
                </div>
                <div class="pair-metrics tabular">
                  <span>{{ t.sampleCount }} 次（{{ formatRatioPercent(t.ratio) }}）</span>
                  <span
                    class="savings-pill"
                    :class="{ positive: Number(t.sampledSavingsFen) > 0, negative: Number(t.sampledSavingsFen) < 0 }"
                  >
                    省 {{ formatFenStringToYuan(t.sampledSavingsFen) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </a-spin>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.shadow-report-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 4px;
}

.unentitled-box {
  padding: 28px 20px;
  text-align: center;
  background: $color-bg-secondary;
  border-radius: $radius-card;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;

  .crown {
    font-size: 28px;
    color: #faad14;
  }

  p {
    margin: 0 0 6px;
    max-width: 480px;
    font-size: 12px;
    color: $color-text-secondary;
  }
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sample-note {
  font-size: 12px;
  color: $color-text-secondary;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.kpi-box {
  background: $color-bg-secondary;
  border-radius: $radius-input;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-label {
  font-size: 12px;
  color: $color-text-secondary;
}

.kpi-val {
  font-size: 18px;
  font-weight: 600;
  color: $color-text-primary;

  &.positive {
    color: #16a34a;
  }

  &.negative {
    color: #d97706;
  }
}

.kpi-sub {
  font-size: 12px;
  color: $color-text-secondary;
}

.empty-state {
  margin: 24px 0;
}

.section-block {
  margin-top: 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.tier-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.transition-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.transition-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  flex-wrap: wrap;
}

.pair-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.model-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: $color-text-primary;

  &.target strong {
    color: $color-primary;
  }
}

.arrow {
  font-size: 11px;
  color: $color-text-secondary;
}

.pair-metrics {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: $color-text-secondary;
}

.savings-pill {
  font-weight: 600;

  &.positive {
    color: #16a34a;
  }

  &.negative {
    color: #d97706;
  }
}

.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
