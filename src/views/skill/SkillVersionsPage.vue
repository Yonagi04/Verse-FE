<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  AppstoreOutlined,
  ExportOutlined,
  HistoryOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons-vue'
import type { SkillSource } from '@/types/skill'
import { useUserStore } from '@/stores/user'
import { getWorkspace, skillVersions, skillVersion } from '@/api/skillVersion'
import type { VersionPage, SkillVersion, SkillWorkspace } from '@/types/skillVersion'
import { apiErrorDetails } from '@/utils/apiError'
import SkillSourceSummary from './SkillSourceSummary.vue'
import SkillVersionFiles from './SkillVersionFiles.vue'

const route = useRoute(), user = useUserStore()
const skillId = computed(() => String(route.params.skillId))
const timeline = ref<VersionPage>(), selected = ref<SkillVersion>(), workspace = ref<SkillWorkspace>()
const page = ref(1), loading = ref(false), reading = ref(false), error = ref(''), detailError = ref('')
const tab = ref<'files' | 'information'>('files')
let controller = new AbortController(), detailController = new AbortController(), generation = 0, detailGeneration = 0

const date = (value?: string | null) => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—'
const name = computed(() => selected.value?.metadata?.name || workspace.value?.metadata?.name || workspace.value?.slug || 'Skill')

function sourceLabel(source: SkillSource | null) {
  if (!source) return '来源信息暂不可用'
  if (source.type === 'ZIP') return 'ZIP 上传'
  return ['GitHub', source.requestedRef, source.commitSha?.slice(0, 7)].filter(Boolean).join(' · ')
}

async function select(id: string) {
  detailController.abort(); detailController = new AbortController(); const turn = ++detailGeneration
  selected.value = undefined; detailError.value = ''; reading.value = true; tab.value = 'files'
  try {
    const value = await skillVersion(skillId.value, id, detailController.signal)
    if (turn === detailGeneration) selected.value = value
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (turn === detailGeneration && !parsed.cancelled) detailError.value = parsed.message
  } finally { if (turn === detailGeneration) reading.value = false }
}

async function load(reset = false) {
  if (reset) page.value = 1
  controller.abort(); detailController.abort(); controller = new AbortController(); const turn = ++generation; detailGeneration++
  loading.value = true; error.value = ''; selected.value = undefined; detailError.value = ''
  const head = reset ? undefined : timeline.value?.headSequence
  if (reset) { timeline.value = undefined; workspace.value = undefined }
  try {
    const [value, area] = await Promise.allSettled([
      skillVersions(skillId.value, page.value, head, controller.signal),
      getWorkspace(skillId.value, controller.signal),
    ])
    if (turn !== generation) return
    if (value.status === 'rejected') throw value.reason
    timeline.value = value.value
    if (area.status === 'fulfilled') workspace.value = area.value
    // 基础信息或固定来源缺失不能抹掉时间线；节点详情仍可独立查看。
    if (value.value.items[0]) void select(value.value.items[0].versionId)
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (turn === generation && !parsed.cancelled) error.value = parsed.message
  } finally { if (turn === generation) loading.value = false }
}

watch([() => route.params.skillId, () => user.token], () => load(true), { immediate: true })
onBeforeUnmount(() => { generation++; detailGeneration++; controller.abort(); detailController.abort() })
</script>

