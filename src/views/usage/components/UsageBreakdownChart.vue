<script setup lang="ts">
import { computed } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import type { UsageBreakdownItem, UsageBreakdownOrder } from '@/types/usage'
import { useChartAppearance } from '@/hooks/useChartAppearance'
import { fenToYuanDecimal, formatYuan } from '@/utils/money'
import { escapeTooltipHtml, formatCompactNumber, formatInteger, formatRatioPercent, toBigIntSafe } from '@/utils/usage'

use([CanvasRenderer, BarChart, GridComponent, TooltipComponent])

const props = defineProps<{
  items: UsageBreakdownItem[]
  orderBy: UsageBreakdownOrder
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [item: UsageBreakdownItem]
}>()

const appearance = useChartAppearance()

const metricLabel = computed(() => ({
  totalTokens: '总 Token',
  estimatedCostFen: '预估费用（元）',
  requestCount: '请求数',
}[props.orderBy]))

function numericValue(item: UsageBreakdownItem): number {
  if (props.orderBy === 'estimatedCostFen') {
    return fenToYuanDecimal(item.metrics.estimatedCostFen).toDecimalPlaces(4).toNumber()
  }
  return Number(toBigIntSafe(item.metrics[props.orderBy]))
}

function formattedValue(item: UsageBreakdownItem): string {
  if (props.orderBy === 'estimatedCostFen') return formatYuan(item.metrics.estimatedCostFen)
  return formatInteger(item.metrics[props.orderBy])
}

interface BarTooltipParam {
  dataIndex: number
}

const chartHeight = computed(() => `${Math.max(240, Math.min(520, props.items.length * 42 + 64))}px`)

const option = computed(() => {
  const theme = appearance.value
  return {
    grid: { left: 150, right: 40, top: 16, bottom: 38, containLabel: false },
    tooltip: {
      trigger: 'axis',
      ...theme.tooltip,
      padding: [10, 12],
      borderWidth: 1,
      axisPointer: { type: 'shadow', shadowStyle: { color: theme.pointer } },
      formatter: (values: BarTooltipParam[]) => {
        const first = Array.isArray(values) ? values[0] : undefined
        if (!first) return ''
        const item = props.items[first.dataIndex]
        if (!item) return ''
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${escapeTooltipHtml(item.label)}</div>`,
          `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${metricLabel.value}</span><strong>${formattedValue(item)}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:14px;"><span>占比</span><strong>${formatRatioPercent(item.ratio, 2)}</strong></div>`,
        ].join('')
      },
    },
    xAxis: {
      type: 'value',
      name: metricLabel.value,
      nameLocation: 'middle',
      nameGap: 26,
      nameTextStyle: { color: theme.text, fontSize: 11 },
      axisLabel: {
        color: theme.text,
        fontSize: 11,
        formatter: (val: number) => (props.orderBy === 'estimatedCostFen' ? `¥${val}` : formatCompactNumber(val)),
      },
      splitLine: { lineStyle: { color: theme.grid } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: props.items.map(item => item.label),
      axisLabel: { width: 132, overflow: 'truncate', color: theme.textPrimary, fontSize: 12 },
      axisLine: { lineStyle: { color: theme.axis } },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 22,
        data: props.items.map(item => numericValue(item)),
        itemStyle: { color: theme.line1, borderRadius: [0, 5, 5, 0] },
      },
    ],
  }
})

function handleBarClick(params: { dataIndex?: number }) {
  if (typeof params.dataIndex !== 'number') return
  const item = props.items[params.dataIndex]
  if (item) emit('select', item)
}
</script>

<template>
  <div class="bar-chart-wrap">
    <a-empty v-if="!loading && !items.length" description="当前范围暂无排行数据" />
    <VChart
      v-else
      class="chart"
      :style="{ height: chartHeight }"
      :option="option"
      autoresize
      aria-label="用量维度排行榜"
      @click="handleBarClick"
    />
  </div>
</template>

<style lang="scss" scoped>
.bar-chart-wrap {
  width: 100%;
  padding: 8px 0;
}

.chart {
  width: 100%;
}
</style>
