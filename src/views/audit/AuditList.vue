<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { normalizePlanTier } from '@/types/tenantPlan'
import { listAuditLogs } from '@/api/audit'
import { message } from 'ant-design-vue'
import { getTenantMembers } from '@/api/tenant'
import { formatDateTime } from '@/utils/date'
import PaginationBar from '@/components/PaginationBar.vue'
import AuditDetailDrawer from './AuditDetailDrawer.vue'
import type { LlmAuditInfo, LlmAuditListRespDTO } from '@/types/audit'
import type { TenantMemberInfo } from '@/types/tenant'

const tenantStore = useTenantStore()
const planStore = useTenantPlanStore()

const tenantId = computed(() => tenantStore.currentTenantId)
const serverPlanLocked = ref(false)
const auditPlanLocked = computed(() => {
  if (serverPlanLocked.value) return true
  if (planStore.plan?.tenantId === tenantId.value && planStore.entitlement) {
    return planStore.entitlement.auditEnabled === false
  }
  return normalizePlanTier(tenantStore.currentTenant?.planTier) === 'FREE'
})
const data = ref<LlmAuditListRespDTO | null>(null)
const loading = ref(false)
const pageNum = ref(1)
const pageSize = ref(10)

const userIdFilter = ref<string | null>(null)
const members = ref<TenantMemberInfo[]>([])

const detailVisible = ref(false)
const detailRecord = ref<LlmAuditInfo | null>(null)
let fetchSequence = 0
let lastRequestedKey: string | null = null

function currentQueryKey(): string {
  return `${tenantId.value ?? ''}:${planStore.planRevision}:${pageNum.value}:${pageSize.value}:${userIdFilter.value ?? ''}`
}

// 权限只来源于当前租户统一状态。
const selectedRole = computed(() => tenantStore.currentRole)

const canFilterByUser = computed(() => selectedRole.value === 'ADMIN' || selectedRole.value === 'SUPER_ADMIN')

const memberOptions = computed(() =>
  members.value.map((m) => ({ value: m.userId, label: m.nickname || m.username })),
)

const emptyDescription = computed(() => {
  if (canFilterByUser.value && userIdFilter.value) {
    return '该成员暂无审计记录，可能尚未产生调用记录，或租户未开启「模型调用审计」'
  }
  return '暂无审计记录，可能尚未产生调用记录，或租户未开启「模型调用审计」'
})

const columns = [
  { title: '调用时间', key: 'createTime', width: 170 },
  { title: '用户', dataIndex: 'username', key: 'username', width: 120 },
  { title: '模型', dataIndex: 'model', key: 'model', width: 140 },
  { title: '输入概略', dataIndex: 'promptPreview', key: 'promptPreview', ellipsis: true },
  { title: 'Token', dataIndex: 'totalTokens', key: 'totalTokens', width: 90 },
  { title: '耗时', key: 'latencyMs', width: 100 },
  { title: '状态', key: 'status', width: 90 },
  { title: '操作', key: 'action', width: 80 },
]

