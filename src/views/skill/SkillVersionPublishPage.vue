<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  CheckOutlined,
  FileZipOutlined,
  GithubOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue'
import { useSkillVersionPublication } from '@/composables/useSkillVersionPublication'
import { skillStatusLabel } from '@/utils/skill'
import SkillSourceSummary from './SkillSourceSummary.vue'
import SkillVersionFiles from './SkillVersionFiles.vue'

const state = useSkillVersionPublication(), route = useRoute()
const { workspace, task, preview, receipt, notes, error, notice, loading, busy, intent, type, skillId, active, checking, editable, ready } = state
const input = ref<HTMLInputElement>(), replaceFile = ref<File>(), replaceOpen = ref(false)
const latestRequested = computed(() => route.query.mode === 'LATEST_DRAFT')
const notesReady = computed(() => Boolean(notes.value.trim()))
const leaveMessage = '本次更新说明尚未保存，确认离开？已发布版本不会受到影响。'

onBeforeRouteLeave(() => !state.hasUnsavedChanges.value || window.confirm(leaveMessage))
function beforeUnload(event: BeforeUnloadEvent) { if (state.hasUnsavedChanges.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

function prepare(file?: File) {
  if (checking.value || workspace.value?.artifactId) { replaceFile.value = file; replaceOpen.value = true }
  else void state.prepare(file)
}

function selectFile(event: Event) {
  const element = event.target as HTMLInputElement
  if (element.files?.[0]) prepare(element.files[0])
  element.value = ''
}

function replace() { replaceOpen.value = false; void state.prepare(replaceFile.value); replaceFile.value = undefined }
</script>

<template>
  <section class="skill-shell skill-shell--wide version-publish">
    <nav class="skill-breadcrumb" aria-label="面包屑">
      <router-link to="/skills">Skill 广场</router-link>
      <span>/</span>
      <router-link to="/skills/mine">我的发布</router-link>
      <span>/</span>
      <router-link :to="`/skills/${skillId}/versions`">版本管理</router-link>
      <span>/</span>
      <span class="crumb-current">发布新版</span>
    </nav>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><UploadOutlined /></span>
        <div>
          <h1 class="skill-page-title">发布新版</h1>
          <p class="skill-page-desc">{{ workspace?.metadata?.name || 'Skill' }} · 沿用基础信息、作者声明与创建来源</p>
        </div>
      </div>
      <div class="skill-page-actions">
        <router-link :to="`/skills/${skillId}/versions`" custom v-slot="{ href, navigate }">
          <a-button :href="href" @click="navigate">返回版本管理</a-button>
        </router-link>
      </div>
    </header>

    <a-alert v-if="error" type="error" show-icon :message="error" class="notice">
      <template #action><a-button size="small" :disabled="busy || !!intent" @click="state.load">刷新状态</a-button></template>
    </a-alert>
    <a-alert v-if="notice && !intent" type="info" show-icon :message="notice" class="notice" />
    <a-alert
      v-if="intent"
      type="warning"
      show-icon
      message="正在确认发布结果"
      description="本次请求的结果尚未确认，恢复前不能发起另一种发布。"
      class="notice"
    >
      <template #action><a-button type="primary" size="small" :loading="busy" @click="state.recover">恢复原发布结果</a-button></template>
    </a-alert>

    <a-result
      v-if="receipt"
      status="success"
      :title="`${receipt.version} 发布成功`"
      :sub-title="receipt.type === 'DRAFT' ? '仅自己可见，当前公开版本和下载内容保持不变。' : '公开内容与下载已切换到本次正式版。'"
      class="skill-surface"
    >
      <template #extra>
        <router-link :to="`/skills/${skillId}/versions`" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">查看版本时间线</a-button>
        </router-link>
      </template>
    </a-result>

    <a-spin v-else :spinning="loading">
      <template v-if="workspace">
        <a-alert v-if="workspace.skillStatus !== 'ACTIVE'" type="warning" show-icon message="此 Skill 当前无法发布新版，请返回版本管理核对状态。" />

        <section v-else-if="!active" class="skill-surface start-card">
          <div class="section-head">
            <span class="section-icon"><UploadOutlined /></span>
            <div>
              <h2>开始下一次迭代</h2>
              <p class="section-sub">当前公开 <strong class="skill-mono">{{ workspace.currentVersion }}</strong> · 选择本次更新的内容来源，已发布节点及说明保持原样。</p>
            </div>
          </div>

          <div class="choice-grid" :class="{ single: !workspace.canPromote }">
            <button
              type="button"
              class="choice-card"
              :class="{ recommended: !latestRequested }"
              :disabled="busy || !!intent"
              @click="state.open('NEW_CONTENT')"
            >
              <div class="choice-top">
                <span class="choice-icon">
                  <GithubOutlined v-if="workspace.creationSource?.type === 'GITHUB'" />
                  <FileZipOutlined v-else />
                </span>
                <span class="skill-pill">新快照</span>
              </div>
              <h3>{{ workspace.creationSource?.type === 'GITHUB' ? '从原 GitHub 来源准备新版' : '上传新版 ZIP' }}</h3>
              <p>
                {{ workspace.creationSource?.type === 'GITHUB'
                  ? '沿用原仓库、分支与扫描目录拉取最新提交并执行完整校验，支持先发草稿或直接发正式版。'
                  : '上传完整的新版 ZIP 压缩包并校验文件清单，支持先发草稿版或直接发布正式版。' }}
              </p>
              <span class="choice-cta">开始准备新版 <ArrowRightOutlined /></span>
            </button>

            <button
              v-if="workspace.canPromote"
              type="button"
              class="choice-card"
              :class="{ recommended: latestRequested }"
              :disabled="busy || !!intent"
              @click="state.open('LATEST_DRAFT')"
            >
              <div class="choice-top">
                <span class="choice-icon"><CheckCircleOutlined /></span>
                <span class="skill-pill skill-pill--primary">直接转正</span>
              </div>
              <h3>以本轮最新草稿开始正式发布{{ workspace.latestDraftVersion ? `（${workspace.latestDraftVersion}）` : '' }}</h3>
              <p>复用本轮最新草稿已固定的文件快照与来源记录，无需重新上传或拉取，核对说明后直接发布正式版。</p>
              <span class="choice-cta">以草稿开始正式发布 <ArrowRightOutlined /></span>
            </button>
          </div>

          <SkillSourceSummary v-if="workspace.creationSource" :source="workspace.creationSource" />
        </section>

        <template v-else>
          <div class="skill-stepper" aria-label="发布流程">
            <span class="skill-step" :class="workspace.status === 'READY' ? 'is-complete' : 'is-active'">
              <b><CheckOutlined v-if="workspace.status === 'READY'" /><template v-else>1</template></b>
              准备文件
            </span>
            <span class="skill-step-line" :class="{ 'is-complete': workspace.status === 'READY' }" />
            <span class="skill-step" :class="notesReady && workspace.status === 'READY' ? 'is-complete' : workspace.status === 'READY' ? 'is-active' : ''">
              <b><CheckOutlined v-if="notesReady && workspace.status === 'READY'" /><template v-else>2</template></b>
              填写更新说明
            </span>
            <span class="skill-step-line" :class="{ 'is-complete': notesReady && workspace.status === 'READY' }" />
            <span class="skill-step" :class="{ 'is-active': notesReady && workspace.status === 'READY' }">
              <b>3</b>
              确认发布
            </span>
          </div>

          <div class="editor-layout">
            <div class="editor-main">
              <section class="skill-surface form-section">
                <div class="section-head-row">
                  <div class="section-head">
                    <span class="section-number">01</span>
                    <div>
                      <h2>{{ workspace.sourceVersionId ? '采用本轮最新草稿' : '版本内容' }}</h2>
                      <p class="section-sub">{{ workspace.sourceVersionId ? '使用草稿固定的文件与实际来源，不重新上传或访问 GitHub。' : '完整替换本次文件集合，校验与保存不会自动发布。' }}</p>
                    </div>
                  </div>
                  <span class="skill-pill" :class="workspace.status === 'READY' ? 'skill-pill--success' : 'skill-pill--warning'">
                    {{ workspace.status === 'READY' ? '文件已就绪' : '待准备' }}
                  </span>
                </div>

                <div v-if="!workspace.sourceVersionId" class="prepare-box">
                  <span class="upload-icon">
                    <GithubOutlined v-if="workspace.creationSource?.type === 'GITHUB'" />
                    <UploadOutlined v-else />
                  </span>
                  <div class="prepare-copy">
                    <h3>{{ workspace.creationSource?.type === 'GITHUB' ? '从固定 GitHub 来源拉取' : '上传完整的新版 ZIP 包' }}</h3>
                    <p>{{ workspace.creationSource?.type === 'GITHUB' ? '沿用原仓库、引用与目录，记录本次实际提交。' : '最多 20 MiB / 500 个文件。新版不存在的旧文件视为删除。' }}</p>
                  </div>
                  <input v-if="workspace.creationSource?.type === 'ZIP'" ref="input" type="file" accept=".zip,application/zip" hidden @change="selectFile" />
                  <a-button
                    v-if="workspace.creationSource?.type === 'ZIP'"
                    :type="workspace.artifactId ? 'default' : 'primary'"
                    :disabled="!editable"
                    :loading="busy"
                    @click="input?.click()"
                  >选择新版 ZIP</a-button>
                  <a-button
                    v-else
                    :type="workspace.artifactId || checking ? 'default' : 'primary'"
                    :disabled="!editable"
                    :loading="busy"
                    @click="prepare()"
                  >{{ workspace.artifactId || checking ? '重新拉取文件' : '拉取新版文件' }}</a-button>
                </div>

                <div v-if="task" class="task-status">
                  <a-spin v-if="checking" size="small" />
                  <CheckCircleOutlined v-else-if="task.status === 'SUCCEEDED'" class="ok-icon" />
                  <strong>{{ skillStatusLabel(task.status) }}</strong>
                  <span class="task-desc">{{ task.reason || '准备过程不影响当前公开版本' }}</span>
                </div>

                <SkillSourceSummary v-if="workspace.source || workspace.creationSource" :source="(workspace.source || workspace.creationSource)!" />
                <a-alert v-if="workspace.status === 'READY' && workspace.artifactId" type="success" show-icon message="文件校验通过，可以查看完整文件和差异。" class="validation-notice" />
              </section>

              <section class="skill-surface notes-section">
                <div class="section-head">
                  <span class="section-number">02</span>
                  <div>
                    <h2><label for="version-release-notes">更新说明 <span class="required">*</span></label></h2>
                    <p class="section-sub">记录本次变化，说明将随版本固定保存。</p>
                  </div>
                </div>
                <a-textarea
                  id="version-release-notes"
                  v-model:value="notes"
                  :disabled="!editable"
                  :maxlength="2000"
                  :rows="6"
                  show-count
                  placeholder="描述本次文件变化、修复及使用注意事项…"
                />
              </section>

              <section v-if="workspace.status === 'READY' && workspace.artifactId" class="skill-surface preview-section">
                <div class="preview-heading">
                  <h2>文件预览与差异</h2>
                  <a-radio-group v-if="!workspace.sourceVersionId" v-model:value="type" size="small" :disabled="busy || !!intent">
                    <a-radio-button value="RELEASE">正式版基准</a-radio-button>
                    <a-radio-button value="DRAFT">草稿基准</a-radio-button>
                  </a-radio-group>
                </div>
                <SkillVersionFiles :key="`${workspace.revision}:${type}`" :skill-id="skillId" :target="{ revision: workspace.revision, type }" />
              </section>
            </div>

            <aside class="skill-surface editor-aside">
              <div class="aside-heading">
                <h2>发布检查</h2>
                <span class="skill-pill">个人工作区</span>
              </div>
              <div class="current-release">
                <span>当前公开版本</span>
                <strong class="skill-mono">{{ workspace.currentVersion }}</strong>
                <code class="skill-mono">{{ workspace.slug }}</code>
              </div>
              <ul class="publish-checks">
                <li class="done"><span class="check-mark"><CheckOutlined /></span>沿用基础信息与作者声明</li>
                <li class="done"><span class="check-mark"><CheckOutlined /></span>{{ workspace.creationSource?.type === 'GITHUB' ? 'GitHub 来源固定' : 'ZIP 上传来源固定' }}</li>
                <li :class="{ done: workspace.status === 'READY' }">
                  <span class="check-mark"><CheckOutlined v-if="workspace.status === 'READY'" /><template v-else>1</template></span>
                  新版文件校验完成
                </li>
                <li :class="{ done: notesReady }">
                  <span class="check-mark"><CheckOutlined v-if="notesReady" /><template v-else>2</template></span>
                  已填写本次更新说明
                </li>
              </ul>

              <a-button block :disabled="!editable || !notes.trim()" :loading="busy" @click="state.save">保存待发布内容</a-button>

              <div class="publish-actions">
                <template v-if="!workspace.sourceVersionId">
                  <a-button block :disabled="!ready || !notes.trim()" @click="state.confirm('DRAFT')">发布草稿版</a-button>
                  <small>仅自己可见，公开版本仍为 {{ workspace.currentVersion }}。</small>
                </template>
                <a-button block type="primary" :disabled="!ready || !notes.trim()" @click="state.confirm('RELEASE')">发布正式版</a-button>
                <small>公开并更新下载版本，下一步核对编号与内容。</small>
              </div>

              <a-popconfirm
                title="放弃当前待发布内容？"
                description="会取消本次准备，已发布版本不受影响。"
                ok-text="确认放弃"
                cancel-text="继续编辑"
                @confirm="state.abandon"
              >
                <a-button block danger type="text" :disabled="busy || !!intent">放弃本次准备</a-button>
              </a-popconfirm>
            </aside>
          </div>
        </template>
      </template>
    </a-spin>

    <a-modal
      :open="!!preview"
      :title="preview?.type === 'DRAFT' ? '确认发布私人草稿' : '确认发布正式版'"
      :width="680"
      :closable="!busy && !intent"
      :mask-closable="false"
      :confirm-loading="busy"
      :cancel-button-props="{ disabled: busy || !!intent }"
      :ok-button-props="{ disabled: !!intent }"
      ok-text="确认发布此版本"
      cancel-text="返回修改"
      @cancel="preview = undefined"
      @ok="state.publish"
    >
      <template v-if="preview">
        <section class="confirm-hero">
          <span class="skill-pill" :class="preview.type === 'DRAFT' ? 'skill-pill--warning' : 'skill-pill--success'">
            {{ preview.type === 'DRAFT' ? '仅自己可见' : '公开并更新下载版本' }}
          </span>
          <h2 class="skill-mono">{{ preview.version }}</h2>
          <p v-if="preview.type === 'DRAFT'">当前公开版本仍为 {{ preview.currentVersion }}，私人说明及文件不会公开。</p>
          <p v-else>发布成功后，公开内容与下载将一起切换到 {{ preview.version }}。</p>
          <p v-if="preview.sourceDraftVersion">发布自 {{ preview.sourceDraftVersion }} · 原草稿与说明保持不变</p>
        </section>
        <div class="confirm-summary">
          <span>相对 {{ preview.baseVersion || '空文件集合' }}</span>
          <div class="confirm-counts">
            <span class="added">+ {{ preview.addedCount }} 新增</span>
            <span class="modified">~ {{ preview.modifiedCount }} 修改</span>
            <span class="deleted">− {{ preview.deletedCount }} 删除</span>
          </div>
        </div>
        <a-alert
          v-if="preview.addedCount + preview.modifiedCount + preview.deletedCount === 0"
          type="info"
          show-icon
          message="文件无变化，仍可显式发布本次更新说明或来源快照。"
          class="notice"
        />
        <div class="confirm-notes">
          <span>更新说明</span>
          <p>{{ preview.releaseNotes }}</p>
        </div>
        <SkillSourceSummary :source="preview.source" />
        <small class="digest">文件数 {{ preview.fileCount }} · 内容摘要 <code>{{ preview.contentSha256 }}</code></small>
      </template>
      <a-alert v-if="error" type="error" show-icon :message="error" class="notice" />
      <a-alert v-if="intent" type="warning" show-icon message="发布结果尚未确认，请恢复原发布操作。" class="notice">
        <template #action><a-button size="small" :loading="busy" @click="state.recover">恢复结果</a-button></template>
      </a-alert>
    </a-modal>

    <a-modal v-model:open="replaceOpen" title="替换尚未发布的临时内容" ok-text="停止旧任务并重新校验" cancel-text="保留当前内容" @ok="replace">
      <p>旧任务的迟到结果将无法覆盖新文件。替换只影响本次待发布内容，已发布节点保持不变。</p>
    </a-modal>
  </section>
</template>

<style scoped lang="scss">
@use 'views/skill/skill-hub';

.notice {
  margin-bottom: 16px;
}

.start-card {
  max-width: 880px;
  padding: 26px 28px;
}

.section-head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.section-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;

  h2 {
    margin: 0;
    color: $color-text-primary;
    font-size: 15.5px;
    font-weight: 650;
  }
}

.section-sub {
  margin: 4px 0 0;
  color: $color-text-secondary;
  font-size: $font-size-caption;
  line-height: 1.6;
}

.section-number,
.section-icon {
  display: grid;
  place-items: center;
  flex: none;
  border-radius: 6px;
  background: $color-primary-bg;
  color: $color-primary;
}

.section-number {
  width: 26px;
  height: 26px;
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: $font-size-caption;
  font-weight: 650;
}

.section-icon {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  font-size: 18px;
}

.choice-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin: 20px 0 18px;

  &.single {
    grid-template-columns: 1fr;
  }
}

