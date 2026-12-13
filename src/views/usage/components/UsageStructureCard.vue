<script setup lang="ts">
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import type { UsageBreakdownDimension, UsageBreakdownItem, UsageBreakdownOrder, UsageMetrics } from '@/types/usage'
import { useChartAppearance } from '@/hooks/useChartAppearance'
import { formatCompactNumber, formatInteger, formatRatioPercent, formatShortYuan, toBigIntSafe } from '@/utils/usage'

use([CanvasRenderer, PieChart, TooltipComponent])

interface DonutSegment {
  id: string
  label: string
  ratio: number
  value: number
  valueText: string
  color: string
  clickable: boolean
  item: UsageBreakdownItem | null
}

const props = defineProps<{
  items: UsageBreakdownItem[]
  total: UsageMetrics | null
  dimension: UsageBreakdownDimension
  orderBy: UsageBreakdownOrder
  loading?: boolean
  activeFilterId?: string
  resolveItemFilterId: (item: UsageBreakdownItem) => string
  canDrilldownItem: (item: UsageBreakdownItem) => boolean
}>()

const emit = defineEmits<{
  drilldown: [item: UsageBreakdownItem]
}>()

const appearance = useChartAppearance()
const hoveredIdx = ref<number | null>(null)

const dimensionLabel = computed(() => ({
  model: '按模型',
  api_key: '按 API Key',
  member: '按成员',
}[props.dimension]))

const metricLabel = computed(() => ({
  totalTokens: '总 Token',
  estimatedCostFen: '预估费用',
  requestCount: '请求数',
}[props.orderBy]))

function formatMetricByOrder(raw: string | bigint): string {
  if (props.orderBy === 'estimatedCostFen') return formatShortYuan(String(raw))
  if (props.orderBy === 'totalTokens') return formatCompactNumber(raw)
  return formatInteger(raw)
}

const segments = computed<DonutSegment[]>(() => {
  const palette = appearance.value.seriesColors
  const top5 = props.items.slice(0, 5)
  const rest = props.items.slice(5)

  const list: DonutSegment[] = top5.map((item, idx) => {
    const raw = item.metrics[props.orderBy]
    return {
      id: item.id,
      label: item.label,
      ratio: Number(item.ratio) || 0,
      value: Number(toBigIntSafe(raw)),
      valueText: formatMetricByOrder(raw),
      color: palette[idx % palette.length],
      clickable: props.canDrilldownItem(item),
      item,
    }
  })

  if (rest.length) {
    const restSum = rest.reduce((acc, item) => acc + toBigIntSafe(item.metrics[props.orderBy]), 0n)
    const restRatio = rest.reduce((acc, item) => acc + (Number(item.ratio) || 0), 0)
    list.push({
      id: '__others__',
      label: `其他 ${rest.length} 项`,
      ratio: restRatio,
      value: Number(restSum),
      valueText: formatMetricByOrder(restSum),
      color: palette[5] ?? '#98a2b3',
      clickable: false,
      item: null,
    })
  }
  return list
})

const totalDisplay = computed(() => {
  if (props.total) return formatMetricByOrder(props.total[props.orderBy])
  const sum = props.items.reduce((acc, item) => acc + toBigIntSafe(item.metrics[props.orderBy]), 0n)
  return formatMetricByOrder(sum)
})

const centerDisplay = computed(() => {
  if (hoveredIdx.value !== null && segments.value[hoveredIdx.value]) {
    const seg = segments.value[hoveredIdx.value]
    return { label: seg.label, value: seg.valueText, pct: formatRatioPercent(seg.ratio) }
  }
  return { label: metricLabel.value, value: totalDisplay.value, pct: '100%' }
})

