<script setup lang="ts">
import { computed } from 'vue'
import type { UsageBreakdownDimension, UsageBreakdownItem, UsageMetrics } from '@/types/usage'
import { formatYuan } from '@/utils/money'
import {
  computeUsageQuality,
  formatCompactNumber,
  formatInteger,
  formatRatioPercent,
  toBigIntSafe,
} from '@/utils/usage'

const props = defineProps<{
  open: boolean
  mode: 'item' | 'quality'
  item: UsageBreakdownItem | null
  globalMetrics: UsageMetrics | null
  dimension: UsageBreakdownDimension
  isItemFiltered?: boolean
  canDrilldown?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  drilldown: [item: UsageBreakdownItem]
}>()

const activeMetrics = computed<UsageMetrics | null>(() =>
  props.mode === 'item' ? (props.item?.metrics ?? null) : props.globalMetrics,
)

const quality = computed(() => computeUsageQuality(activeMetrics.value))

const dimensionLabel = computed(() => ({
  model: '模型服务',
  api_key: 'API Key',
  member: '成员',
}[props.dimension]))

const drawerTitle = computed(() => {
  if (props.mode === 'item') return props.item?.label || '排行项详情'
  return '计量与计费口径拆解'
})

const drawerSubtitle = computed(() => {
  if (props.mode === 'item' && props.item) {
    return `${dimensionLabel.value} · 当前范围占比 ${formatRatioPercent(props.item.ratio, 2)}`
  }
  return '当前筛选范围内的 Token 采集质量与计费覆盖明细'
})

function close() {
  emit('update:open', false)
}
</script>

<template>
  <a-drawer
    :open="open"
    :width="520"
    :title="drawerTitle"
    destroy-on-close
    @update:open="emit('update:open', $event)"
  >
    <p class="drawer-subtitle">{{ drawerSubtitle }}</p>

    <div v-if="activeMetrics" class="drawer-content">
      <div v-if="mode === 'item'" class="kpi-pair tabular">
        <div class="stat-box">
          <span>总 Token 消耗</span>
          <strong>{{ formatCompactNumber(activeMetrics.totalTokens) }}</strong>
          <small>
            输入 {{ formatCompactNumber(activeMetrics.inputTokens) }} · 输出 {{ formatCompactNumber(activeMetrics.outputTokens) }}
          </small>
        </div>
        <div class="stat-box">
          <span>预估费用</span>
          <strong>{{ formatYuan(activeMetrics.estimatedCostFen) }}</strong>
          <small>成功请求 {{ formatInteger(activeMetrics.requestCount) }} 次</small>
        </div>
      </div>

      <section class="drawer-section">
        <h4>Token 采集质量（共 {{ formatInteger(activeMetrics.requestCount) }} 笔成功请求）</h4>
        <div class="kv-grid tabular">
          <div class="kv-card">
            <span>精确上报 (Exact)</span>
            <strong class="ok">{{ formatInteger(activeMetrics.exactUsageCount) }}</strong>
          </div>
          <div class="kv-card">
            <span>估算补齐 (Estimated)</span>
            <strong :class="{ warn: toBigIntSafe(activeMetrics.estimatedUsageCount) > 0n }">
              {{ formatInteger(activeMetrics.estimatedUsageCount) }}
            </strong>
          </div>
          <div class="kv-card">
            <span>未知用量 (Unknown)</span>
            <strong :class="{ danger: toBigIntSafe(activeMetrics.unknownUsageCount) > 0n }">
              {{ formatInteger(activeMetrics.unknownUsageCount) }}
            </strong>
          </div>
          <div class="kv-card">
            <span>精确计量率</span>
            <strong>{{ quality.exactPercent.toFixed(1) }}%</strong>
          </div>
        </div>
      </section>

      <section class="drawer-section">
        <h4>费用计算状态（Billing Status）</h4>
        <div class="kv-grid tabular">
          <div class="kv-card">
            <span>已计算 (Calculated)</span>
            <strong>{{ formatInteger(activeMetrics.calculatedCount) }}</strong>
          </div>
          <div class="kv-card">
            <span>未定价 (Unpriced)</span>
            <strong :class="{ warn: toBigIntSafe(activeMetrics.unpricedCount) > 0n }">
              {{ formatInteger(activeMetrics.unpricedCount) }}
            </strong>
          </div>
          <div class="kv-card">
            <span>不可计算 (Uncalculable)</span>
            <strong>{{ formatInteger(activeMetrics.uncalculableCount) }}</strong>
          </div>
          <div class="kv-card">
            <span>不计费 (Not Chargeable)</span>
            <strong>{{ formatInteger(activeMetrics.notChargeableCount) }}</strong>
          </div>
        </div>
      </section>

      <div class="note-box">
        <strong>口径说明</strong>
        <p>• <strong>未定价请求</strong>：调用发生时模型服务未配置有效单价，预估费用记为 0，可在「服务管理」中补充定价。</p>
        <p>• <strong>未知用量请求</strong>：上游未返回 usage 且无法估算；若租户启用了自助补账，可在费用对账中补录。</p>
      </div>
    </div>

    <a-empty v-else description="暂无可展示的统计数据" />

    <template #footer>
      <div class="drawer-footer">
        <template v-if="mode === 'item' && item">
          <router-link to="/logs" custom v-slot="{ href, navigate }">
            <a-button :href="href" @click="close(); navigate()">前往调用日志</a-button>
          </router-link>
          <a-tooltip :title="canDrilldown ? undefined : '该历史项已不在当前可选筛选列表中'">
            <a-button
              type="primary"
              :disabled="!canDrilldown"
              @click="emit('drilldown', item); close()"
            >
              {{ isItemFiltered ? '取消筛选此项' : '以此项筛选看板' }}
            </a-button>
          </a-tooltip>
        </template>
        <template v-else>
          <a-button @click="close">关闭</a-button>
          <router-link to="/llm-services" custom v-slot="{ href, navigate }">
            <a-button type="primary" :href="href" @click="close(); navigate()">配置模型定价</a-button>
          </router-link>
        </template>
      </div>
    </template>
  </a-drawer>
</template>

<style lang="scss" scoped>
.drawer-subtitle {
  margin: -6px 0 18px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.drawer-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.kpi-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.stat-box {
  padding: 12px 14px;
  border-radius: 10px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;

  span {
    display: block;
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }

  strong {
    display: block;
    margin-top: 4px;
    font-size: 19px;
    font-weight: 600;
    color: $color-text-primary;
  }

  small {
    display: block;
    margin-top: 3px;
    font-size: 11px;
    color: $color-text-tertiary;
  }
}

.drawer-section {
  h4 {
    margin: 0 0 10px;
    font-size: 13px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.kv-card {
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: $font-size-caption;

  span {
    color: $color-text-secondary;
  }

  strong {
    font-weight: 600;
    color: $color-text-primary;

    &.ok {
      color: $color-success;
    }

    &.warn {
      color: $color-warning;
    }

    &.danger {
      color: $color-danger;
    }
  }
}

.note-box {
  padding: 12px 14px;
  border-radius: 10px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.7;

  strong {
    color: $color-text-primary;
  }

  > strong {
    display: block;
    margin-bottom: 4px;
  }

  p {
    margin: 2px 0 0;
  }
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 520px) {
  .kpi-pair,
  .kv-grid {
    grid-template-columns: 1fr;
  }
}
</style>
