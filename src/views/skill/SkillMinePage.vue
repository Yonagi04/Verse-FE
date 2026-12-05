<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import {
  AppstoreOutlined,
  BookOutlined,
  EditOutlined,
  ExportOutlined,
  HistoryOutlined,
  PlusOutlined,
  StarOutlined,
} from '@ant-design/icons-vue'
import { mySkills, unpublishSkill } from '@/api/skill'
import type { SkillMine, SkillPage } from '@/types/skill'
import { apiErrorDetails } from '@/utils/apiError'
import { skillStatusLabel } from '@/utils/skill'

const result = ref<SkillPage<SkillMine>>()
const page = ref(1)
const loading = ref(false)
const error = ref('')
const selected = ref<SkillMine>()
const reason = ref('')
const submitting = ref(false)
const modalError = ref('')

let request: AbortController | undefined
let generation = 0
let commandKey = ''
const mutation = new AbortController()

async function load() {
  request?.abort(); request = new AbortController()
  const turn = ++generation
  loading.value = true; error.value = ''
  try {
    const value = await mySkills(page.value, request.signal)
    if (turn === generation) result.value = value
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (turn === generation && !parsed.cancelled) error.value = parsed.message
  } finally { if (turn === generation) loading.value = false }
}

function confirmUnpublish(row: SkillMine) {
  selected.value = row; reason.value = ''; modalError.value = ''; commandKey = crypto.randomUUID()
}

async function unpublish() {
  if (!selected.value || submitting.value || !reason.value.trim()) return
  submitting.value = true; modalError.value = ''
  try {
    await unpublishSkill(selected.value.skillId, selected.value.revision, reason.value, commandKey, mutation.signal)
    selected.value = undefined
    await load()
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (!parsed.cancelled) modalError.value = parsed.message
  } finally { submitting.value = false }
}

function statusPillClass(status: string) {
  if (status === 'ACTIVE') return 'skill-pill--success'
  if (status === 'DRAFT') return 'skill-pill--warning'
  return ''
}

function statusDotClass(status: string) {
  if (status === 'ACTIVE') return 'skill-status-dot--success'
  if (status === 'DRAFT') return 'skill-status-dot--warning'
  return ''
}

void load()
onBeforeUnmount(() => { generation++; request?.abort(); mutation.abort() })
</script>

