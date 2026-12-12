<script setup lang="ts">
import { ref } from 'vue'
import { getAuditDetail } from '@/api/audit'
import { formatLatency } from '@/utils/workbench'
import type { LlmAuditDetailRespDTO, LlmAuditInfo } from '@/types/audit'

const props = defineProps<{
  tenantId: string
  logs: LlmAuditInfo[]
  loading?: boolean
}>()

const drawerOpen = ref(false)
const detailLoading = ref(false)
const selectedLog = ref<LlmAuditInfo | null>(null)
const detail = ref<LlmAuditDetailRespDTO | null>(null)

const columns = [
  { title: '时间', dataIndex: 'createTime', key: 'createTime', width: 150 },
  { title: '模型', dataIndex: 'model', key: 'model', ellipsis: true },
  { title: 'Tokens (入/出)', key: 'tokens', width: 130 },
  { title: '耗时', key: 'latency', width: 84 },
  { title: '状态', key: 'status', width: 88 },
]

async function openDetail(record: LlmAuditInfo) {
  selectedLog.value = record
  detail.value = null
  drawerOpen.value = true
  detailLoading.value = true
  try {
    detail.value = await getAuditDetail(props.tenantId, record.id)
  } catch {
    // 保留概略信息，不打断抽屉展示
  } finally {
    detailLoading.value = false
  }
}
</script>

<template>
  <a-card class="wb-card" :loading="loading">
    <template #title>
      <span class="card-title-text">最近调用记录</span>
    </template>
    <template #extra>
      <router-link to="/logs" class="inline-link">查看全部日志 →</router-link>
    </template>

    <a-empty v-if="!loading && !logs.length" description="暂无最近调用记录" />
    <a-table
      v-else
      :columns="columns"
      :data-source="logs"
      row-key="id"
      size="small"
      :pagination="false"
      :scroll="{ x: 520 }"
      :custom-row="(record: LlmAuditInfo) => ({ onClick: () => openDetail(record), class: 'clickable-row' })"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'createTime'">
          <span class="mono-text">{{ record.createTime }}</span>
        </template>
        <template v-else-if="column.key === 'model'">
          <span class="model-name">{{ record.model }}</span>
        </template>
        <template v-else-if="column.key === 'tokens'">
          <span class="mono-text">{{ record.promptTokens }} / {{ record.completionTokens }}</span>
        </template>
        <template v-else-if="column.key === 'latency'">
          <span class="mono-text">{{ formatLatency(record.latencyMs) }}</span>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag v-if="record.status === 'SUCCESS'" color="green">成功</a-tag>
          <a-tag v-else color="red">失败</a-tag>
        </template>
      </template>
    </a-table>

    <a-drawer v-model:open="drawerOpen" title="调用详情摘要" :width="480" placement="right">
      <a-spin :spinning="detailLoading">
        <template v-if="selectedLog">
          <a-descriptions :column="2" size="small" bordered>
            <a-descriptions-item label="模型" :span="2">{{ selectedLog.model }}</a-descriptions-item>
            <a-descriptions-item label="状态">
              <a-tag v-if="selectedLog.status === 'SUCCESS'" color="green">成功</a-tag>
              <a-tag v-else color="red">失败</a-tag>
            </a-descriptions-item>
            <a-descriptions-item label="耗时">{{ formatLatency(selectedLog.latencyMs) }}</a-descriptions-item>
            <a-descriptions-item v-if="selectedLog.status !== 'SUCCESS' && selectedLog.errorCode" label="错误码" :span="2">
              <span class="mono-text">{{ selectedLog.errorCode }}</span>
            </a-descriptions-item>
            <a-descriptions-item label="输入 / 输出">
              {{ selectedLog.promptTokens }} / {{ selectedLog.completionTokens }}
            </a-descriptions-item>
            <a-descriptions-item label="总 Token">{{ selectedLog.totalTokens }}</a-descriptions-item>
            <a-descriptions-item label="时间" :span="2">{{ selectedLog.createTime }}</a-descriptions-item>
          </a-descriptions>

          <div class="detail-block">
            <div class="detail-label">输入内容（Prompt）</div>
            <pre class="detail-pre">{{ detail?.prompt || selectedLog.promptPreview || '无输入摘要' }}</pre>
          </div>
          <div class="detail-block">
            <div class="detail-label">输出内容（Response）</div>
            <pre class="detail-pre">{{ detail?.response || selectedLog.responsePreview || '无输出摘要' }}</pre>
          </div>

          <router-link to="/logs" custom v-slot="{ href, navigate }">
            <a-button block :href="href" @click="navigate">前往调用日志查看完整记录</a-button>
          </router-link>
        </template>
      </a-spin>
    </a-drawer>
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

.inline-link {
  font-size: $font-size-caption;
  color: $color-primary;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.mono-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: $font-size-caption;
}

.model-name {
  font-weight: 500;
  color: $color-text-primary;
}

:deep(.clickable-row) {
  cursor: pointer;
}

.detail-block {
  margin-top: 16px;
}

.detail-label {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  margin-bottom: 6px;
}

.detail-pre {
  margin: 0 0 16px;
  padding: 12px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  color: $color-text-primary;
  font-size: 12px;
  line-height: 1.55;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
