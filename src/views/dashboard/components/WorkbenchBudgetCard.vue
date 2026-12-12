<script setup lang="ts">
import type { BudgetCardViewModel } from '@/utils/workbench'

defineProps<{
  tenantId: string
  budget: BudgetCardViewModel
  canManage: boolean
  loading?: boolean
}>()
</script>

<template>
  <a-card class="wb-card" :loading="loading">
    <template #title>
      <span class="card-title-text">预算与风控</span>
    </template>
    <template #extra>
      <a-tag :color="budget.statusColor">{{ budget.statusLabel }}</a-tag>
    </template>

    <template v-if="budget.status === 'normal' || budget.status === 'warning' || budget.status === 'limited'">
      <div class="budget-header">
        <span class="used-value">{{ budget.usedText }}</span>
        <span class="limit-value">{{ budget.periodLabel }} {{ budget.limitText }}</span>
      </div>
      <a-progress
        :percent="budget.percent"
        :show-info="false"
        :status="budget.status === 'limited' ? 'exception' : budget.status === 'warning' ? 'active' : 'normal'"
        :stroke-color="budget.status === 'warning' ? '#fa8c16' : undefined"
      />
      <p class="budget-msg">{{ budget.message }}</p>
    </template>
    <template v-else>
      <p class="budget-msg">{{ budget.message }}</p>
    </template>

    <div v-if="canManage" class="budget-footer">
      <router-link :to="`/tenants/${tenantId}`" custom v-slot="{ href, navigate }">
        <a-button size="small" :href="href" @click="navigate">
          {{ budget.status === 'unconfigured' ? '开启预算保护' : '管理预算与预警' }}
        </a-button>
      </router-link>
    </div>
  </a-card>
</template>

<style lang="scss" scoped>
.wb-card {
  border-radius: $radius-card;
}

.card-title-text {
  font-size: $font-size-h3;
  font-weight: 600;
  color: $color-text-primary;
}

.budget-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.used-value {
  font-size: 20px;
  font-weight: 700;
  color: $color-text-primary;
  font-variant-numeric: tabular-nums;
}

.limit-value {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.budget-msg {
  margin: 10px 0 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.55;
}

.budget-footer {
  margin-top: 12px;
}
</style>
