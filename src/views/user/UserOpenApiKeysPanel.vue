<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import axios from 'axios'
import { message, Modal } from 'ant-design-vue'
import {
  ApiOutlined,
  BookOutlined,
  EditOutlined,
  InfoCircleOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
} from '@ant-design/icons-vue'
import { listOpenApiKeys, revokeOpenApiKey } from '@/api/openapiKey'
import { useTenantStore } from '@/stores/tenant'
import {
  OPENAPI_KEY_EXPIRY_LABELS,
  type OpenApiKeyItemRespDTO,
  type OpenApiKeyStatus,
  type OpenApiKeyStatusFilter,
} from '@/types/openapiKey'
import OpenApiKeyCreateModal from './OpenApiKeyCreateModal.vue'
import OpenApiKeyRenameModal from './OpenApiKeyRenameModal.vue'

const PAGE_SIZE = 20
const MAX_VISIBLE_SCOPES = 4

const tenantStore = useTenantStore()
const loading = ref(false)
const failed = ref(false)
const revokingId = ref<string | null>(null)
const statusFilter = ref<OpenApiKeyStatusFilter>('ALL')
const page = ref(1)
const total = ref(0)
const activeCount = ref(0)
const maxActiveLimit = ref(20)
const items = ref<OpenApiKeyItemRespDTO[]>([])

const createModalOpen = ref(false)
const renameModalOpen = ref(false)
const renameTarget = ref<OpenApiKeyItemRespDTO | null>(null)

const quotaReached = computed(() => activeCount.value >= maxActiveLimit.value)

const tenantNameMap = computed(() => {
  const map = new Map<string, string>()
  for (const tenant of tenantStore.tenants || []) {
    map.set(tenant.tenantId, tenant.name)
  }
  return map
})

let requestSeq = 0
let activeController: AbortController | null = null

async function fetchKeys(targetPage = page.value) {
  const seq = ++requestSeq
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller
  loading.value = true
  failed.value = false
  try {
    const resp = await listOpenApiKeys(targetPage, PAGE_SIZE, statusFilter.value, {
      signal: controller.signal,
    })
    if (seq !== requestSeq) return
    const nextItems = resp.items || []
    const nextTotal = resp.total ?? 0
    if (nextItems.length === 0 && targetPage > 1 && nextTotal > 0) {
      const fallbackPage = Math.max(1, Math.min(targetPage - 1, resp.totalPages || 1))
      if (fallbackPage !== targetPage) {
        await fetchKeys(fallbackPage)
        return
      }
    }
    items.value = nextItems
    total.value = nextTotal
    page.value = resp.page ?? targetPage
    activeCount.value = resp.activeCount ?? 0
    maxActiveLimit.value = resp.maxActiveLimit ?? 20
  } catch (err) {
    if (seq !== requestSeq || axios.isCancel(err)) return
    failed.value = true
    // handled by interceptor
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      if (activeController === controller) {
        activeController = null
      }
    }
  }
}

onMounted(() => {
  void fetchKeys(1)
})

onBeforeUnmount(() => {
  activeController?.abort()
  activeController = null
})

function handleFilterChange() {
  void fetchKeys(1)
}

function handlePageChange(nextPage: number) {
  void fetchKeys(nextPage)
}

function openCreateModal() {
  if (quotaReached.value) {
    message.warning(`当前活跃 OpenAPI 密钥数量已达上限（${maxActiveLimit.value} 个），请先吊销不再使用的密钥`)
    return
  }
  createModalOpen.value = true
}

function openRenameModal(item: OpenApiKeyItemRespDTO) {
  renameTarget.value = item
  renameModalOpen.value = true
}

function handleRevoke(item: OpenApiKeyItemRespDTO) {
  if (item.status === 'REVOKED' || revokingId.value) return
  Modal.confirm({
    title: '吊销 OpenAPI 密钥',
    content: `确定要吊销「${item.name}」（${item.maskedKey}）吗？吊销后立即失效且无法恢复，使用此密钥的外部调用将立即返回 401。`,
    okText: '确认吊销',
    cancelText: '取消',
    okType: 'danger',
    onOk: async () => {
      if (revokingId.value) return
      revokingId.value = item.openApiKeyId
      try {
        await revokeOpenApiKey(item.openApiKeyId)
        message.success('OpenAPI 密钥已吊销')
        await fetchKeys(page.value)
      } catch {
        // handled by interceptor
      } finally {
        revokingId.value = null
      }
    },
  })
}

