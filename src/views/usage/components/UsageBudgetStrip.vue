<script setup lang="ts">
import { computed } from 'vue'
import { SafetyCertificateOutlined, WarningOutlined } from '@ant-design/icons-vue'
import type { TenantCostStatus } from '@/types/tenantCostBudget'
import { BUDGET_PERIOD_LABELS, formatBudgetYuan, getBudgetUsage } from '@/utils/costBudget'

const props = defineProps<{
  status: TenantCostStatus | null
  tenantId: string
}>()

const fullStatus = computed(() =>
  props.status && props.status.visibility === 'FULL' && props.status.costLimit.enabled
    ? props.status
    : null,
)

const dataReady = computed(() => fullStatus.value?.availability === 'READY')

const periodRows = computed(() => {
  if (!fullStatus.value) return []
  return fullStatus.value.periods
    .filter(period => period.limitFen !== null)
    .map(period => {
      const used = dataReady.value ? period.usedCostFen : null
      const usage = getBudgetUsage(used, period.limitFen)
      const limited = dataReady.value && period.effective
      const warning = !limited && (usage?.percent ?? 0) >= 80
      return {
        key: period.period,
        label: `${BUDGET_PERIOD_LABELS[period.period]}预算`,
        usedText: formatBudgetYuan(used),
        limitText: formatBudgetYuan(period.limitFen),
        percent: usage?.percent ?? 0,
        percentLabel: usage?.label ?? '--',
        level: limited ? 'danger' : (warning ? 'warning' : 'normal'),
      }
    })
})

const hasAlert = computed(() => {
  if (!fullStatus.value) return false
  return fullStatus.value.budgetState === 'LIMITED'
    || periodRows.value.some(row => row.level !== 'normal')
    || Boolean(fullStatus.value.reconciliation?.pendingCount)
})

const headingText = computed(() => {
  if (!fullStatus.value) return '租户预算进度'
  if (fullStatus.value.budgetState === 'LIMITED') return '租户成本已达限额'
  const high = periodRows.value.find(row => row.level === 'warning')
  if (high) return `预算预警 · ${high.label}已达 ${high.percentLabel}`
  return '租户预算进度'
})

const settingsPath = computed(() => `/tenants/${props.tenantId}?tab=settings`)
</script>

<template>
  <section
    v-if="fullStatus && periodRows.length"
    class="budget-strip"
    :class="{ 'is-alert': hasAlert }"
    aria-label="租户周期成本预算进度"
  >
    <div class="budget-title">
      <WarningOutlined v-if="hasAlert" class="budget-icon warn" />
      <SafetyCertificateOutlined v-else class="budget-icon" />
      <div class="budget-title-copy">
        <strong>{{ headingText }}</strong>
        <span v-if="fullStatus.reconciliation?.pendingCount" class="reconcile-hint">
          另有 {{ fullStatus.reconciliation.pendingCount }} 笔待核对费用
        </span>
      </div>
    </div>

    <div class="budget-items">
      <div v-for="item in periodRows" :key="item.key" class="budget-item">
        <div class="budget-item-top tabular">
          <span class="period-name">{{ item.label }}</span>
          <strong class="period-val">
            {{ item.usedText }}
            <span class="period-limit">/ {{ item.limitText }} ({{ item.percentLabel }})</span>
          </strong>
        </div>
        <div class="budget-track">
          <div class="budget-fill" :class="item.level" :style="{ width: `${Math.min(100, item.percent)}%` }" />
        </div>
      </div>
    </div>

    <router-link :to="settingsPath" custom v-slot="{ href, navigate }">
      <a-button size="small" :href="href" @click="navigate">预算设置</a-button>
    </router-link>
  </section>
</template>

<style lang="scss" scoped>
.budget-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;

  &.is-alert {
    border-color: theme-alpha('warning', 0.45);
    background: var(--verse-warning-bg);
  }
}

.budget-title {
  display: flex;
  align-items: center;
  gap: 9px;
  white-space: nowrap;
}

.budget-icon {
  font-size: 16px;
  color: $color-primary;

  &.warn {
    color: $color-warning;
  }
}

.budget-title-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;

  strong {
    font-size: 13px;
    font-weight: 600;
    color: $color-text-primary;
  }
}

.reconcile-hint {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.budget-items {
  flex: 1;
  min-width: 260px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 14px;
}

.budget-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.budget-item-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: $font-size-caption;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.period-name {
  color: $color-text-secondary;
}

.period-val {
  color: $color-text-primary;
  font-weight: 600;
}

.period-limit {
  font-weight: 400;
  color: $color-text-tertiary;
}

.budget-track {
  height: 5px;
  border-radius: 3px;
  background: $color-border;
  overflow: hidden;
}

.budget-fill {
  height: 100%;
  border-radius: 3px;
  background: $color-primary;
  transition: width 0.25s ease;

  &.warning {
    background: $color-warning;
  }

  &.danger {
    background: $color-danger;
  }
}

@media (max-width: 768px) {
  .budget-items {
    grid-template-columns: 1fr;
  }
}
</style>