const option = computed(() => {
  const theme = appearance.value
  return {
    tooltip: { show: false },
    series: [
      {
        type: 'pie',
        radius: ['66%', '88%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        padAngle: segments.value.length > 1 ? 2 : 0,
        itemStyle: { borderRadius: 4 },
        label: { show: false },
        emphasis: { scale: true, scaleSize: 4 },
        data: segments.value.map(seg => ({
          name: seg.label,
          value: seg.value > 0 ? seg.value : 0,
          itemStyle: { color: seg.color },
        })),
      },
    ],
    color: theme.seriesColors,
  }
})

function handleChartMouseOver(params: { dataIndex?: number }) {
  if (typeof params.dataIndex === 'number') hoveredIdx.value = params.dataIndex
}

function handleChartMouseOut() {
  hoveredIdx.value = null
}

function handleChartClick(params: { dataIndex?: number }) {
  if (typeof params.dataIndex !== 'number') return
  const seg = segments.value[params.dataIndex]
  if (seg?.clickable && seg.item) emit('drilldown', seg.item)
}

function isSelected(seg: DonutSegment): boolean {
  if (!seg.item || !props.activeFilterId) return false
  return props.resolveItemFilterId(seg.item) === props.activeFilterId
}
</script>

<template>
  <a-card class="structure-card" :loading="loading" :bordered="false">
    <template #title>
      <div class="card-heading">
        <span class="title-text">消耗结构分布</span>
        <span class="card-subtitle">{{ dimensionLabel }} · {{ metricLabel }}占比</span>
      </div>
    </template>

    <a-empty v-if="!loading && !segments.length" description="当前范围暂无分布数据" class="empty-box" />

    <div v-else class="donut-layout">
      <div class="donut-stage">
        <VChart
          class="donut-chart"
          :option="option"
          autoresize
          aria-label="消耗占比环形图"
          @mouseover="handleChartMouseOver"
          @mouseout="handleChartMouseOut"
          @click="handleChartClick"
        />
        <div class="donut-center">
          <span class="center-label" :title="centerDisplay.label">{{ centerDisplay.label }}</span>
          <strong class="center-val tabular">{{ centerDisplay.value }}</strong>
          <small class="center-pct tabular">{{ centerDisplay.pct }}</small>
        </div>
      </div>

      <div class="donut-list">
        <button
          v-for="(seg, idx) in segments"
          :key="seg.id"
          type="button"
          class="donut-row"
          :class="{ active: hoveredIdx === idx, selected: isSelected(seg) }"
          :disabled="!seg.clickable"
          @mouseenter="hoveredIdx = idx"
          @mouseleave="hoveredIdx = null"
          @click="seg.clickable && seg.item && emit('drilldown', seg.item)"
        >
          <span class="swatch" :style="{ background: seg.color }" />
          <span class="row-name" :title="seg.label">{{ seg.label }}</span>
          <span class="row-val tabular">{{ seg.valueText }}</span>
          <span class="row-pct tabular">{{ formatRatioPercent(seg.ratio) }}</span>
        </button>
      </div>

      <div class="donut-hint">点击列表或环形扇区可快速下钻筛选看板</div>
    </div>
  </a-card>
</template>

<style lang="scss" scoped>
.structure-card {
  height: 100%;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  display: flex;
  flex-direction: column;

  :deep(.ant-card-head) {
    min-height: 54px;
    padding: 12px 20px;
    border-bottom: 1px solid $color-border;
  }

  :deep(.ant-card-body) {
    flex: 1;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
  }
}

.card-heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.title-text {
  font-size: 15px;
  font-weight: 600;
  color: $color-text-primary;
}

.card-subtitle {
  font-size: $font-size-caption;
  font-weight: 400;
  color: $color-text-tertiary;
}

.empty-box {
  margin: auto 0;
}

.donut-layout {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
}

.donut-stage {
  position: relative;
  width: 184px;
  height: 184px;
  margin: 2px auto 0;
}

.donut-chart {
  width: 100%;
  height: 100%;
}

.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;
  padding: 0 20px;
}

.center-label {
  font-size: 11px;
  color: $color-text-tertiary;
  max-width: 112px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.center-val {
  font-size: 17px;
  font-weight: 600;
  color: $color-text-primary;
  margin-top: 2px;
}

.center-pct {
  font-size: 11px;
  font-weight: 500;
  color: $color-primary;
  margin-top: 2px;
}

.donut-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.donut-row {
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: $radius-button;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;

  &:hover:not(:disabled),
  &.active:not(:disabled) {
    background: $color-bg-hover;
  }

  &.selected {
    background: var(--verse-selected);
  }

  &:disabled {
    cursor: default;
    opacity: 0.78;
  }
}

.swatch {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  flex-shrink: 0;
}

.row-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-val {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  white-space: nowrap;
}

.row-pct {
  width: 44px;
  text-align: right;
  font-size: $font-size-caption;
  font-weight: 600;
  color: $color-text-primary;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.donut-hint {
  padding-top: 8px;
  border-top: 1px solid $color-border;
  text-align: center;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

@media (max-width: 1200px) and (min-width: 769px) {
  .donut-layout {
    flex-direction: row;
    align-items: center;
    gap: 24px;
  }

  .donut-list {
    flex: 1;
  }

  .donut-hint {
    display: none;
  }
}
</style>
