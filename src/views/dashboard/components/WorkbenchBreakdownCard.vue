<script setup lang="ts">
import { formatBigIntCount, formatWorkbenchYuan } from '@/utils/workbench'
import type { UsageBreakdown, UsageBreakdownDimension } from '@/types/usage'

defineProps<{
  breakdown: UsageBreakdown | null
  dimension: UsageBreakdownDimension
  canReadAll: boolean
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:dimension': [value: UsageBreakdownDimension]
}>()

const PALETTE = ['#1677ff', '#722ed1', '#13c2c2', '#fa8c16', '#52c41a']

function toPercent(ratio: string): number {
  const value = Number(ratio) * 100
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Number(value.toFixed(1))))
}
</script>

<template>
  <a-card class="wb-card" :loading="loading">
    <template #title>
      <div class="card-header-row">
        <span class="card-title-text">Top 消耗排行（近 7 天）</span>
        <a-radio-group
          :value="dimension"
          size="small"
          @update:value="(val: UsageBreakdownDimension) => emit('update:dimension', val)"
        >
          <a-radio-button value="model">按模型</a-radio-button>
          <a-radio-button value="api_key">按 API Key</a-radio-button>
          <a-radio-button v-if="canReadAll" value="member">按成员</a-radio-button>
        </a-radio-group>
      </div>
    </template>

    <a-empty v-if="!loading && !(breakdown?.items?.length)" description="近 7 天暂无消耗排行数据" />
    <div v-else class="breakdown-list">
      <div v-for="(item, index) in breakdown?.items ?? []" :key="item.id" class="breakdown-row">
        <div class="row-top">
          <div class="row-name">
            <span class="swatch" :style="{ background: PALETTE[index % PALETTE.length] }"></span>
            <span class="label-text" :title="item.label">{{ item.label }}</span>
          </div>
          <div class="row-stats">
            <span>{{ formatBigIntCount(item.metrics.totalTokens) }} Tokens</span>
            <strong class="cost-val">{{ formatWorkbenchYuan(item.metrics.estimatedCostFen) }}</strong>
            <span class="ratio-val">{{ toPercent(item.ratio) }}%</span>
          </div>
        </div>
        <div class="bar-track">
          <div
            class="bar-fill"
            :style="{
              width: `${toPercent(item.ratio)}%`,
              background: PALETTE[index % PALETTE.length],
            }"
          ></div>
        </div>
      </div>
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

.breakdown-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.breakdown-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.row-name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-weight: 500;
  color: $color-text-primary;
}

.label-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
}

.swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.row-stats {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-variant-numeric: tabular-nums;
}

.cost-val {
  color: $color-text-primary;
}

.ratio-val {
  min-width: 42px;
  text-align: right;
}

.bar-track {
  height: 7px;
  border-radius: 999px;
  background: $color-bg-secondary;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.3s ease;
}
</style>
