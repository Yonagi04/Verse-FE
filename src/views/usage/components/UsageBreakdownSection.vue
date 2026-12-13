<script setup lang="ts">
import { computed, ref } from 'vue'
import { BarChartOutlined, SearchOutlined, UnorderedListOutlined } from '@ant-design/icons-vue'
import type { UsageBreakdownDimension, UsageBreakdownItem, UsageBreakdownOrder } from '@/types/usage'
import { formatYuan } from '@/utils/money'
import {
  computeUsageQuality,
  formatCompactNumber,
  formatInteger,
  formatRatioPercent,
  toBigIntSafe,
  type UsageRankView,
} from '@/utils/usage'
import UsageBreakdownChart from './UsageBreakdownChart.vue'

const props = defineProps<{
  items: UsageBreakdownItem[]
  dimension: UsageBreakdownDimension
  orderBy: UsageBreakdownOrder
  limit: number
  canReadAll: boolean
  loading?: boolean
  activeFilterId?: string
  resolveItemFilterId: (item: UsageBreakdownItem) => string
  canDrilldownItem: (item: UsageBreakdownItem) => boolean
}>()

const emit = defineEmits<{
  'update:dimension': [value: UsageBreakdownDimension]
  'update:orderBy': [value: UsageBreakdownOrder]
  'update:limit': [value: number]
  drilldown: [item: UsageBreakdownItem]
  detail: [item: UsageBreakdownItem]
}>()

const searchKeyword = ref('')
const viewMode = ref<UsageRankView>('table')

const entityTitle = computed(() => ({
  model: '模型服务',
  api_key: 'API Key',
  member: '成员',
}[props.dimension]))

const filteredItems = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return props.items
  return props.items.filter(item => item.label.toLowerCase().includes(kw))
})

const maxRatio = computed(() => {
  const top = filteredItems.value[0]
  const ratio = top ? Number(top.ratio) : 0
  return ratio > 0 ? ratio : 1
})

const columns = computed(() => [
  { title: '排名', key: 'rank', width: 64 },
  { title: entityTitle.value, dataIndex: 'label', key: 'label', width: 220, ellipsis: true },
  { title: '总 Token（入 / 出）', key: 'totalTokens', align: 'right' as const, width: 185 },
  { title: '成功请求', key: 'requestCount', align: 'right' as const, width: 112 },
  { title: '预估费用', key: 'cost', align: 'right' as const, width: 150 },
  { title: '计量质量', key: 'quality', width: 162 },
  { title: '占比', key: 'ratio', width: 174 },
  { title: '操作', key: 'action', align: 'right' as const, width: 144, fixed: 'right' as const },
])

function isFiltered(item: UsageBreakdownItem): boolean {
  if (!props.activeFilterId) return false
  return props.resolveItemFilterId(item) === props.activeFilterId
}

function ratioBarWidth(ratio: string): string {
  const num = Number(ratio) || 0
  if (num <= 0) return '0%'
  return `${Math.max(4, (num / maxRatio.value) * 100).toFixed(1)}%`
}

function entityBadge(label: string): string {
  const clean = label.trim()
  return clean ? clean.slice(0, 2).toUpperCase() : '--'
}

function handleCustomRow(record: UsageBreakdownItem) {
  return {
    onClick: () => emit('detail', record),
  }
}

function rowClassName(record: UsageBreakdownItem): string {
  return isFiltered(record) ? 'highlighted-row' : ''
}
</script>