.choice-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: $radius-card;
  border: 1px solid $color-border;
  background: $color-bg;
  color: $color-text-primary;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;

  &:hover:not(:disabled) {
    border-color: $color-primary;
    box-shadow: $shadow-light;
  }

  &.recommended {
    border-color: theme-alpha('link', 0.4);
    background: $color-primary-bg;
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 2px;
  }

  h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: $color-text-primary;
  }

  p {
    margin: 0;
    font-size: 13px;
    color: $color-text-secondary;
    line-height: 1.6;
  }
}

.choice-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.choice-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: $radius-button;
  background: $color-bg;
  border: 1px solid $color-border;
  color: $color-primary;
  font-size: 16px;
}

.choice-cta {
  margin-top: auto;
  padding-top: 4px;
  font-size: 13px;
  font-weight: 550;
  color: $color-primary;
}

.editor-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 296px;
  gap: 20px;
  align-items: start;
}

.editor-main {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.form-section,
.notes-section {
  padding: 20px 22px;
}

.notes-section {
  padding-bottom: 34px;

  .ant-input-textarea {
    margin-top: 16px;
  }

  :deep(textarea.ant-input) {
    resize: none;
    overflow-y: auto;
    height: 150px;
    line-height: 1.7;
  }

  :deep(.ant-input-textarea-show-count::after) {
    margin-top: 6px;
    font-size: $font-size-caption;
    color: $color-text-tertiary;
  }
}

.required {
  color: $color-danger;
  font-weight: 400;
}

.prepare-box {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 16px;
  padding: 18px;
  border: 1.5px dashed $color-border-input;
  border-radius: $radius-input;
  background: $color-bg-secondary;
}

.upload-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  color: $color-primary;
  font-size: 18px;
}