function statusMeta(status: OpenApiKeyStatus): { label: string; color: string } {
  switch (status) {
    case 'ACTIVE':
      return { label: '有效', color: 'success' }
    case 'EXPIRED':
      return { label: '已过期', color: 'warning' }
    case 'REVOKED':
      return { label: '已吊销', color: 'default' }
  }
}

function isLegacyFullAccess(item: OpenApiKeyItemRespDTO): boolean {
  return item.legacyFullAccess === true || (item.legacyFullAccess === undefined && item.scopes == null)
}

function isCorruptScopeKey(item: OpenApiKeyItemRespDTO): boolean {
  return item.legacyFullAccess === false && (!item.scopes || item.scopes.length === 0)
}

function visibleScopes(item: OpenApiKeyItemRespDTO): string[] {
  return (item.scopes || []).slice(0, MAX_VISIBLE_SCOPES)
}

function hiddenScopeCount(item: OpenApiKeyItemRespDTO): number {
  return Math.max(0, (item.scopes?.length || 0) - MAX_VISIBLE_SCOPES)
}

function formatAllowedTenants(item: OpenApiKeyItemRespDTO): string {
  const ids = item.allowedTenantIds
  if (!ids || ids.length === 0) {
    return '全部已加入租户'
  }
  const names = ids.map((id) => tenantNameMap.value.get(id) || `租户 ${id}`)
  if (names.length <= 2) {
    return `限定租户：${names.join('、')}`
  }
  return `限定 ${names.length} 个租户：${names.slice(0, 2).join('、')} 等`
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatExpiry(item: OpenApiKeyItemRespDTO): string {
  if (item.expiryPolicy === 'NEVER' || !item.expiresAt) {
    return '长期有效'
  }
  const policyLabel = OPENAPI_KEY_EXPIRY_LABELS[item.expiryPolicy]
  return `${formatTime(item.expiresAt)}（${policyLabel}）`
}
</script>

<template>
  <section class="profile-card panel-card">
    <div class="panel-heading">
      <h2>OpenAPI 密钥</h2>
      <div class="heading-actions">
        <a-button
          href="/docs/openapi"
          target="_blank"
          rel="noopener noreferrer"
          class="docs-entry-btn"
        >
          <BookOutlined />查看开放平台文档
        </a-button>
        <a-button :loading="loading" :disabled="!!revokingId" @click="fetchKeys(page)">
          <ReloadOutlined />刷新
        </a-button>
        <a-button type="primary" :disabled="quotaReached" @click="openCreateModal">
          <PlusOutlined />创建密钥
        </a-button>
      </div>
    </div>

    <div class="toolbar">
      <a-radio-group v-model:value="statusFilter" size="small" @change="handleFilterChange">
        <a-radio-button value="ALL">全部</a-radio-button>
        <a-radio-button value="ACTIVE">有效</a-radio-button>
        <a-radio-button value="EXPIRED">已过期</a-radio-button>
        <a-radio-button value="REVOKED">已吊销</a-radio-button>
      </a-radio-group>
      <span class="quota-text">活跃密钥：<strong>{{ activeCount }}</strong> / {{ maxActiveLimit }}</span>
    </div>

    <div v-if="loading" class="state-card" aria-busy="true">
      <a-spin />
      <p>正在加载 OpenAPI 密钥…</p>
    </div>

    <div v-else-if="failed" class="state-card">
      <InfoCircleOutlined />
      <h3>OpenAPI 密钥暂时无法加载</h3>
      <a-button type="primary" @click="fetchKeys(page)">重新加载</a-button>
    </div>

    <div v-else-if="!items.length" class="state-card">
      <ApiOutlined />
      <h3>{{ statusFilter === 'ALL' ? '尚未创建 OpenAPI 密钥' : '当前筛选条件下暂无密钥' }}</h3>
      <p v-if="statusFilter === 'ALL'">创建后即可在服务端脚本或集成系统中使用 <code>Authorization: Bearer vok_...</code> 调用开放平台接口。</p>
      <a-button v-if="statusFilter === 'ALL'" type="primary" @click="openCreateModal">
        <PlusOutlined />创建第一个密钥
      </a-button>
    </div>

    <div v-else class="key-list">
      <article v-for="item in items" :key="item.openApiKeyId" class="key-row" :class="{ revoked: item.status === 'REVOKED' }">
        <span class="key-mark"><KeyOutlined /></span>
        <div class="key-copy">
          <div class="key-title">
            <strong>{{ item.name }}</strong>
            <a-tag :color="statusMeta(item.status).color">{{ statusMeta(item.status).label }}</a-tag>
            <a-tag v-if="item.expiryPolicy === 'NEVER' && item.status === 'ACTIVE'" color="gold">长期有效</a-tag>
            <a-tag v-if="isLegacyFullAccess(item)" color="orange">全权（历史密钥）</a-tag>
            <a-tag v-else-if="isCorruptScopeKey(item)" color="error">权限配置异常（建议吊销）</a-tag>
          </div>
          <div class="key-mask mono">{{ item.maskedKey }}</div>
          <div class="key-permissions">
            <template v-if="isLegacyFullAccess(item)">
              <span class="legacy-hint">继承账号全量开放平台权限，建议按最小权限 Scope 新建受限密钥后替换</span>
            </template>
            <template v-else-if="item.scopes?.length">
              <a-tag v-for="code in visibleScopes(item)" :key="code" color="blue" class="perm-tag">{{ code }}</a-tag>
              <a-tag v-if="hiddenScopeCount(item) > 0" class="perm-tag">+{{ hiddenScopeCount(item) }}</a-tag>
            </template>
            <a-tag v-if="item.allowedTenantIds?.length" color="purple" class="perm-tag">
              {{ formatAllowedTenants(item) }}
            </a-tag>
            <span v-else class="tenant-scope-text">租户范围：{{ formatAllowedTenants(item) }}</span>
          </div>
          <div class="key-meta">
            <span>有效期：{{ formatExpiry(item) }}</span>
            <span>创建于 {{ formatTime(item.createdAt) }}</span>
            <span v-if="item.lastUsedAt">最近使用 {{ formatTime(item.lastUsedAt) }}<template v-if="item.lastUsedIp">（{{ item.lastUsedIp }}）</template></span>
            <span v-else>尚未使用</span>
            <span v-if="item.revokedAt">吊销于 {{ formatTime(item.revokedAt) }}</span>
          </div>
        </div>
        <div class="key-actions">
          <a-button
            v-if="item.status === 'ACTIVE'"
            size="small"
            :disabled="!!revokingId"
            @click="openRenameModal(item)"
          >
            <EditOutlined />重命名
          </a-button>
          <a-button
            v-if="item.status !== 'REVOKED'"
            size="small"
            danger
            :loading="revokingId === item.openApiKeyId"
            :disabled="!!revokingId && revokingId !== item.openApiKeyId"
            @click="handleRevoke(item)"
          >
            <StopOutlined />吊销
          </a-button>
        </div>
      </article>
    </div>

    <div v-if="total > PAGE_SIZE" class="pagination-wrap">
      <a-pagination
        :current="page"
        :page-size="PAGE_SIZE"
        :total="total"
        :show-size-changer="false"
        @change="handlePageChange"
      />
    </div>

    <OpenApiKeyCreateModal
      v-model:open="createModalOpen"
      @created="fetchKeys(1)"
    />

    <OpenApiKeyRenameModal
      v-model:open="renameModalOpen"
      :target="renameTarget"
      @renamed="fetchKeys(page)"
    />
  </section>
</template>

<style lang="scss" scoped>
@use './user-center';

.panel-heading {
  align-items: center;
}

.heading-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}

.quota-text {
  font-size: $font-size-caption;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }
}

.key-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.key-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 18px 20px;
  border: 1px solid $color-border;
  border-radius: $radius-input;

  &.revoked {
    opacity: 0.72;
    background: $color-bg-secondary;
  }
}

.key-mark {
  width: 40px;
  height: 40px;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  display: grid;
  place-items: center;
  color: $color-primary;
  flex-shrink: 0;
  font-size: 18px;
}

.key-copy {
  flex: 1;
  min-width: 0;
}

.key-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;

  strong {
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  :deep(.ant-tag) {
    margin: 0;
  }
}

.key-mask {
  font-size: 13px;
  color: $color-text-primary;
  margin-bottom: 6px;
}

.key-permissions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}

.perm-tag {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
}

.legacy-hint,
.tenant-scope-text {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.key-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.7;
}

.key-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@container profile (max-width: 600px) {
  .panel-heading {
    flex-wrap: wrap;
  }

  .key-row {
    flex-wrap: wrap;
    padding: 16px;
    gap: 12px;
  }

  .key-actions {
    width: 100%;
    padding-left: 52px;
  }
}
</style>