<template>
  <section class="skill-shell skill-shell--wide versions-page">
    <nav class="skill-breadcrumb" aria-label="面包屑">
      <router-link to="/skills">Skill 广场</router-link>
      <span>/</span>
      <router-link to="/skills/mine">我的发布</router-link>
      <span>/</span>
      <span class="crumb-current">版本管理</span>
    </nav>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><HistoryOutlined /></span>
        <div>
          <h1 class="skill-page-title">{{ name }}</h1>
          <p class="skill-page-desc">
            <code v-if="workspace?.slug" class="skill-mono">{{ workspace.slug }}</code>
            <span v-if="workspace?.slug"> · </span>版本历史与文件差异审查
          </p>
        </div>
      </div>
      <div class="skill-page-actions">
        <router-link :to="`/skills/${skillId}`" custom v-slot="{ href, navigate }">
          <a-button :href="href" @click="navigate">查看公开页 <ExportOutlined /></a-button>
        </router-link>
        <router-link v-if="workspace?.skillStatus === 'ACTIVE'" :to="`/skills/${skillId}/publish`" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布新版</a-button>
        </router-link>
      </div>
    </header>

    <a-alert
      v-if="workspace?.skillStatus === 'OWNER_UNPUBLISHED'"
      type="warning"
      show-icon
      message="此 Skill 已下架，历史可读，当前不能准备或发布新版。"
      class="page-alert"
    />
    <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert">
      <template #action><a-button size="small" @click="load(true)">重试</a-button></template>
    </a-alert>

    <section v-if="workspace" class="stats-grid" aria-label="版本状态总览">
      <div class="skill-surface stat-card">
        <span class="stat-label"><AppstoreOutlined /> 当前公开版本</span>
        <div class="stat-val-row">
          <strong class="skill-mono">{{ workspace.currentVersion || '—' }}</strong>
          <span v-if="workspace.skillStatus === 'ACTIVE'" class="skill-pill skill-pill--success">对外可见</span>
          <span v-else class="skill-pill">已下架</span>
        </div>
        <span class="stat-sub">正式发布于 {{ date(workspace.currentReleaseAt) }}</span>
      </div>
      <div class="skill-surface stat-card">
        <span class="stat-label"><HistoryOutlined /> 下一正式轮次</span>
        <div class="stat-val-row">
          <strong class="skill-mono">{{ workspace.nextReleaseVersion || '—' }}</strong>
          <span v-if="workspace.skillStatus === 'ACTIVE'" class="skill-pill skill-pill--primary">准备中</span>
        </div>
        <span class="stat-sub">正式版本号由平台按发布顺序生成</span>
      </div>
      <div class="skill-surface stat-card">
        <span class="stat-label"><LockOutlined /> 本轮最新私人草稿</span>
        <div class="stat-val-row">
          <strong class="skill-mono">{{ workspace.latestDraftVersion || '暂无' }}</strong>
          <span v-if="workspace.latestDraftVersion" class="skill-pill skill-pill--warning">仅自己可见</span>
        </div>
        <span class="stat-sub">{{ workspace.latestDraftVersion ? `保存于 ${date(workspace.latestDraftAt)}` : '发布草稿版后可先自检再转正' }}</span>
      </div>
    </section>

    <a-spin :spinning="loading">
      <div v-if="timeline" class="version-layout">
        <aside class="skill-surface timeline-card">
          <header class="timeline-heading">
            <div class="timeline-label">
              <h2>版本历史</h2>
              <span class="history-count">{{ timeline.total }}</span>
            </div>
            <a-button type="text" shape="circle" :loading="loading" aria-label="刷新版本列表" title="刷新版本列表" @click="load(true)">
              <ReloadOutlined />
            </a-button>
          </header>
          <ol class="timeline">
            <li v-for="node in timeline.items" :key="node.versionId" class="timeline-item">
              <button
                class="timeline-node"
                :class="{
                  selected: selected?.versionId === node.versionId,
                  'current-dot': node.currentRelease,
                  'draft-dot': !node.currentRelease && node.type === 'DRAFT',
                }"
                :aria-pressed="selected?.versionId === node.versionId"
                @click="select(node.versionId)"
              >
                <div class="node-title">
                  <strong class="skill-mono">{{ node.version }}</strong>
                  <span v-if="node.currentRelease" class="skill-pill skill-pill--success type-pill">当前公开</span>
                  <span v-else-if="node.type === 'DRAFT'" class="skill-pill skill-pill--warning type-pill">草稿</span>
                  <span v-else class="skill-pill type-pill">正式版</span>
                </div>
                <div class="node-meta">
                  <time :datetime="node.publishedAt">{{ date(node.publishedAt) }}</time>
                  <span>{{ sourceLabel(node.source) }}</span>
                </div>
                <p class="node-notes">{{ node.releaseNotes }}</p>
                <div v-if="node.baseVersionId" class="node-diff">
                  <span>相对 {{ node.baseVersion || '基准不可用' }}</span>
                  <span v-if="node.diffSummaryStatus === 'READY'" class="node-counts">
                    <span class="added">+{{ node.addedCount }}</span>
                    <span class="modified">~{{ node.modifiedCount }}</span>
                    <span class="deleted">−{{ node.deletedCount }}</span>
                  </span>
                  <span v-else>摘要不可用</span>
                </div>
                <p v-if="node.usedByVersion" class="used-by">已用于发布 {{ node.usedByVersion }}</p>
              </button>
            </li>
          </ol>
          <div v-if="timeline.total > timeline.size" class="timeline-footer">
            <a-pagination v-model:current="page" :total="timeline.total" :page-size="20" :show-size-changer="false" simple @change="load()" />
          </div>
        </aside>

        <article class="skill-surface version-detail">
          <a-spin :spinning="reading">
            <a-alert v-if="detailError" type="error" show-icon :message="detailError" class="detail-alert" />
            <template v-else-if="selected">
              <header class="detail-heading">
                <div class="detail-title">
                  <div class="version-identity">
                    <h2 class="skill-mono">{{ selected.version }}</h2>
                    <a-tag v-if="selected.currentRelease" color="green">当前公开</a-tag>
                    <a-tag v-else-if="selected.type === 'DRAFT'" color="gold">草稿 · 仅自己可见</a-tag>
                    <a-tag v-else>正式版</a-tag>
                  </div>
                  <div class="detail-actions">
                    <router-link v-if="selected.canPublish" :to="`/skills/${skillId}/publish?mode=LATEST_DRAFT`" custom v-slot="{ href, navigate }">
                      <a-button type="primary" :href="href" @click="navigate">以最新草稿发布正式版</a-button>
                    </router-link>
                  </div>
                </div>
                <p class="published-time">
                  <span>{{ date(selected.publishedAt) }}</span>
                  <span v-if="selected.sourceDraftVersion">· 发布自 {{ selected.sourceDraftVersion }}</span>
                  <span v-if="selected.usedByVersion">· 已用于发布 {{ selected.usedByVersion }}</span>
                  <span class="source-fact">{{ sourceLabel(selected.source) }}</span>
                </p>

                <div class="release-note">
                  <span class="note-label">更新说明</span>
                  <p>{{ selected.releaseNotes }}</p>
                </div>

                <a-alert
                  v-if="selected.type === 'DRAFT'"
                  type="info"
                  show-icon
                  :message="`仅自己可见的私人快照。当前对外公开页面与下载内容仍为 ${workspace?.currentVersion || '当前正式版'}。`"
                  class="draft-note"
                />

                <div v-if="selected.baseVersionId && selected.diffSummaryStatus === 'READY'" class="diff-counts">
                  <span>相对 <code>{{ selected.baseVersion || '基准信息不可用' }}</code></span>
                  <span class="added">+ {{ selected.addedCount }} 新增</span>
                  <span class="modified">~ {{ selected.modifiedCount }} 修改</span>
                  <span class="deleted">− {{ selected.deletedCount }} 删除</span>
                </div>
                <p v-else-if="selected.baseVersionId" class="published-time">历史比较摘要不可用</p>
              </header>

              <nav class="detail-tabs" aria-label="版本内容">
                <button type="button" :aria-pressed="tab === 'files'" @click="tab = 'files'">版本文件</button>
                <button type="button" :aria-pressed="tab === 'information'" @click="tab = 'information'">版本信息</button>
              </nav>

              <template v-if="tab === 'files'">
                <SkillVersionFiles
                  v-if="selected.filesAvailable"
                  :key="`${selected.versionId}:${user.token}`"
                  :skill-id="skillId"
                  :target="{ versionId: selected.versionId }"
                />
                <a-alert v-else type="warning" show-icon message="此节点文件当前不可访问，历史记录仍保留。" class="detail-alert" />
              </template>
              <section v-else class="version-information">
                <dl v-if="selected.metadata" class="information">
                  <div class="info-item"><dt>名称</dt><dd>{{ selected.metadata.name }}</dd></div>
                  <div class="info-item"><dt>分类 / 标签</dt><dd>{{ selected.metadata.categoryId }} · {{ selected.metadata.tags.join('、') || '无' }}</dd></div>
                  <div class="info-item span-2"><dt>简介</dt><dd>{{ selected.metadata.summary }}</dd></div>
                  <div class="info-item"><dt>原作者 / 许可</dt><dd>{{ selected.metadata.originalAuthor }} · {{ selected.metadata.license }}</dd></div>
                  <div class="info-item"><dt>来源链接</dt><dd>{{ selected.metadata.sourceUrl || '未提供' }}</dd></div>
                  <div class="info-item"><dt>兼容环境</dt><dd>{{ selected.metadata.compatibility }}</dd></div>
                  <div class="info-item"><dt>依赖与费用声明</dt><dd>{{ selected.metadata.dependencies }}</dd></div>
                </dl>
                <SkillSourceSummary v-if="selected.source" :source="selected.source" />
              </section>
            </template>
            <a-empty v-else-if="!reading" description="选择一个版本查看详情" class="empty" />
          </a-spin>
        </article>
      </div>
      <div v-else-if="!loading && !error" class="skill-surface empty-card">
        <a-empty description="暂无版本记录" />
      </div>
    </a-spin>
  </section>
