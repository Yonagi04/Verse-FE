<script setup lang="ts">
import { computed, ref } from 'vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import type { UsageGranularity, UsageMetrics, UsagePoint } from '@/types/usage'
import { useChartAppearance } from '@/hooks/useChartAppearance'
import { fenToYuanDecimal, formatYuan } from '@/utils/money'
import {
  escapeTooltipHtml,
  formatBucketLabel,
  formatCompactNumber,
  formatInteger,
  formatShortYuan,
  toBigIntSafe,
  type UsageChartStyle,
  type UsageTrendMetric,
} from '@/utils/usage'

use([CanvasRenderer, LineChart, BarChart, GridComponent, LegendComponent, TooltipComponent])

const props = withDefaults(defineProps<{
  points: UsagePoint[]
  loading?: boolean
  title: string
  dataDelayMinutes?: number
  interactive?: boolean
  granularity?: UsageGranularity
  total?: UsageMetrics | null
  previousPoints?: UsagePoint[]
  compareEnabled?: boolean
  compareLoading?: boolean
  compareDisabled?: boolean
  compareTooltip?: string
}>(), {
  loading: false,
  interactive: false,
  compareEnabled: false,
  compareLoading: false,
  compareDisabled: false,
  compareTooltip: '',
})

const emit = defineEmits<{
  'update:compareEnabled': [value: boolean]
}>()

const metric = ref<UsageTrendMetric>('tokens')
const chartStyle = ref<UsageChartStyle>('area')
const appearance = useChartAppearance()

const activeMetric = computed<UsageTrendMetric>(() => (props.interactive ? metric.value : 'tokens'))
const activeStyle = computed<UsageChartStyle>(() => (props.interactive ? chartStyle.value : 'area'))

const granularityLabel = computed(() => {
  const map: Record<UsageGranularity, string> = { hour: '按小时', day: '按日', week: '按周', month: '按月' }
  return props.granularity ? map[props.granularity] : ''
})

const subtitle = computed(() => {
  if (!props.interactive) return ''
  const metricDesc: Record<UsageTrendMetric, string> = {
    tokens: '输入与输出 Token 消耗变化',
    cost: '预估费用（元）变化趋势',
    requests: 'API 成功调用请求数趋势',
  }
  return `${granularityLabel.value ? `${granularityLabel.value}聚合 · ` : ''}${metricDesc[activeMetric.value]}`
})

const hasData = computed(() =>
  props.points.some(p => toBigIntSafe(p.totalTokens) > 0n || toBigIntSafe(p.requestCount) > 0n),
)

function pointNumericValue(point: UsagePoint, kind: UsageTrendMetric): number {
  if (kind === 'cost') return fenToYuanDecimal(point.estimatedCostFen).toNumber()
  if (kind === 'requests') return Number(toBigIntSafe(point.requestCount))
  return Number(toBigIntSafe(point.totalTokens))
}

function formatYAxisValue(val: number): string {
  if (activeMetric.value === 'cost') {
    if (val >= 1000) return `¥${(val / 1000).toFixed(1)}k`
    return `¥${val}`
  }
  return formatCompactNumber(val)
}

const summaryStats = computed(() => {
  if (!props.points.length || !hasData.value) return null
  let peakPoint = props.points[0]
  let peakVal = -1
  let sumVal = 0
  for (const pt of props.points) {
    const v = pointNumericValue(pt, activeMetric.value)
    sumVal += v
    if (v > peakVal) {
      peakVal = v
      peakPoint = pt
    }
  }
  const avgVal = sumVal / props.points.length
  const formatVal = (v: number): string => {
    if (activeMetric.value === 'cost') return formatShortYuan(String(Math.round(v * 100)))
    if (activeMetric.value === 'requests') return `${formatInteger(BigInt(Math.round(v)))} 次`
    return `${formatCompactNumber(v)} Tokens`
  }

  let ratioText = '—'
  const inputSum = props.total
    ? Number(toBigIntSafe(props.total.inputTokens))
    : props.points.reduce((acc, p) => acc + Number(toBigIntSafe(p.inputTokens)), 0)
  const outputSum = props.total
    ? Number(toBigIntSafe(props.total.outputTokens))
    : props.points.reduce((acc, p) => acc + Number(toBigIntSafe(p.outputTokens)), 0)
  if (outputSum > 0) {
    ratioText = `${(inputSum / outputSum).toFixed(1)} : 1`
  } else if (inputSum > 0) {
    ratioText = '全为输入'
  }

  return {
    peak: `${formatBucketLabel(peakPoint.bucket, props.granularity)} · ${formatVal(peakVal)}`,
    avg: formatVal(avgVal),
    ratio: ratioText,
  }
})

interface AxisTooltipItem {
  dataIndex: number
}

