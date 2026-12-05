<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  ArrowLeftOutlined,
  BookOutlined,
  CodeOutlined,
  CopyOutlined,
  DownloadOutlined,
  FolderOutlined,
  HistoryOutlined,
  MessageOutlined,
  PlusOutlined,
  SafetyOutlined,
} from '@ant-design/icons-vue'
import { skillDetail, skillDownload, skillOptions, readSkillArchive } from '@/api/skill'
import type { SkillDetail, SkillOptions } from '@/types/skill'
import { apiErrorDetails } from '@/utils/apiError'
import { safeSkillDownloadPath, skillBytes } from '@/utils/skill'
import SkillMarkdown from './SkillMarkdown.vue'
import SkillCommentSection from './SkillCommentSection.vue'
import SkillSourceSummary from './SkillSourceSummary.vue'
import SkillFileBrowser from './SkillFileBrowser.vue'
import { getToken } from '@/utils/auth'
import { handleExpiredSession } from '@/api/request'
import { useUserStore } from '@/stores/user'
import { useSkillFavoriteStore } from '@/stores/skillFavorite'
import { skillReleaseDate, skillReturnPath } from '@/utils/skillFavorite'
import SkillFavoriteButton from './favorites/SkillFavoriteButton.vue'

const route = useRoute()
const user = useUserStore()
const favorites = useSkillFavoriteStore()
const returnTo = computed(() => skillReturnPath(route.query?.returnTo))
const detail = ref<SkillDetail>()
const options = ref<SkillOptions>()
const loading = ref(false)
const downloading = ref(false)
const error = ref('')
const downloadError = ref('')
const activeTab = ref<'introduction' | 'files' | 'comments'>('introduction')
const visitedFiles = ref(false)
const visitedComments = ref(false)
const tabs = [
  { key: 'introduction', label: '介绍' },
  { key: 'files', label: '文件' },
  { key: 'comments', label: '评论' },
] as const

function changeTab(tab: typeof activeTab.value) {
  activeTab.value = tab
  if (tab === 'files') visitedFiles.value = true
  if (tab === 'comments') visitedComments.value = true
}

function moveTab(event: KeyboardEvent, index: number) {
  let next: number
  if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
  else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = tabs.length - 1
  else return
  event.preventDefault()
  changeTab(tabs[next]!.key)
  const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  buttons?.[next]?.focus()
}

let controller: AbortController | undefined
let sequence = 0
const available = computed(() => detail.value?.availability === 'AVAILABLE')

async function load() {
  controller?.abort(); controller = new AbortController()
  const turn = ++sequence
  const token = getToken()
  void favorites.loadStatuses([String(route.params.skillId)])
  loading.value = true; error.value = ''; detail.value = undefined; downloadError.value = ''; downloading.value = false
  activeTab.value = 'introduction'; visitedFiles.value = false; visitedComments.value = false
  try {
    const [value, vocabulary] = await Promise.all([
      skillDetail(String(route.params.skillId), controller.signal),
      skillOptions(controller.signal),
    ])
    if (turn === sequence && token === getToken()) { detail.value = value; options.value = vocabulary }
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (turn === sequence && !parsed.cancelled) error.value = parsed.message
  } finally { if (turn === sequence) loading.value = false }
}

async function download() {
  const skill = detail.value?.skill
  if (!skill || downloading.value) return
  const turn = sequence
  const sessionToken = getToken()
  if (!sessionToken) { handleExpiredSession(sessionToken); return }
  const signal = controller?.signal
  const current = () => turn === sequence && sessionToken === getToken() && !signal?.aborted
  downloading.value = true; downloadError.value = ''
  try {
    const grant = await skillDownload(skill.skillId, skill.versionId, signal)
    if (!current()) return
    if (!safeSkillDownloadPath(grant.downloadUrl)) throw new Error('下载地址不合法')
    const blob = await readSkillArchive(grant.downloadUrl, options.value!.maxArchiveBytes, signal, sessionToken)
    if (!current()) return
    const bytes = await blob.arrayBuffer()
    if (!current()) return
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const sha256 = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('')
    if (sha256 !== grant.sha256) throw new Error('下载包摘要不匹配，请重试')
    if (!current()) return
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl; link.referrerPolicy = 'no-referrer'; link.download = `${skill.slug}-${skill.version}.zip`
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  } catch (failure) {
    const parsed = apiErrorDetails(failure)
    if (turn === sequence && !parsed.cancelled) downloadError.value = parsed.message
  } finally { if (turn === sequence) downloading.value = false }
}