</template>

<style scoped lang="scss">
@use 'views/skill/skill-hub';

.page-alert {
  margin-bottom: 16px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.stat-card {
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

.stat-val-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;

  strong {
    font-size: 19px;
    font-weight: 650;
    color: $color-text-primary;
  }
}

.stat-sub {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-variant-numeric: tabular-nums;
}

.version-layout {
  display: grid;
  grid-template-columns: 288px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.timeline-card {
  position: sticky;
  top: 20px;
  overflow: hidden;
}

.timeline-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid $color-border;
}

.timeline-label {
  display: flex;
  align-items: center;
  gap: 8px;

  h2 {
    margin: 0;
    color: $color-text-primary;
    font-size: $font-size-body;
    font-weight: 650;
  }
}

.history-count {
  min-width: 22px;
  padding: 0 6px;
  border: 1px solid $color-border;
  border-radius: 5px;
  color: $color-text-secondary;
  background: $color-bg-secondary;
  font-size: $font-size-caption;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.timeline {
  list-style: none;
  padding: 10px 8px;
  margin: 0;
  max-height: calc(100vh - 280px);
  overflow-y: auto;
}

.timeline-item {
  position: relative;

  &:not(:last-child)::after {
    content: '';
    position: absolute;
    left: 17px;
    top: 26px;
    bottom: -8px;
    width: 1px;
    background: $color-border;
  }

  & + & {
    margin-top: 4px;
  }
}

.timeline-node {
  position: relative;
  display: block;
  width: 100%;
  padding: 11px 11px 11px 32px;
  border: 1px solid transparent;
  border-radius: $radius-input;
  background: transparent;
  color: $color-text-primary;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s, border-color 0.14s;

  &::before {
    content: '';
    position: absolute;
    left: 13px;
    top: 16px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: $color-bg;
    border: 2px solid $color-border-input;
    z-index: 1;
  }

  &.current-dot::before {
    border-color: $color-success;
    background: var(--verse-success-bg);
  }

  &.draft-dot::before {
    border-color: $color-warning;
    background: var(--verse-warning-bg);
  }

  &:hover {
    background: $color-bg-hover;
  }

  &.selected {
    background: $color-primary-bg;
    border-color: theme-alpha('link', 0.28);

    &::before {
      border-color: $color-primary;
      background: $color-primary;
      box-shadow: 0 0 0 3px theme-alpha('link', 0.14);
    }
  }

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: -2px;
  }
}

.node-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 4px;

  strong {
    font-size: 13.5px;
    font-weight: 650;
    overflow-wrap: anywhere;
  }
}

