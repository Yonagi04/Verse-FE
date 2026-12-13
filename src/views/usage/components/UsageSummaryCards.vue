<script setup lang="ts">
import { computed } from 'vue'
import {
  ApiOutlined,
  BarChartOutlined,
  PayCircleOutlined,
  RightOutlined,
} from '@ant-design/icons-vue'
import type { UsageMetrics } from '@/types/usage'
import { formatYuan } from '@/utils/money'
import {
  computeInputOutputShares,
  computeMetricDelta,
  computeUsageQuality,
  formatAvgCostPerRequest,
  formatAvgTokensPerRequest,
  formatCompactNumber,
  formatInteger,
  formatShortYuan,
  formatUnitCostPerMillion,
} from '@/utils/usage'

const props = defineProps<{
  metrics: UsageMetrics | null
  previousMetrics?: UsageMetrics | null
  loading?: boolean
}>()

const emit = defineEmits<{
  'open-quality': []
}>()

const ioShares = computed(() => computeInputOutputShares(props.metrics))
const quality = computed(() => computeUsageQuality(props.metrics))

const tokenDelta = computed(() =>
  computeMetricDelta(props.metrics?.totalTokens, props.previousMetrics?.totalTokens),
)
const costDelta = computed(() =>
  computeMetricDelta(props.metrics?.estimatedCostFen, props.previousMetrics?.estimatedCostFen),
)
const reqDelta = computed(() =>
  computeMetricDelta(props.metrics?.requestCount, props.previousMetrics?.requestCount),
)

const totalTokensCompact = computed(() =>
  props.metrics ? formatCompactNumber(props.metrics.totalTokens) : '--',
)
const totalTokensExact = computed(() =>
  props.metrics ? `${formatInteger(props.metrics.totalTokens)} Tokens` : '',
)
const estimatedCostShort = computed(() =>
  props.metrics ? formatShortYuan(props.metrics.estimatedCostFen) : '--',
)
const estimatedCostExact = computed(() =>
  props.metrics ? formatYuan(props.metrics.estimatedCostFen) : '',
)
const unitCost = computed(() =>
  formatUnitCostPerMillion(props.metrics?.estimatedCostFen, props.metrics?.totalTokens),
)
const avgTokens = computed(() =>
  formatAvgTokensPerRequest(props.metrics?.totalTokens, props.metrics?.requestCount),
)
const avgCost = computed(() =>
  formatAvgCostPerRequest(props.metrics?.estimatedCostFen, props.metrics?.requestCount),
)
</script>

<template>
  <section class="kpi-grid" aria-label="核心用量指标">
    <!-- 1. 总 Token 消耗 -->
    <a-card class="kpi-card" :loading="loading" :bordered="false">
      <div class="kpi-head">
        <span class="kpi-label">总 Token 消耗</span>
        <span class="kpi-icon-badge" aria-hidden="true"><BarChartOutlined /></span>
      </div>
      <div class="kpi-value-row">
        <a-tooltip :title="totalTokensExact || undefined">
          <span class="kpi-value tabular">{{ totalTokensCompact }}</span>
        </a-tooltip>
        <span v-if="tokenDelta" class="delta-badge tabular" :class="tokenDelta.direction">
          较上期 {{ tokenDelta.label }}
        </span>
      </div>
      <div class="kpi-foot">
        <div class="split-bar" aria-label="输入输出 Token 比例">
          <div class="seg-in" :style="{ width: `${ioShares.inputPercent}%` }" />
          <div class="seg-out" :style="{ width: `${ioShares.outputPercent}%` }" />
        </div>
        <div class="kpi-meta-row tabular">
          <span class="legend-inline">
            <span class="swatch swatch-in" />
            输入 <strong>{{ metrics ? formatCompactNumber(metrics.inputTokens) : '--' }}</strong>
            <span v-if="metrics" class="pct-hint">({{ Math.round(ioShares.inputPercent) }}%)</span>
          </span>
          <span class="legend-inline">
            <span class="swatch swatch-out" />
            输出 <strong>{{ metrics ? formatCompactNumber(metrics.outputTokens) : '--' }}</strong>
            <span v-if="metrics" class="pct-hint">({{ Math.round(ioShares.outputPercent) }}%)</span>
          </span>
        </div>
      </div>
    </a-card>

    <!-- 2. 预估费用 -->
    <a-card class="kpi-card" :loading="loading" :bordered="false">
      <div class="kpi-head">
        <span class="kpi-label">预估费用</span>
        <span class="kpi-icon-badge" aria-hidden="true"><PayCircleOutlined /></span>
      </div>
      <div class="kpi-value-row">
        <a-tooltip :title="estimatedCostExact ? `精确金额：${estimatedCostExact}` : undefined">
          <span class="kpi-value tabular">{{ estimatedCostShort }}</span>
        </a-tooltip>
        <span v-if="costDelta" class="delta-badge tabular" :class="costDelta.direction">
          较上期 {{ costDelta.label }}
        </span>
      </div>
      <div class="kpi-foot">
        <div class="kpi-meta-row tabular">
          <span>均价 <strong>{{ unitCost }}</strong> / 1M Token</span>
          <span v-if="quality.unpricedCount > 0n" class="unpriced-warn">
            含 {{ formatInteger(quality.unpricedCount) }} 笔未定价
          </span>
          <span v-else-if="metrics" class="priced-ok">已全部定价覆盖</span>
        </div>
      </div>
    </a-card>

    <!-- 3. 成功请求数 -->
    <a-card class="kpi-card" :loading="loading" :bordered="false">
      <div class="kpi-head">
        <span class="kpi-label">成功请求数</span>
        <span class="kpi-icon-badge" aria-hidden="true"><ApiOutlined /></span>
      </div>
      <div class="kpi-value-row">
        <span class="kpi-value tabular">{{ metrics ? formatInteger(metrics.requestCount) : '--' }}</span>
        <span v-if="reqDelta" class="delta-badge tabular" :class="reqDelta.direction">
          较上期 {{ reqDelta.label }}
        </span>
      </div>
      <div class="kpi-foot">
        <div class="kpi-meta-row tabular">
          <span>单次均值 <strong>{{ avgTokens }}</strong> Tokens</span>
          <span>单次均费 <strong>{{ avgCost }}</strong></span>
        </div>
      </div>
    </a-card>

    <!-- 4. 计量与计费健康度 -->
    <a-card
      class="kpi-card kpi-card-clickable"
      :loading="loading"
      :bordered="false"
      tabindex="0"
      role="button"
      aria-label="查看计量与计费口径拆解"
      @click="emit('open-quality')"
      @keydown.enter.prevent="emit('open-quality')"
      @keydown.space.prevent="emit('open-quality')"
    >
      <div class="kpi-head">
        <span class="kpi-label">计量与计费健康度</span>
        <span
          v-if="metrics"
          class="status-pill"
          :class="quality.health === 'attention' ? 'attention' : 'healthy'"
        >
          {{ quality.health === 'attention' ? '需关注' : '健康' }}
        </span>
      </div>
      <div class="kpi-value-row">
        <span class="kpi-value tabular">{{ metrics ? `${quality.exactPercent.toFixed(1)}%` : '--' }}</span>
        <span class="detail-trigger">查看拆解 <RightOutlined /></span>
      </div>
      <div class="kpi-foot">
        <div class="split-bar" aria-label="计量质量分布">
          <div class="seg-exact" :style="{ width: `${quality.exactPercent}%` }" />
          <div class="seg-estimated" :style="{ width: `${quality.estimatedPercent}%` }" />
          <div class="seg-unknown" :style="{ width: `${quality.unknownPercent}%` }" />
        </div>
        <div class="kpi-meta-row tabular">
          <span>精确 <strong>{{ metrics ? formatCompactNumber(quality.exactCount) : '--' }}</strong></span>
          <span>预估 <strong>{{ metrics ? formatInteger(quality.estimatedCount) : '--' }}</strong></span>
          <span>未知 <strong>{{ metrics ? formatInteger(quality.unknownCount) : '--' }}</strong></span>
        </div>
      </div>
    </a-card>
  </section>