async function copyDigest(value: string) {
  try {
    await navigator.clipboard?.writeText(value)
    message.success('已复制 SHA-256 校验值')
  } catch {
    message.warning('复制失败，请手动选中复制')
  }
}

watch([() => route.params.skillId, () => user.token, () => favorites.revision], load, { immediate: true })
onBeforeUnmount(() => { sequence++; controller?.abort() })
</script>

<template>
  <section class="skill-shell detail-page">
    <nav class="skill-breadcrumb" aria-label="面包屑">
      <router-link :to="returnTo" class="back">
        <ArrowLeftOutlined />
        {{ returnTo.startsWith('/skills/favorites') ? '返回我的收藏' : '返回 Skill 广场' }}
      </router-link>
      <template v-if="detail && available">
        <span>/</span>
        <span class="crumb-current">{{ detail.skill.name }}</span>
      </template>
    </nav>

    <a-alert v-if="error" show-icon type="error" :message="error" class="page-alert">
      <template #action><a-button size="small" @click="load">重试</a-button></template>
    </a-alert>

    <a-spin :spinning="loading">
      <div v-if="detail" class="detail-layout">
        <div class="detail-main-col">
          <template v-if="!available">
            <div class="skill-surface unavailable-card">
              <a-alert type="warning" show-icon message="此 Skill 当前不可用" description="内容已下架或暂停分发，正文与下载暂不可用。" />
            </div>
          </template>
          <template v-else>
            <header class="skill-surface hero-card">
              <div class="hero-top">
                <div class="hero-identity">
                  <span class="skill-page-icon hero-icon"><CodeOutlined /></span>
                  <div class="hero-title-wrap">
                    <div class="detail-title-row">
                      <h1>{{ detail.skill.name }}</h1>
                      <span class="skill-pill skill-pill--primary skill-pill--mono">{{ detail.skill.version }}</span>
                      <a-tag class="category-tag">{{ options?.categories.find(item => item.id === detail?.skill.categoryId)?.name || detail.skill.categoryId }}</a-tag>
                    </div>
                    <div class="hero-meta-strip">
                      <code class="skill-mono">{{ detail.skill.slug }}</code>
                      <span class="sep">·</span>
                      <span>
                        作者
                        <router-link :to="{ path: '/skills', query: { publisherId: detail.skill.publisher.publisherId } }">
                          {{ detail.skill.publisher.publicName }}
                        </router-link>
                      </span>
                      <template v-if="detail.skill.publishedAt">
                        <span class="sep">·</span>
                        <span>更新于 {{ skillReleaseDate(detail.skill.publishedAt) }}</span>
                      </template>
                    </div>
                  </div>
                </div>
                <div v-if="detail.canManage" class="owner-actions">
                  <router-link :to="`/skills/${detail.skill.skillId}/versions`" custom v-slot="{ href, navigate }">
                    <a-button :href="href" @click="navigate"><HistoryOutlined /> 版本管理</a-button>
                  </router-link>
                  <router-link :to="`/skills/${detail.skill.skillId}/publish`" custom v-slot="{ href, navigate }">
                    <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布新版</a-button>
                  </router-link>
                </div>
              </div>
              <p class="summary">{{ detail.skill.summary }}</p>
              <div v-if="detail.skill.tags.length" class="tags">
                <a-tag v-for="tag in detail.skill.tags" :key="tag">{{ options?.tags.find(item => item.id === tag)?.name || tag }}</a-tag>
              </div>
            </header>

            <section class="skill-surface detail-body" aria-label="Skill 正文">
              <div class="detail-tabs" role="tablist" aria-label="详情内容">
                <button
                  v-for="(tab, index) in tabs"
                  :id="'skill-tab-' + tab.key"
                  :key="tab.key"
                  type="button"
                  role="tab"
                  :aria-selected="activeTab === tab.key"
                  :aria-controls="'skill-panel-' + tab.key"
                  :tabindex="activeTab === tab.key ? 0 : -1"
                  @click="changeTab(tab.key)"
                  @keydown="moveTab($event, index)"
                >
                  <BookOutlined v-if="tab.key === 'introduction'" />
                  <FolderOutlined v-else-if="tab.key === 'files'" />
                  <MessageOutlined v-else />
                  {{ tab.label }}
                </button>
              </div>

              <div v-show="activeTab === 'introduction'" id="skill-panel-introduction" role="tabpanel" aria-labelledby="skill-tab-introduction" class="tab-panel">
                <div class="reading-note">
                  <SafetyOutlined />
                  <span><strong>SKILL.md</strong> · 包内文档仅供阅读，图片和链接不会自动加载。使用前请检查包内脚本和依赖。</span>
                </div>
                <SkillMarkdown :text="detail.skillMarkdown || ''" />
              </div>

              <div v-show="activeTab === 'files'" id="skill-panel-files" role="tabpanel" aria-labelledby="skill-tab-files" class="tab-panel tab-panel--flush">
                <SkillFileBrowser
                  v-if="visitedFiles"
                  :key="detail.skill.skillId + ':' + detail.skill.versionId + ':' + user.token"
                  :skill-id="detail.skill.skillId"
                  :version-id="detail.skill.versionId"
                />
              </div>

              <div v-show="activeTab === 'comments'" id="skill-panel-comments" role="tabpanel" aria-labelledby="skill-tab-comments" class="tab-panel">
                <SkillCommentSection
                  v-if="visitedComments"
                  :key="detail.skill.skillId + ':' + user.token"
                  :skill-id="detail.skill.skillId"
                />
              </div>
            </section>
          </template>
        </div>

        <aside class="detail-sidebar">
          <div v-if="available" class="skill-surface rail-card download-panel">
            <div class="rail-heading">
              <span class="label">获取此 Skill</span>
              <span class="skill-pill skill-pill--success"><span class="skill-status-dot skill-status-dot--success" /> 可下载</span>
            </div>
            <div class="version-metric">
              <strong class="skill-mono">{{ detail.skill.version }}</strong>
              <span class="archive-size">{{ skillBytes(detail.archiveBytes) }} · ZIP</span>
            </div>
            <div class="download-actions">
              <a-button block type="primary" size="large" :loading="downloading" :disabled="!available || !options" @click="download">
                <DownloadOutlined /> 下载 Skill
              </a-button>
              <SkillFavoriteButton :skill-id="detail.skill.skillId" :name="detail.skill.name" />
            </div>
            <a-alert v-if="downloadError" type="error" :message="downloadError" show-icon class="rail-alert" />
            <small class="download-note">下载前会重新检查版本可用性，并在浏览器端核对 SHA-256 摘要。</small>
          </div>
          <div v-else class="skill-surface rail-card">
            <div class="rail-heading"><span class="label">收藏整理</span></div>
            <SkillFavoriteButton :skill-id="String(route.params.skillId)" :available="false" />
          </div>

          <a-alert v-if="favorites.readError" type="error" :message="favorites.readError">
            <template #action><a-button size="small" @click="favorites.loadStatuses([String(route.params.skillId)])">重试</a-button></template>
          </a-alert>

          <section v-if="available && detail.source" class="skill-surface rail-card source-panel">
            <div class="rail-heading"><h3>Skill 来源</h3></div>
            <SkillSourceSummary :source="detail.source" />
          </section>

          <div v-if="available" class="skill-surface rail-card declarations">
            <div class="rail-heading"><h3>作者声明与完整性</h3></div>
            <dl>
              <dt>许可证</dt><dd><a-tag>{{ detail.license || '未声明' }}</a-tag></dd>
              <dt>兼容环境</dt><dd>{{ detail.compatibility || '无' }}</dd>
              <dt>依赖</dt><dd>{{ detail.dependencies || '无' }}</dd>
              <template v-if="detail.originalAuthor"><dt>原作者</dt><dd>{{ detail.originalAuthor }}</dd></template>
              <template v-if="detail.sourceUrl"><dt>来源</dt><dd class="skill-mono url-value">{{ detail.sourceUrl }}</dd></template>
            </dl>
            <div v-if="detail.sha256" class="hash-section">
              <div class="hash-head">
                <h3>SHA-256</h3>
                <a-button type="link" size="small" class="copy-btn" @click="copyDigest(detail.sha256)">
                  <CopyOutlined /> 复制
                </a-button>
              </div>
              <code class="hash-code">{{ detail.sha256 }}</code>
            </div>
          </div>
        </aside>
      </div>
      <div v-else class="loading-space" />
    </a-spin>
  </section>