const option = computed(() => {
  const theme = appearance.value
  const isBar = activeStyle.value === 'bar'
  const labels = props.points.map(p => formatBucketLabel(p.bucket, props.granularity))
  const showCompare = Boolean(props.interactive && props.compareEnabled && props.previousPoints?.length)

  const series: Array<Record<string, unknown>> = []
  const legendData: string[] = []

  if (activeMetric.value === 'tokens') {
    legendData.push('输入 Token', '输出 Token')
    if (isBar) {
      series.push(
        {
          name: '输入 Token',
          type: 'bar',
          stack: 'tokens',
          barMaxWidth: 28,
          itemStyle: { color: theme.line1, borderRadius: [0, 0, 2, 2] },
          data: props.points.map(p => Number(toBigIntSafe(p.inputTokens))),
        },
        {
          name: '输出 Token',
          type: 'bar',
          stack: 'tokens',
          barMaxWidth: 28,
          itemStyle: { color: theme.line2, borderRadius: [4, 4, 0, 0] },
          data: props.points.map(p => Number(toBigIntSafe(p.outputTokens))),
        },
      )
    } else {
      series.push(
        {
          name: '输入 Token',
          type: 'line',
          stack: props.interactive ? 'tokens' : undefined,
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: theme.line1 },
          lineStyle: { color: theme.line1, width: 2.2 },
          areaStyle: { color: theme.line1Fill },
          data: props.points.map(p => Number(toBigIntSafe(p.inputTokens))),
        },
        {
          name: '输出 Token',
          type: 'line',
          stack: props.interactive ? 'tokens' : undefined,
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: theme.line2 },
          lineStyle: { color: theme.line2, width: 2 },
          areaStyle: { color: theme.line2Fill },
          data: props.points.map(p => Number(toBigIntSafe(p.outputTokens))),
        },
      )
    }
  } else if (activeMetric.value === 'cost') {
    legendData.push('预估费用')
    series.push({
      name: '预估费用',
      type: isBar ? 'bar' : 'line',
      smooth: !isBar,
      barMaxWidth: 28,
      symbol: 'circle',
      symbolSize: 6,
      showSymbol: false,
      itemStyle: { color: theme.line1, borderRadius: isBar ? [4, 4, 0, 0] : undefined },
      lineStyle: isBar ? undefined : { color: theme.line1, width: 2.2 },
      areaStyle: isBar ? undefined : { color: theme.line1Fill },
      data: props.points.map(p => fenToYuanDecimal(p.estimatedCostFen).toDecimalPlaces(4).toNumber()),
    })
  } else {
    legendData.push('成功请求数')
    series.push({
      name: '成功请求数',
      type: isBar ? 'bar' : 'line',
      smooth: !isBar,
      barMaxWidth: 28,
      symbol: 'circle',
      symbolSize: 6,
      showSymbol: false,
      itemStyle: { color: theme.line1, borderRadius: isBar ? [4, 4, 0, 0] : undefined },
      lineStyle: isBar ? undefined : { color: theme.line1, width: 2.2 },
      areaStyle: isBar ? undefined : { color: theme.line1Fill },
      data: props.points.map(p => Number(toBigIntSafe(p.requestCount))),
    })
  }

  if (showCompare && props.previousPoints) {
    legendData.push('上一周期')
    const prevPoints = props.previousPoints
    const compareData = props.points.map((_, index) => {
      const prev = prevPoints[index]
      return prev ? pointNumericValue(prev, activeMetric.value) : null
    })
    series.push({
      name: '上一周期',
      type: 'line',
      smooth: true,
      symbol: 'none',
      itemStyle: { color: theme.compare },
      lineStyle: { color: theme.compare, width: 1.6, type: 'dashed' },
      data: compareData,
    })
  }

  return {
    tooltip: {
      trigger: 'axis',
      ...theme.tooltip,
      padding: [10, 12],
      borderWidth: 1,
      axisPointer: {
        type: isBar ? 'shadow' : 'line',
        lineStyle: { color: theme.primary, type: 'dashed', width: 1 },
        shadowStyle: { color: theme.pointer },
      },
      formatter: (items: AxisTooltipItem[]) => {
        const first = Array.isArray(items) ? items[0] : undefined
        if (!first) return ''
        const pt = props.points[first.dataIndex]
        if (!pt) return ''
        const bucketText = escapeTooltipHtml(formatBucketLabel(pt.bucket, props.granularity))
        const prev = showCompare ? props.previousPoints?.[first.dataIndex] : undefined
        const rows = [
          `<div style="font-weight:600;margin-bottom:6px;padding-bottom:5px;border-bottom:1px solid ${theme.border};">${bucketText}</div>`,
          `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.8;"><span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${theme.line1};margin-right:6px;"></span>输入 Token</span><strong>${formatInteger(pt.inputTokens)}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.8;"><span><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${theme.line2};margin-right:6px;"></span>输出 Token</span><strong>${formatInteger(pt.outputTokens)}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.8;"><span>总 Token</span><strong>${formatCompactNumber(pt.totalTokens)}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.8;"><span>预估费用</span><strong>${formatYuan(pt.estimatedCostFen)}</strong></div>`,
          `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.8;"><span>成功请求</span><strong>${formatInteger(pt.requestCount)}</strong></div>`,
        ]
        if (prev) {
          const prevLabel = activeMetric.value === 'cost'
            ? formatYuan(prev.estimatedCostFen)
            : (activeMetric.value === 'requests' ? formatInteger(prev.requestCount) : formatCompactNumber(prev.totalTokens))
          rows.push(`<div style="display:flex;justify-content:space-between;gap:16px;margin-top:4px;padding-top:4px;border-top:1px dashed ${theme.border};color:${theme.text};"><span>上一周期 (${escapeTooltipHtml(formatBucketLabel(prev.bucket, props.granularity))})</span><strong>${prevLabel}</strong></div>`)
        }
        return rows.join('')
      },
    },
    legend: {
      data: legendData,
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 8,
      itemGap: 16,
      textStyle: { color: theme.text, fontSize: 12 },
    },
    grid: { left: 12, right: 14, top: 38, bottom: 26, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: isBar,
      data: labels,
      axisLabel: { margin: 12, hideOverlap: true, color: theme.text, fontSize: 11 },
      axisLine: { lineStyle: { color: theme.axis } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: theme.text,
        fontSize: 11,
        formatter: (val: number) => formatYAxisValue(val),
      },
      splitLine: { lineStyle: { color: theme.grid } },
    },
    series,
  }
})

