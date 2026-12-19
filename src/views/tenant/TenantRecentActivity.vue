<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { getTenantActivityStatus, listTenantActivities } from '@/api/tenant'
import { isTenantActivityDisabledError, isTenantActivityPlanLockedError } from '@/utils/tenantActivity'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { useTenantStore } from '@/stores/tenant'
import { normalizePlanTier } from '@/types/tenantPlan'
import TenantActivityEntry from './TenantActivityEntry.vue'
import type { TenantActivityItemRespDTO } from '@/types/tenant'

const props = defineProps<{
  tenantId: string
}>()

const tenantStore = useTenantStore()
const planStore = useTenantPlanStore()
const visible = ref(false)
const loading = ref(false)
const loaded = ref(false)
const failed = ref(false)
const items = ref<TenantActivityItemRespDTO[]>([])
let loadSequence = 0
let loadedVersionKey: string | null = null

const planLocked = computed(() =>
  planStore.plan?.tenantId === props.tenantId
    ? !planStore.entitlement?.activityRecordingEnabled
    : tenantStore.currentTenant?.tenantId === props.tenantId
      && normalizePlanTier(tenantStore.currentTenant?.planTier) === 'FREE',
)

async function loadRecentActivities() {
  if (planLocked.value) {
    loadSequence++
    loadedVersionKey = null
    visible.value = false
    loading.value = false
    loaded.value = false
    failed.value = false
    items.value = []
    return
  }
  const versionKey = `${props.tenantId}:${planStore.planRevision}`
  if (loadedVersionKey === versionKey) {
    return
  }
  loadedVersionKey = versionKey
  const sequence = ++loadSequence
  const targetTenantId = props.tenantId
  try {
    const status = await getTenantActivityStatus(targetTenantId)
    if (sequence !== loadSequence) return
    if (!status.enabled) {
      visible.value = false
      items.value = []
      loaded.value = false
      return
    }
    visible.value = true
    loading.value = true
    failed.value = false
    try {
      const response = await listTenantActivities(
        targetTenantId,
        { limit: 3 },
        { silentError: true },
      )
      if (sequence !== loadSequence) return
      items.value = response.items.slice(0, 3)
      loaded.value = true
    } catch (error) {
      if (sequence !== loadSequence) return
      if (isTenantActivityDisabledError(error) || isTenantActivityPlanLockedError(error)) {
        visible.value = false
        return
      }
      failed.value = true
      const text = error instanceof Error ? error.message : '动态加载失败'
      message.error(text)
    } finally {
      if (sequence === loadSequence) {
        loading.value = false
      }
    }
  } catch {
    if (sequence === loadSequence) {
      loadedVersionKey = null
    }
    // 状态请求错误由统一请求拦截器处理。
  }
}

watch(
  [() => props.tenantId, planLocked, () => planStore.planRevision],
  () => {
    void loadRecentActivities()
  },
  { immediate: true },
)
</script>

<template>
  <a-card v-if="visible" size="small" class="recent-activity-card" title="最近动态">
    <template #extra>
      <router-link :to="`/tenants/${tenantId}/activities`">全部</router-link>
    </template>
    <a-spin :spinning="loading">
      <div v-if="items.length" class="recent-list">
        <TenantActivityEntry
          v-for="item in items"
          :key="item.eventId"
          :item="item"
          compact
        />
      </div>
      <div v-else-if="loaded" class="recent-empty">租户暂时没有动态哦</div>
      <div v-else-if="failed" class="recent-empty">暂时无法加载动态</div>
    </a-spin>
  </a-card>
</template>

<style lang="scss" scoped>
.recent-activity-card {
  border-radius: $radius-card;
  background: $color-bg-secondary;

  :deep(.ant-card-body) {
    padding: 4px 16px 8px;
  }
}

.recent-list > :deep(.activity-entry:not(:last-child)) {
  border-bottom: 1px solid $color-border;
}

.recent-empty {
  padding: 22px 0;
  color: $color-text-secondary;
  text-align: center;
}
</style>
