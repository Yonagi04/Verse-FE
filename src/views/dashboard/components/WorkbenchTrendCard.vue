<script setup lang="ts">
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import type { UsagePoint } from '@/types/usage'
import { useChartAppearance } from '@/hooks/useChartAppearance'
import { fenToYuanDecimal } from '@/utils/money'
import { formatWorkbenchYuan, type WorkbenchTrendMetric, type WorkbenchTrendRange } from '@/utils/workbench'

use([CanvasRenderer, LineChart, GridComponent, LegendComponent, TooltipComponent])

const props = withDefaults(defineProps<{
  points: UsagePoint[]
  range: WorkbenchTrendRange
  loading?: boolean
  dataDelayMinutes?: number
  allow30d?: boolean
}>(), {
  allow30d: true,
})

const emit = defineEmits<{
  'update:range': [value: WorkbenchTrendRange]
}>()

const metric = ref<WorkbenchTrendMetric>('tokens')
const appearance = useChartAppearance()

const hasData = computed(() =>
  props.points.some((p) => {
    if (metric.value === 'tokens') return BigInt(p.totalTokens || '0') > 0n
    if (metric.value === 'requests') return BigInt(p.requestCount || '0') > 0n
    return Number(p.estimatedCostFen || 0) > 0
  }),
)

const periodSummary = computed(() => {
  if (!props.points.length) return ''
  let totalTokens = 0n
  let totalReq = 0n
  let totalFen = 0
  for (const p of props.points) {
    totalTokens += BigInt(p.totalTokens || '0')
    totalReq += BigInt(p.requestCount || '0')
    totalFen += Number(p.estimatedCostFen || 0)
  }
  const rangeLabel = props.range === '24h' ? '近 24 小时' : props.range === '7d' ? '近 7 天' : '近 30 天'
  return `${rangeLabel}合计：${totalTokens.toLocaleString()} Tokens · 预估 ${formatWorkbenchYuan(String(totalFen))} · ${totalReq.toLocaleString()} 次请求`
})

const option = computed(() => {
  const labels = props.points.map((p) =>
    props.range === '24h' ? p.bucket.replace('T', ' ').slice(5, 16) : p.bucket.slice(5, 10),
  )

  const series =
    metric.value === 'tokens'
      ? [
          {
            name: '输入 Token',
            type: 'line',
            smooth: true,
            itemStyle: { color: appearance.value.line1 },
            lineStyle: { color: appearance.value.line1, width: 2 },
            data: props.points.map((p) => Number(p.inputTokens || 0)),
          },
          {
            name: '输出 Token',
            type: 'line',
            smooth: true,
            itemStyle: { color: appearance.value.line2 },
            lineStyle: { color: appearance.value.line2, width: 2 },
            data: props.points.map((p) => Number(p.outputTokens || 0)),
          },
        ]
      : metric.value === 'cost'
        ? [
            {
              name: '预估费用 (元)',
              type: 'line',
              smooth: true,
              areaStyle: { opacity: 0.14 },
              itemStyle: { color: appearance.value.line1 },
              lineStyle: { color: appearance.value.line1, width: 2.5 },
              data: props.points.map((p) =>
                Number(fenToYuanDecimal(p.estimatedCostFen || '0').toDecimalPlaces(2).toString()),
              ),
            },
          ]
        : [
            {
              name: '请求次数',
              type: 'line',
              smooth: true,
              areaStyle: { opacity: 0.14 },
              itemStyle: { color: appearance.value.line1 },
              lineStyle: { color: appearance.value.line1, width: 2.5 },
              data: props.points.map((p) => Number(p.requestCount || 0)),
            },
          ]

  return {
    tooltip: {
      trigger: 'axis',
      ...appearance.value.tooltip,
      axisPointer: { lineStyle: { color: appearance.value.axis } },
    },
    legend: {
      data: series.map((s) => s.name),
      top: 0,
      left: 'center',
      textStyle: { color: appearance.value.text },
    },
    grid: { left: 52, right: 20, top: 44, bottom: 32, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLabel: { margin: 12, hideOverlap: true, color: appearance.value.text },
      axisLine: { lineStyle: { color: appearance.value.axis } },
      axisTick: { lineStyle: { color: appearance.value.axis } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: appearance.value.text },
      splitLine: { lineStyle: { color: appearance.value.grid } },
    },
    series,
  }
})
</script>

<template>
  <a-card class="wb-card" :loading="loading">
    <template #title>
      <div class="card-header-row">
        <span class="card-title-text">用量与成本趋势</span>
        <div class="chart-controls">
          <a-radio-group v-model:value="metric" size="small" button-style="solid">
            <a-radio-button value="tokens">Token</a-radio-button>
            <a-radio-button value="cost">费用</a-radio-button>
            <a-radio-button value="requests">请求数</a-radio-button>
          </a-radio-group>
          <a-radio-group
            :value="range"
            size="small"
            @update:value="(val: WorkbenchTrendRange) => emit('update:range', val)"
          >
            <a-radio-button value="24h">24 小时</a-radio-button>
            <a-radio-button value="7d">近 7 天</a-radio-button>
            <a-radio-button v-if="allow30d" value="30d">近 30 天</a-radio-button>
          </a-radio-group>
        </div>
      </div>
    </template>

    <a-empty v-if="!loading && !hasData" description="当前周期暂无用量数据，完成首次调用后将自动绘制趋势" />
    <VChart v-else class="trend-chart" :option="option" autoresize aria-label="用量与成本趋势图" />

    <div class="trend-footer">
      <span class="summary-text">{{ periodSummary }}</span>
      <span class="delay-text">
        <template v-if="dataDelayMinutes">统计延迟约 {{ dataDelayMinutes }} 分钟 · </template>
        <router-link to="/usage" class="inline-link">完整用量报表 →</router-link>
      </span>
    </div>
  </a-card>
</template>

<style lang="scss" scoped>
.wb-card {
  border-radius: $radius-card;
}

.card-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.card-title-text {
  font-size: $font-size-h3;
  font-weight: 600;
  color: $color-text-primary;
}

.chart-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.trend-chart {
  height: 270px;
  width: 100%;
}

.trend-footer {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid $color-border;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

.summary-text {
  color: $color-text-secondary;
}

.inline-link {
  color: $color-primary;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}
</style>