</template>

<style lang="scss" scoped>
@use 'views/skill/skill-hub';

.page-alert {
  margin-bottom: 16px;
}

.detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.detail-main-col {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.unavailable-card {
  padding: 24px;
}

.hero-card {
  padding: 22px 24px;
}

.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
}

.hero-identity {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex: 1;
}

.hero-icon {
  width: 46px;
  height: 46px;
  font-size: 22px;
}

.hero-title-wrap {
  min-width: 0;
  flex: 1;
}

.detail-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  h1 {
    margin: 0;
    font-size: 22px;
    font-weight: 650;
    line-height: 1.3;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }

  .category-tag {
    margin-inline-end: 0;
  }
}

.hero-meta-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  margin-top: 6px;
  font-size: $font-size-caption;
  color: $color-text-secondary;

  code {
    color: $color-text-tertiary;
  }

  .sep {
    color: $color-border-input;
  }
}

.owner-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.summary {
  margin: 14px 0 0;
  font-size: $font-size-body;
  line-height: 1.7;
  color: $color-text-secondary;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;

  :deep(.ant-tag) {
    margin-inline-end: 0;
  }
}

.detail-body {
  overflow: hidden;

  :deep(.skill-comments) {
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
}

.detail-tabs {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 0 24px;
  border-bottom: 1px solid $color-border;
  background: $color-bg;

  button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 13px 2px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: $color-text-secondary;
    font-size: $font-size-body;
    font-weight: 500;
    cursor: pointer;
    transition: color 0.14s, border-color 0.14s;

    &:hover {
      color: $color-text-primary;
    }

    &[aria-selected='true'] {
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

.tab-panel {
  padding: 22px 24px;
}

.tab-panel--flush {
  padding: 0;
}

.reading-note {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 18px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: $font-size-caption;
  line-height: 1.55;

  > .anticon {
    color: $color-primary;
    flex: none;
  }
}

.detail-sidebar {
  display: grid;
  gap: 14px;
  align-content: start;
  position: sticky;
  top: 20px;
}

.rail-card {
  padding: 18px;
}

.rail-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;

  .label,
  h3 {
    margin: 0;
    font-size: $font-size-caption;
    font-weight: 650;
    letter-spacing: 0.03em;
    color: $color-text-tertiary;
  }
}

.version-metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;

  strong {
    font-size: 22px;
    font-weight: 650;
    color: $color-text-primary;
  }
}

.archive-size {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-variant-numeric: tabular-nums;
}

.download-actions {
  display: grid;
  gap: 8px;
  margin-bottom: 10px;
}

.rail-alert {
  margin-bottom: 10px;
}

.download-note {
  display: block;
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  line-height: 1.55;
}

.source-panel :deep(.source-summary) {
  margin-top: 0;
}

.declarations {
  dl {
    display: grid;
    gap: 10px;
    margin: 0;
    line-height: 1.55;
  }

  dt {
    color: $color-text-tertiary;
    font-size: $font-size-caption;
    margin-bottom: 2px;
  }

  dd {
    margin: 0;
    font-size: 13px;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }

  .url-value {
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }
}

.hash-section {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid $color-border;
}

.hash-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;

  h3 {
    margin: 0;
    font-size: $font-size-caption;
    font-weight: 600;
    color: $color-text-tertiary;
  }
}

.copy-btn {
  padding: 0;
  height: auto;
  font-size: $font-size-caption;
}

.hash-code {
  display: block;
  padding: 8px 10px;
  border-radius: 6px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.5;
  color: $color-text-secondary;
  word-break: break-all;
  user-select: all;
}

.loading-space {
  min-height: 280px;
}

@media (max-width: 960px) {
  .detail-layout {
    grid-template-columns: 1fr;
  }

  .detail-sidebar {
    position: static;
    order: -1;
  }
}

@media (max-width: 600px) {
  .hero-card,
  .tab-panel {
    padding: 16px;
  }

  .tab-panel--flush {
    padding: 0;
  }

  .detail-tabs {
    padding: 0 16px;
    gap: 18px;
  }
}
</style>