<template>
  <a-card class="breakdown-card" :loading="loading" :bordered="false">
    <template #title>
      <a-radio-group
        :value="dimension"
        button-style="solid"
        size="middle"
        aria-label="排行维度"
        @update:value="emit('update:dimension', $event)"
      >
        <a-radio-button value="model">按模型</a-radio-button>
        <a-radio-button value="api_key">按 API Key</a-radio-button>
        <a-radio-button v-if="canReadAll" value="member">按成员</a-radio-button>
      </a-radio-group>
    </template>

    <template #extra>
      <div class="breakdown-controls">
        <a-input
          v-model:value="searchKeyword"
          class="search-input"
          allow-clear
          placeholder="搜索当前排行项"
          aria-label="搜索当前排行项"
        >
          <template #prefix><SearchOutlined class="search-icon" /></template>
        </a-input>

        <a-select
          :value="orderBy"
          class="order-select"
          aria-label="排序指标"
          @update:value="emit('update:orderBy', $event)"
        >
          <a-select-option value="totalTokens">按总 Token</a-select-option>
          <a-select-option value="estimatedCostFen">按预估费用</a-select-option>
          <a-select-option value="requestCount">按请求数</a-select-option>
        </a-select>

        <a-select
          :value="limit"
          class="limit-select"
          aria-label="显示数量"
          @update:value="emit('update:limit', $event)"
        >
          <a-select-option :value="5">前 5 项</a-select-option>
          <a-select-option :value="10">前 10 项</a-select-option>
          <a-select-option :value="20">前 20 项</a-select-option>
          <a-select-option :value="50">前 50 项</a-select-option>
        </a-select>

        <a-radio-group v-model:value="viewMode" aria-label="排行视图">
          <a-radio-button value="table" title="明细表（内嵌占比条）">
            <UnorderedListOutlined /> 明细表
          </a-radio-button>
          <a-radio-button value="bar" title="横向排行图">
            <BarChartOutlined /> 排行图
          </a-radio-button>
        </a-radio-group>
      </div>
    </template>

    <div v-if="viewMode === 'table'" class="table-container">
      <a-table
        :columns="columns"
        :data-source="filteredItems"
        row-key="id"
        :pagination="false"
        :scroll="{ x: 960 }"
        :custom-row="handleCustomRow"
        :row-class-name="rowClassName"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'rank'">
            <span class="rank-badge tabular" :class="{ top: index < 3 }">{{ index + 1 }}</span>
          </template>

          <template v-else-if="column.key === 'label'">
            <div class="entity-cell">
              <span class="entity-badge">{{ entityBadge(record.label) }}</span>
              <a-tooltip :title="record.label" placement="topLeft">
                <span class="entity-name">{{ record.label }}</span>
              </a-tooltip>
            </div>
          </template>

          <template v-else-if="column.key === 'totalTokens'">
            <div class="metric-main tabular" :class="{ sorted: orderBy === 'totalTokens' }">
              {{ formatInteger(record.metrics.totalTokens) }}
            </div>
            <div class="metric-sub tabular">
              入 {{ formatCompactNumber(record.metrics.inputTokens) }} / 出 {{ formatCompactNumber(record.metrics.outputTokens) }}
            </div>
          </template>

          <template v-else-if="column.key === 'requestCount'">
            <span class="metric-main tabular" :class="{ sorted: orderBy === 'requestCount' }">
              {{ formatInteger(record.metrics.requestCount) }}
            </span>
          </template>

          <template v-else-if="column.key === 'cost'">
            <div class="metric-main tabular" :class="{ sorted: orderBy === 'estimatedCostFen' }">
              {{ formatYuan(record.metrics.estimatedCostFen) }}
            </div>
            <div v-if="toBigIntSafe(record.metrics.unpricedCount) > 0n" class="metric-sub warn tabular">
              含 {{ formatInteger(record.metrics.unpricedCount) }} 笔未定价
            </div>
          </template>

          <template v-else-if="column.key === 'quality'">
            <a-tooltip
              :title="`精确 ${formatInteger(record.metrics.exactUsageCount)} · 预估 ${formatInteger(record.metrics.estimatedUsageCount)} · 未知 ${formatInteger(record.metrics.unknownUsageCount)}`"
            >
              <div class="quality-cell">
                <div class="quality-bar">
                  <div class="seg-exact" :style="{ width: `${computeUsageQuality(record.metrics).exactPercent}%` }" />
                  <div class="seg-estimated" :style="{ width: `${computeUsageQuality(record.metrics).estimatedPercent}%` }" />
                  <div class="seg-unknown" :style="{ width: `${computeUsageQuality(record.metrics).unknownPercent}%` }" />
                </div>
                <div class="quality-meta tabular">
                  <span>精确 {{ computeUsageQuality(record.metrics).exactPercent.toFixed(1) }}%</span>
                  <span>{{ formatInteger(record.metrics.estimatedUsageCount) }}/{{ formatInteger(record.metrics.unknownUsageCount) }}</span>
                </div>
              </div>
            </a-tooltip>
          </template>

          <template v-else-if="column.key === 'ratio'">
            <div class="ratio-cell">
              <div class="ratio-track">
                <div class="ratio-fill" :style="{ width: ratioBarWidth(record.ratio) }" />
              </div>
              <span class="ratio-num tabular">{{ formatRatioPercent(record.ratio, 1) }}</span>
            </div>
          </template>

          <template v-else-if="column.key === 'action'">
            <div class="row-actions" @click.stop>
              <a-tooltip :title="canDrilldownItem(record) ? undefined : '该历史项已不在当前可选筛选列表中'">
                <a-button
                  type="link"
                  size="small"
                  :disabled="!canDrilldownItem(record)"
                  @click="emit('drilldown', record)"
                >
                  {{ isFiltered(record) ? '取消筛选' : '下钻' }}
                </a-button>
              </a-tooltip>
              <a-button type="link" size="small" @click="emit('detail', record)">详情</a-button>
            </div>
          </template>
        </template>

        <template #emptyText>
          <a-empty :description="searchKeyword ? `未找到匹配「${searchKeyword}」的排行项` : '当前范围暂无排行数据'" />
        </template>
      </a-table>
    </div>

    <UsageBreakdownChart
      v-else
      :items="filteredItems"
      :order-by="orderBy"
      :loading="loading"
      @select="emit('detail', $event)"
    />
  </a-card>
