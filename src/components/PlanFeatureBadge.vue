<script setup lang="ts">
import { computed } from 'vue'
import { CrownOutlined, LockOutlined } from '@ant-design/icons-vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { PLAN_TIER_LABELS, type TenantPlanTier } from '@/types/tenantPlan'

const props = withDefaults(defineProps<{
  /** 所需最低套餐等级 */
  tier: 'STANDARD' | 'PREMIUM'
  /** 悬停说明文案 */
  tooltip?: string
  /** 是否允许点击打开升级弹窗 */
  clickable?: boolean
}>(), {
  tooltip: undefined,
  clickable: true,
})

const planStore = useTenantPlanStore()

const label = computed(() => PLAN_TIER_LABELS[props.tier as TenantPlanTier])
const resolvedTooltip = computed(() =>
  props.tooltip ?? `此功能需升级至${label.value}及以上方案使用，点击查看方案详情`,
)

function handleClick() {
  if (!props.clickable) return
  planStore.openUpgradeModal(props.tier)
}
</script>

<template>
  <a-tooltip :title="resolvedTooltip">
    <button
      type="button"
      class="plan-feature-badge"
      :class="[`tier-${tier.toLowerCase()}`, { clickable }]"
      :disabled="!clickable"
      @click.stop="handleClick"
    >
      <CrownOutlined v-if="tier === 'PREMIUM'" class="badge-icon" />
      <LockOutlined v-else class="badge-icon" />
      <span>{{ label }}</span>
    </button>
  </a-tooltip>
</template>

<style lang="scss" scoped>
.plan-feature-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  border: 1px solid transparent;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;

  &.clickable {
    cursor: pointer;

    &:hover {
      transform: translateY(-1px);
    }

    &:focus-visible {
      outline: 2px solid $color-focus;
      outline-offset: 2px;
    }
  }

  &.tier-standard {
    color: $color-primary;
    background: theme-alpha('link', 0.1);
    border-color: theme-alpha('link', 0.24);

    &.clickable:hover {
      background: theme-alpha('link', 0.16);
    }
  }

  &.tier-premium {
    color: $color-warning;
    background: theme-alpha('warning', 0.12);
    border-color: theme-alpha('warning', 0.3);

    &.clickable:hover {
      background: theme-alpha('warning', 0.2);
    }
  }
}

.badge-icon {
  font-size: 11px;
}
</style>