.prepare-copy {
  flex: 1;
  min-width: 180px;

  h3 {
    margin: 0;
    font-size: $font-size-body;
    font-weight: 600;
    color: $color-text-primary;
  }

  p {
    margin: 4px 0 0;
    color: $color-text-tertiary;
    font-size: $font-size-caption;
    line-height: 1.55;
  }
}

.task-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 14px;
  color: $color-text-secondary;
  font-size: $font-size-caption;

  .ok-icon {
    color: $color-success;
  }

  .task-desc {
    color: $color-text-tertiary;
  }
}

.validation-notice {
  margin-top: 14px;
}

.preview-section {
  overflow: hidden;
}

.preview-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 20px;

  h2 {
    margin: 0;
    font-size: 15.5px;
    font-weight: 650;
    color: $color-text-primary;
  }

  :deep(.ant-radio-button-wrapper) {
    font-size: $font-size-caption;
  }
}

.editor-aside {
  padding: 18px;
  position: sticky;
  top: 20px;
}

.aside-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  h2 {
    margin: 0;
    font-size: $font-size-body;
    font-weight: 650;
    color: $color-text-primary;
  }
}

.current-release {
  padding: 14px 0;
  border-bottom: 1px solid $color-border;

  > span {
    color: $color-text-tertiary;
    font-size: $font-size-caption;
  }

  strong {
    display: block;
    margin: 3px 0;
    color: $color-text-primary;
    font-size: $font-size-h2;
    font-weight: 650;
  }

  code {
    color: $color-text-secondary;
    font-size: $font-size-caption;
    overflow-wrap: anywhere;
  }
}