</template>

<style lang="scss" scoped>
.breakdown-card {
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;

  :deep(.ant-card-head) {
    min-height: 58px;
    padding: 12px 20px;
    border-bottom: 1px solid $color-border;
  }

  :deep(.ant-card-body) {
    padding: 0;
  }

  :deep(.ant-table-tbody > tr) {
    cursor: pointer;
  }

  :deep(.ant-table-tbody > tr.highlighted-row > td) {
    background: var(--verse-selected);
  }
}

.breakdown-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.search-input {
  width: 196px;
}

.search-icon {
  color: $color-text-tertiary;
}

.order-select {
  width: 124px;
}

.limit-select {
  width: 96px;
}

.table-container {
  width: 100%;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.rank-badge {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  font-size: $font-size-caption;
  font-weight: 600;
  color: $color-text-secondary;
  background: $color-bg-secondary;

  &.top {
    background: $color-primary-bg;
    color: $color-primary;
  }
}

.entity-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.entity-badge {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 600;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  color: $color-text-primary;
}

.entity-name {
  font-weight: 500;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-main {
  font-weight: 500;
  color: $color-text-primary;

  &.sorted {
    color: $color-primary;
    font-weight: 600;
  }
}

.metric-sub {
  font-size: 11px;
  color: $color-text-tertiary;
  margin-top: 2px;

  &.warn {
    color: $color-warning;
  }
}

.quality-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 120px;
}

.quality-bar {
  height: 5px;
  border-radius: 3px;
  background: $color-border;
  overflow: hidden;
  display: flex;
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

.quality-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: $color-text-secondary;
}

.ratio-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ratio-track {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  overflow: hidden;
}

.ratio-fill {
  height: 100%;
  border-radius: 3px;
  background: var(--verse-chart-line-1, #1677ff);
}

.ratio-num {
  width: 44px;
  text-align: right;
  font-size: $font-size-caption;
  font-weight: 600;
  color: $color-text-primary;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;

  :deep(.ant-btn-link) {
    padding: 0 4px;
  }
}

@media (max-width: 960px) {
  .breakdown-card {
    :deep(.ant-card-head-wrapper) {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }

    :deep(.ant-card-extra) {
      width: 100%;
      margin-inline-start: 0;
      padding: 0;
    }
  }

  .search-input {
    width: 100%;
  }
}
</style>