<template>
  <section class="skill-shell mine-page">
    <div class="skill-module-bar">
      <nav class="module-nav" aria-label="SkillHub">
        <router-link to="/skills"><AppstoreOutlined /> Skill 广场</router-link>
        <router-link to="/skills/favorites"><StarOutlined /> 我的收藏</router-link>
        <router-link to="/skills/mine" aria-current="page"><BookOutlined /> 我的发布</router-link>
      </nav>
      <div class="skill-module-actions">
        <router-link to="/skills/publish" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布 Skill</a-button>
        </router-link>
      </div>
    </div>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><BookOutlined /></span>
        <div>
          <h1 class="skill-page-title">我的发布</h1>
          <p class="skill-page-desc">集中管理个人草稿、已发布 Skill 及版本迭代，与当前租户无关。</p>
        </div>
      </div>
    </header>

    <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert">
      <template #action><a-button size="small" @click="load">重试</a-button></template>
    </a-alert>

    <a-spin :spinning="loading">
      <div v-if="!error && result?.items.length" class="skill-surface publications">
        <article v-for="row in result.items" :key="row.skillId" class="pub-row">
          <div class="row-info">
            <div class="row-title-line">
              <h2>{{ row.name }}</h2>
              <span class="skill-pill" :class="statusPillClass(row.status)">
                <span class="skill-status-dot" :class="statusDotClass(row.status)" />
                {{ skillStatusLabel(row.status) }}
              </span>
              <span v-if="row.version" class="skill-pill skill-pill--mono">{{ row.version }}</span>
              <span v-if="row.status !== 'DRAFT' && row.latestDraftVersion" class="skill-pill skill-pill--warning skill-pill--mono">
                私人草稿 {{ row.latestDraftVersion }}
              </span>
            </div>

            <div class="row-meta">
              <code class="row-slug">{{ row.slug }}</code>
              <template v-if="row.status === 'DRAFT'">
                <span class="meta-item">草稿状态：{{ skillStatusLabel(row.draftStatus) }}<template v-if="row.jobStatus"> · {{ skillStatusLabel(row.jobStatus) }}</template></span>
              </template>
              <template v-else>
                <span class="meta-item">正式发布 {{ row.latestReleaseAt ? new Date(row.latestReleaseAt).toLocaleString('zh-CN', { hour12: false }) : '—' }}</span>
                <span v-if="row.latestDraftVersion" class="meta-item">草稿保存 {{ row.latestDraftAt ? new Date(row.latestDraftAt).toLocaleString('zh-CN', { hour12: false }) : '—' }}</span>
              </template>
            </div>
          </div>

          <div class="row-actions">
            <router-link v-if="row.status !== 'DRAFT'" :to="`/skills/${row.skillId}/versions`" custom v-slot="{ href, navigate }">
              <a-button size="small" :href="href" @click="navigate"><HistoryOutlined /> 版本管理</a-button>
            </router-link>
            <router-link v-if="row.status === 'ACTIVE'" :to="`/skills/${row.skillId}/publish`" custom v-slot="{ href, navigate }">
              <a-button type="primary" size="small" :href="href" @click="navigate"><PlusOutlined /> 发布新版</a-button>
            </router-link>
            <router-link v-if="row.status !== 'DRAFT'" :to="`/skills/${row.skillId}`" custom v-slot="{ href, navigate }">
              <a-button type="text" size="small" :href="href" @click="navigate">公开页 <ExportOutlined /></a-button>
            </router-link>
            <router-link
              v-if="row.draftId && row.status === 'DRAFT' && !['CANCELLED', 'EXPIRED'].includes(row.draftStatus)"
              :to="`/skills/publish/${row.draftId}`"
              custom
              v-slot="{ href, navigate }"
            >
              <a-button type="primary" size="small" :href="href" @click="navigate"><EditOutlined /> 继续编辑</a-button>
            </router-link>
            <a-button v-if="row.status === 'ACTIVE'" danger size="small" @click="confirmUnpublish(row)">下架</a-button>
          </div>
        </article>
      </div>
      <div v-else-if="!loading && !error" class="skill-surface empty-card">
        <a-empty description="还没有发布内容，创建第一个 Skill 吧">
          <router-link to="/skills/publish" custom v-slot="{ href, navigate }">
            <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布 Skill</a-button>
          </router-link>
        </a-empty>
      </div>
      <div v-else class="empty-space" />
    </a-spin>

    <div v-if="!error && result?.total" class="pagination-wrap">
      <a-pagination
        v-model:current="page"
        :total="result.total"
        :page-size="12"
        :show-size-changer="false"
        @change="load"
      />
    </div>

    <a-modal
      :open="!!selected"
      title="下架 Skill"
      :confirm-loading="submitting"
      :ok-button-props="{ danger: true, disabled: !reason.trim() }"
      :cancel-button-props="{ disabled: submitting }"
      :closable="!submitting"
      :mask-closable="!submitting"
      ok-text="确认下架"
      @ok="unpublish"
      @cancel="selected = undefined"
    >
      <a-alert
        type="warning"
        show-icon
        :message="`「${selected?.name}」将停止下载`"
        description="已有包和发布记录保留，本版暂不支持恢复上架。"
        class="modal-warning"
      />
      <a-textarea
        v-model:value="reason"
        :maxlength="300"
        :rows="4"
        show-count
        placeholder="请填写下架原因"
        :disabled="submitting"
        class="reason-input"
      />
      <a-alert v-if="modalError" type="error" :message="modalError" show-icon class="modal-error" />
    </a-modal>
  </section>
</template>

<style lang="scss" scoped>
@use 'views/skill/skill-hub';

.page-alert {
  margin-bottom: 16px;
}

.publications {
  overflow: hidden;
  margin-bottom: 20px;
}

.pub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 18px 22px;
  border-bottom: 1px solid $color-border;
  transition: background 0.14s;

  &:last-child {
    border-bottom: 0;
  }

  &:hover {
    background: $color-bg-secondary;
  }
}

.row-info {
  min-width: 0;
  flex: 1;
}

.row-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  h2 {
    margin: 0;
    font-size: 15.5px;
    font-weight: 600;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }
}

.row-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 6px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.row-slug {
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  color: $color-text-tertiary;
  overflow-wrap: anywhere;
}

.meta-item {
  font-variant-numeric: tabular-nums;
}

.row-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.empty-card {
  padding: 56px 20px;
}

.empty-space {
  min-height: 230px;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
}

.modal-warning {
  margin-bottom: 14px;
}

.modal-error {
  margin-top: 14px;
}

.reason-input :deep(textarea.ant-input),
:deep(textarea.ant-input) {
  resize: none;
  overflow-y: auto;
  height: 104px;
}

@media (max-width: 760px) {
  .pub-row {
    flex-direction: column;
    align-items: flex-start;
    padding: 16px;
    gap: 14px;
  }

  .row-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .pagination-wrap {
    justify-content: center;
  }
}
</style>