.type-pill {
  height: 20px;
  font-size: 11px;
}

.node-meta {
  display: grid;
  gap: 2px;
  color: $color-text-tertiary;
  font-size: 11.5px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.node-notes {
  margin: 7px 0;
  color: $color-text-secondary;
  font-size: $font-size-caption;
  line-height: 1.55;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.node-diff {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 8px;
  color: $color-text-tertiary;
  font-size: 11.5px;
}

.node-counts {
  display: flex;
  gap: 6px;
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.used-by {
  margin: 6px 0 0;
  color: $color-text-tertiary;
  font-size: 11.5px;
}

.added { color: $color-success; }
.modified { color: $color-primary; }
.deleted { color: $color-danger; }

.timeline-footer {
  display: flex;
  justify-content: center;
  padding: 12px;
  border-top: 1px solid $color-border;
}

.version-detail {
  overflow: hidden;
}

.detail-alert {
  margin: 20px;
}

.detail-heading {
  padding: 20px 24px 18px;
}

.detail-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.version-identity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: $font-size-h2;
    font-weight: 650;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }

  .ant-tag {
    margin: 0;
  }
}

.detail-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.published-time {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 8px 0 0;
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  overflow-wrap: anywhere;
}

.source-fact {
  border-left: 1px solid $color-border;
  padding-left: 10px;
}

.release-note {
  margin: 14px 0 12px;
  padding: 12px 14px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;

  .note-label {
    display: block;
    margin-bottom: 4px;
    color: $color-text-tertiary;
    font-size: 11.5px;
  }

  p {
    margin: 0;
    color: $color-text-primary;
    font-size: 13.5px;
    line-height: 1.65;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
}

.draft-note {
  margin-bottom: 12px;
}

.diff-counts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: $font-size-caption;
  font-weight: 550;

  > span:first-child {
    color: $color-text-tertiary;
    font-weight: 400;
  }
}

.detail-tabs {
  display: flex;
  gap: 24px;
  padding: 0 24px;
  border-top: 1px solid $color-border;
  background: $color-bg;

  button {
    padding: 12px 2px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: $color-text-secondary;
    font-size: $font-size-body;
    font-weight: 500;
    cursor: pointer;

    &:hover {
      color: $color-text-primary;
    }

    &[aria-pressed='true'] {
      color: $color-primary;
      border-bottom-color: $color-primary;
      font-weight: 600;
    }

    &:focus-visible {
      outline: 2px solid $color-focus;
      outline-offset: -2px;
    }
  }
}

.version-information {
  padding: 22px 24px;
  border-top: 1px solid $color-border;
}

.information {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 24px;
  margin: 0;

  .span-2 {
    grid-column: 1 / -1;
  }

  dt {
    color: $color-text-tertiary;
    font-size: $font-size-caption;
    margin-bottom: 3px;
  }

  dd {
    margin: 0;
    font-size: 13.5px;
    color: $color-text-primary;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.6;
  }
}

.empty,
.empty-card {
  padding: 64px 20px;
}

@media (max-width: 1100px) {
  .version-layout {
    grid-template-columns: 248px minmax(0, 1fr);
    gap: 16px;
  }
}

@media (max-width: 900px) {
  .stats-grid,
  .version-layout {
    grid-template-columns: 1fr;
  }

  .timeline-card {
    position: static;
  }

  .timeline {
    display: flex;
    gap: 8px;
    max-height: 230px;
  }

  .timeline-item {
    flex: 0 0 236px;

    &::after {
      display: none;
    }

    & + & {
      margin-top: 0;
    }
  }

  .timeline-node {
    height: 100%;
  }
}

@media (max-width: 600px) {
  .detail-heading,
  .version-information {
    padding: 16px;
  }

  .detail-tabs {
    padding: 0 16px;
  }

  .information {
    grid-template-columns: 1fr;
  }
}
</style>