function formatLatency(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`
}

async function fetchLogs() {
  const targetTenantId = tenantId.value
  if (!targetTenantId || auditPlanLocked.value) {
    fetchSequence++
    lastRequestedKey = null
    data.value = null
    loading.value = false
    return
  }
  const queryKey = currentQueryKey()
  lastRequestedKey = queryKey
  const sequence = ++fetchSequence
  loading.value = true
  try {
    const resp = await listAuditLogs(
      targetTenantId,
      pageNum.value,
      pageSize.value,
      canFilterByUser.value ? userIdFilter.value ?? undefined : undefined,
      { silentError: true },
    )
    if (sequence !== fetchSequence || tenantId.value !== targetTenantId) return
    data.value = resp
    serverPlanLocked.value = false
    if (data.value.auditList.length === 0 && pageNum.value > 1) {
      pageNum.value--
    }
  } catch (error) {
    if (sequence !== fetchSequence || tenantId.value !== targetTenantId) return
    lastRequestedKey = null
    const code = (error as { code?: string; response?: { data?: { code?: string } } })?.code
      ?? (error as { response?: { data?: { code?: string } } })?.response?.data?.code
    if (code === 'A001809') {
      serverPlanLocked.value = true
      data.value = null
      return
    }
    const text = error instanceof Error ? error.message : '加载调用日志失败'
    message.error(text)
  } finally {
    if (sequence === fetchSequence) {
      loading.value = false
    }
  }
}

async function fetchMembers() {
  if (!tenantId.value || !canFilterByUser.value) return
  try {
    const resp = await getTenantMembers(tenantId.value, 1, 100)
    members.value = resp.tenantMembers ?? []
  } catch {
    // handled by interceptor
  }
}

// 合并租户切换、方案升级与延迟到达的权限解锁，避免升级或切租户同 tick 发出重复请求。
watch(
  [tenantId, () => planStore.planRevision, auditPlanLocked],
  ([nextTenantId, nextPlanRev, nextLocked], [prevTenantId, prevPlanRev, prevLocked] = [null, 0, true]) => {
    if (nextTenantId !== prevTenantId) {
      detailVisible.value = false
      detailRecord.value = null
      serverPlanLocked.value = false
      lastRequestedKey = null
      if (!nextTenantId) {
        fetchSequence++
        data.value = null
        members.value = []
        loading.value = false
        return
      }
      pageNum.value = 1
      userIdFilter.value = null
      void fetchMembers()
      if (!nextLocked) {
        void fetchLogs()
      } else {
        fetchSequence++
        data.value = null
        loading.value = false
      }
      return
    }
    if (!nextTenantId) return
    if (nextPlanRev !== prevPlanRev) {
      serverPlanLocked.value = false
      lastRequestedKey = null
      if (!auditPlanLocked.value) {
        void fetchLogs()
      } else {
        fetchSequence++
        data.value = null
        loading.value = false
      }
      return
    }
    if (nextLocked) {
      fetchSequence++
      lastRequestedKey = null
      data.value = null
      loading.value = false
    } else if (prevLocked) {
      void fetchLogs()
    }
  },
  { immediate: true },
)

watch([pageNum, pageSize], () => {
  if (tenantId.value && !auditPlanLocked.value && lastRequestedKey !== currentQueryKey()) {
    void fetchLogs()
  }
})

watch(userIdFilter, () => {
  if (pageNum.value !== 1) {
    pageNum.value = 1
    return
  }
  if (tenantId.value && !auditPlanLocked.value && lastRequestedKey !== currentQueryKey()) {
    void fetchLogs()
  }
})

function openDetail(record: LlmAuditInfo) {
  detailRecord.value = record
  detailVisible.value = true
}

function handleRowClick(record: LlmAuditInfo) {
  return { onClick: () => openDetail(record) }
}
</script>

<template>
  <div class="audit-list">
    <div class="page-header">
      <div>
        <h2 class="page-title">调用日志</h2>
        <p class="page-desc">查看租户内 LLM 模型调用审计记录，排查失败原因与用量明细</p>
      </div>
    </div>

    <!-- Has tenant -->
    <a-card v-if="tenantId && auditPlanLocked" :bordered="false">
      <a-result
        status="info"
        title="当前方案不支持查看模型调用审计"
        sub-title="全量模型调用审计（含 S3 请求/响应归档）为标准版及以上专属能力；降级期间既有审计数据会安全保留，升级后立即恢复查看。"
      >
        <template #extra>
          <a-button type="primary" @click="planStore.openUpgradeModal('STANDARD')">
            升级方案
          </a-button>
        </template>
      </a-result>
    </a-card>
    <a-card v-else-if="tenantId" :bordered="false">
      <div class="list-toolbar">
        <a-select
          v-if="canFilterByUser"
          v-model:value="userIdFilter"
          :options="memberOptions"
          allow-clear
          placeholder="全部用户"
          style="width: 200px"
        />
      </div>

      <a-table
        :columns="columns"
        :data-source="data?.auditList ?? []"
        :loading="loading"
        :pagination="false"
        row-key="id"
        :custom-row="handleRowClick"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'createTime'">
            {{ formatDateTime(record.createTime) }}
          </template>

          <template v-else-if="column.key === 'latencyMs'">
            {{ formatLatency(record.latencyMs) }}
          </template>

          <template v-else-if="column.key === 'status'">
            <a-tag v-if="record.status === 'SUCCESS'" color="green">成功</a-tag>
            <a-tag v-else color="red">失败</a-tag>
          </template>

          <template v-else-if="column.key === 'action'">
            <a-button type="link" size="small" @click.stop="openDetail(record)">
              详情
            </a-button>
          </template>
        </template>

        <template #emptyText>
          <a-empty :description="emptyDescription" />
        </template>
      </a-table>

      <PaginationBar
        v-if="data && data.total > 0"
        v-model:current-page="pageNum"
        v-model:page-size="pageSize"
        :total-pages="data.totalPages"
        :total="data.total"
        page-jump-id="auditPageJump"
      />
    </a-card>

    <!-- No tenant -->
    <a-card v-else :bordered="false">
      <a-empty description="你还没有加入任何租户">
        <router-link to="/tenants" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">前往租户管理</a-button>
        </router-link>
      </a-empty>
    </a-card>

    <AuditDetailDrawer
      v-if="tenantId"
      v-model:visible="detailVisible"
      :tenant-id="tenantId"
      :record="detailRecord"
    />
  </div>
</template>

<style lang="scss" scoped>
.audit-list {
  max-width: 1400px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;

  .page-title {
    font-size: $font-size-title;
    font-weight: 600;
    color: $color-text-primary;
    margin: 0 0 8px 0;
  }

  .page-desc {
    color: $color-text-secondary;
    margin: 0;
  }
}

.page-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}

.list-toolbar {
  margin-bottom: 16px;
}
</style>