</template>

<style lang="scss" scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.kpi-card {
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  transition: border-color 0.15s ease;

  :deep(.ant-card-body) {
    height: 100%;
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &:hover {
    border-color: theme-alpha('text-secondary', 0.25);
  }
}

.kpi-card-clickable {
  cursor: pointer;

  &:hover,
  &:focus-visible {
    border-color: $color-primary;
    outline: none;
  }

  &:focus-visible {
    box-shadow: 0 0 0 2px $color-focus;
  }
}

.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-label {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-secondary;
}

.kpi-icon-badge {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  color: $color-text-secondary;
  display: grid;
  place-items: center;
  font-size: 14px;
}

.kpi-value-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.kpi-value {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: $color-text-primary;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.delta-badge,
.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: $font-size-caption;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
}

.delta-badge {
  &.up {
    background: $color-primary-bg;
    color: $color-primary;
  }

  &.down {
    background: var(--verse-success-bg);
    color: $color-success;
  }

  &.flat {
    background: $color-bg-secondary;
    color: $color-text-secondary;
  }
}

.status-pill {
  &.healthy {
    background: var(--verse-success-bg);
    color: $color-success;
  }

  &.attention {
    background: var(--verse-warning-bg);
    color: $color-warning;
  }
}

.detail-trigger {
  font-size: $font-size-caption;
  font-weight: 500;
  color: $color-primary;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.kpi-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid $color-border;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.split-bar {
  height: 5px;
  border-radius: 3px;
  background: $color-border;
  overflow: hidden;
  display: flex;
  gap: 1px;
}

.seg-in {
  background: var(--verse-chart-line-1, #1677ff);
}

.seg-out {
  background: var(--verse-chart-line-2, #13a8a8);
}

.seg-exact {
  background: $color-success;
}

.seg-estimated {
  background: $color-warning;
}

.seg-unknown {
  background: $color-danger;
}

.kpi-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;

  strong {
    color: $color-text-primary;
    font-weight: 500;
  }
}

.legend-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.swatch {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  display: inline-block;
  flex-shrink: 0;
}

.swatch-in {
  background: var(--verse-chart-line-1, #1677ff);
}

.swatch-out {
  background: var(--verse-chart-line-2, #13a8a8);
}

.pct-hint {
  color: $color-text-tertiary;
}

.unpriced-warn {
  color: $color-warning;
  font-weight: 500;
}

.priced-ok {
  color: $color-success;
}

@media (max-width: 1200px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 576px) {
  .kpi-grid {
    grid-template-columns: 1fr;
  }
}
</style>