.publish-checks {
  display: grid;
  gap: 10px;
  list-style: none;
  padding: 0;
  margin: 16px 0;
  color: $color-text-secondary;
  font-size: 13px;

  li {
    display: flex;
    gap: 8px;
    align-items: center;

    &.done {
      color: $color-text-primary;

      .check-mark {
        background: var(--verse-success-bg);
        border-color: theme-alpha('success', 0.35);
        color: $color-success;
      }
    }
  }
}

.check-mark {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1px solid $color-border-input;
  background: $color-bg-secondary;
  color: $color-text-tertiary;
  font-size: 11px;
}

.publish-actions {
  display: grid;
  gap: 8px;
  padding: 14px 0 8px;
  margin-top: 14px;
  border-top: 1px solid $color-border;

  small {
    margin: 0 0 6px;
    color: $color-text-tertiary;
    font-size: $font-size-caption;
    line-height: 1.55;
  }
}

.confirm-hero {
  padding: 16px;
  margin: 4px 0 14px;
  border: 1px solid theme-alpha('link', 0.22);
  border-radius: $radius-input;
  background: $color-primary-bg;

  h2 {
    margin: 8px 0 6px;
    font-size: 20px;
    color: $color-text-primary;
  }

  p {
    margin: 4px 0 0;
    color: $color-text-secondary;
    font-size: 13px;
    line-height: 1.65;
  }
}

.confirm-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  justify-content: space-between;
  margin: 12px 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.confirm-counts {
  display: flex;
  gap: 12px;
  font-weight: 600;
}

.added { color: $color-success; }
.modified { color: $color-primary; }
.deleted { color: $color-danger; }

.confirm-notes {
  padding: 12px 14px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;

  > span {
    color: $color-text-tertiary;
    font-size: 11.5px;
  }

  p {
    margin: 6px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    color: $color-text-primary;
    font-size: 13px;
    line-height: 1.65;
  }
}

.digest {
  display: block;
  margin: 12px 0 0;
  overflow-wrap: anywhere;
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  line-height: 1.6;
}

@media (max-width: 1100px) {
  .editor-layout {
    grid-template-columns: minmax(0, 1fr) 260px;
    gap: 16px;
  }
}

@media (max-width: 900px) {
  .editor-layout,
  .choice-grid {
    grid-template-columns: 1fr;
  }

  .editor-aside {
    position: static;
  }
}

@media (max-width: 600px) {
  .form-section,
  .notes-section,
  .start-card {
    padding: 16px;
  }

  .notes-section {
    padding-bottom: 34px;
  }

  .preview-heading {
    padding: 14px 16px;
  }
}
</style>