function handleCompareChange(checked: boolean) {
  if (props.compareDisabled) return
  emit('update:compareEnabled', checked)
}
</script>

<template>
  <a-card class="trend-card" :loading="loading" :bordered="false">
    <template #title>
      <div class="card-heading">
        <div class="title-line">
          <span class="title-text">{{ title }}</span>
          <small v-if="!interactive && dataDelayMinutes" class="delay-hint">
            用量统计并非实时更新，数据可能有约 {{ dataDelayMinutes }} 分钟延迟
          </small>
        </div>
        <span v-if="interactive && subtitle" class="card-subtitle">{{ subtitle }}</span>
      </div>
    </template>

    <template v-if="interactive" #extra>
      <div class="trend-controls">
        <a-tooltip :title="compareDisabled && compareTooltip ? compareTooltip : undefined">
          <a-checkbox
            :checked="compareEnabled"
            :disabled="compareLoading || compareDisabled"
            @update:checked="handleCompareChange"
          >
            <span class="compare-label">对比上周期</span>
          </a-checkbox>
        </a-tooltip>
        <a-radio-group v-model:value="metric" size="small" button-style="solid" aria-label="趋势指标">
          <a-radio-button value="tokens">Token</a-radio-button>
          <a-radio-button value="cost">预估费用</a-radio-button>
          <a-radio-button value="requests">请求数</a-radio-button>
        </a-radio-group>
        <a-radio-group v-model:value="chartStyle" size="small" aria-label="图表形态">
          <a-radio-button value="area">面积图</a-radio-button>
          <a-radio-button value="bar">柱状图</a-radio-button>
        </a-radio-group>
      </div>
    </template>

    <a-empty v-if="!loading && !hasData" description="当前范围暂无用量" class="chart-empty" />
    <VChart v-else class="chart" :option="option" autoresize aria-label="用量趋势图" />

    <div v-if="interactive && summaryStats" class="trend-foot tabular">
      <div class="mini-stat">
        <span>周期峰值</span>
        <strong>{{ summaryStats.peak }}</strong>
      </div>
      <div class="mini-stat">
        <span>桶均值</span>
        <strong>{{ summaryStats.avg }}</strong>
      </div>
      <div class="mini-stat">
        <span>输入 / 输出比</span>
        <strong>{{ summaryStats.ratio }}</strong>
      </div>
    </div>
  </a-card>
</template>

<style lang="scss" scoped>
.trend-card {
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

.title-line {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.title-text {
  font-size: 15px;
  font-weight: 600;
  color: $color-text-primary;
}

.card-subtitle,
.delay-hint {
  font-size: $font-size-caption;
  font-weight: 400;
  color: $color-text-tertiary;
}

.trend-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.compare-label {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.chart {
  width: 100%;
  height: 292px;
}

.chart-empty {
  margin: 56px 0;
}

.trend-foot {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid $color-border;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.mini-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;

  span {
    font-size: $font-size-caption;
    color: $color-text-tertiary;
  }

  strong {
    font-size: 13px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

@media (max-width: 768px) {
  .trend-card {
    :deep(.ant-card-head-wrapper) {
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    :deep(.ant-card-extra) {
      margin-inline-start: 0;
      padding: 0;
    }
  }

  .trend-foot {
    grid-template-columns: 1fr;
    gap: 8px;
  }
}
</style>
