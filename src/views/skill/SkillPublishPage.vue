<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import type { FormInstance } from 'ant-design-vue'
import type { Rule, ValidateErrorEntity } from 'ant-design-vue/es/form/interface'
import {
  CheckCircleOutlined,
  CheckOutlined,
  FileZipOutlined,
  GithubOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue'
import { useSkillPublication } from '@/composables/useSkillPublication'
import { skillBytes, skillStatusLabel } from '@/utils/skill'
import SkillMarkdown from './SkillMarkdown.vue'
import RequiredFormItem from '@/components/form/RequiredFormItem.vue'
import SkillGithubSourceForm from './SkillGithubSourceForm.vue'
import SkillGithubSourceConfirmation from './SkillGithubSourceConfirmation.vue'
import SkillGithubCandidateList from './SkillGithubCandidateList.vue'
import SkillSourceSummary from './SkillSourceSummary.vue'
import SkillDraftFileList from './SkillDraftFileList.vue'
import { getToken } from '@/utils/auth'

const state = useSkillPublication()
const {
  authorName, options, draft, task, publication, submitIntent, form, slug, loading, busy, error,
  notice, editable, checking, waiting, ready, sourceType, sourceChanged, githubInput, githubIntent,
  candidates, candidatesLoading, files, filesLoading,
} = state

const fileInput = ref<HTMLInputElement>()
const showPreview = ref(false)
const initialConfirmation = ref(false)
const requestedSource = ref<'ZIP' | 'GITHUB'>()
const leaveMessage = '发布信息尚未保存，离开会丢失这些编辑。已保存的导入任务仍可从「我的发布」继续。确认离开？'

const metadataComplete = computed(() => Boolean(
  form.name.trim()
  && form.summary.trim()
  && form.categoryId
  && form.releaseNotes.trim(),
))

const declarationsComplete = computed(() => Boolean(
  form.license.trim()
  && form.originalAuthor.trim()
  && form.compatibility.trim()
  && form.dependencies.trim()
  && form.distributionAuthorized
  && form.declarationsConfirmed,
))

onBeforeRouteLeave(() => !state.hasUnsavedChanges?.value || window.confirm(leaveMessage))
function beforeUnload(event: BeforeUnloadEvent) {
  if (state.hasUnsavedChanges?.value) { event.preventDefault(); event.returnValue = '' }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

function changeSource(value: 'ZIP' | 'GITHUB') {
  if (value === sourceType.value) return
  if (checking.value || waiting.value || draft.value?.status === 'READY') requestedSource.value = value
  else void state.switchSource(value)
}

function onSourceChange(event: { target: { value: 'ZIP' | 'GITHUB' } }) {
  changeSource(event.target.value)
}

async function confirmSourceChange() {
  if (requestedSource.value) await state.switchSource(requestedSource.value)
  requestedSource.value = undefined
}

const creationModel = reactive({ slug })
const editorForm = ref<FormInstance>()
const slugRules: Rule[] = [{ pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: '仅支持小写字母、数字及单个连字符' }]
const draftFields = ['name', 'summary', 'categoryId', 'releaseNotes', 'originalAuthor', 'compatibility', 'dependencies']
const publicationFields = ['license', 'distributionAuthorized', 'declarationsConfirmed']
const distributionRules: Rule[] = [{ required: true, type: 'enum', enum: [true], message: '请确认拥有此内容的分发权' }]
const declarationRules: Rule[] = [{ required: true, type: 'enum', enum: [true], message: '请确认已核对声明内容' }]

async function validateEditor(action: 'save' | 'submit') {
  const target = editorForm.value
  const draftId = draft.value?.draftId
  const session = getToken()
  if (!target || !draftId || busy.value || !editable.value || submitIntent.value || githubIntent.value) return
  if (action === 'submit' && !ready.value) return
  error.value = ''
  const current = () => target === editorForm.value && draftId === draft.value?.draftId && session === getToken()
  if (action === 'save') target.clearValidate(publicationFields)
  try {
    await target.validateFields(action === 'save' ? draftFields : undefined)
  } catch (failure) {
    const invalid = failure as Partial<ValidateErrorEntity>
    if (!Array.isArray(invalid?.errorFields)) throw failure
    if (current() && invalid.errorFields[0]) {
      target.scrollToField(invalid.errorFields[0].name, { block: 'center', behavior: 'smooth' })
    }
    return
  }
  if (current() && !busy.value && editable.value && !submitIntent.value) {
    if (action === 'submit') initialConfirmation.value = true
    else await state.save()
  }
}

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) void state.retryUpload(file)
  input.value = ''
}
</script>

<template>
  <section class="skill-shell publish-page">
    <nav class="skill-breadcrumb" aria-label="面包屑">
      <router-link to="/skills">Skill 广场</router-link>
      <span>/</span>
      <router-link to="/skills/mine">我的发布</router-link>
      <span>/</span>
      <span class="crumb-current">发布 Skill</span>
    </nav>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><UploadOutlined /></span>
        <div>
          <h1 class="skill-page-title">发布 Skill</h1>
          <p class="skill-page-desc">上传 ZIP 或导入公开 GitHub 仓库，完成包校验、公开信息与分发声明后发布首版 v1。</p>
        </div>
      </div>
      <div class="skill-page-actions">
        <router-link to="/skills/mine" class="header-link-btn">我的发布</router-link>
      </div>
    </header>

    <a-alert v-if="error" type="error" show-icon :message="error" class="notice">
      <template #action>
        <a-button size="small" :disabled="busy" @click="draft ? state.refreshDraft() : state.load()">重试读取状态</a-button>
      </template>
    </a-alert>
    <a-alert v-if="notice" type="success" show-icon :message="notice" class="notice" />

    <a-spin :spinning="loading">
      <a-result v-if="publication" status="success" title="Skill 已发布" class="skill-surface">
        <template #extra>
          <router-link :to="`/skills/${publication.skillId}/versions`" custom v-slot="{ href, navigate }">
            <a-button type="primary" :href="href" @click="navigate">查看版本管理</a-button>
          </router-link>
          <router-link to="/skills/mine" class="header-link-btn">我的发布</router-link>
        </template>
      </a-result>

      <div v-else-if="!loading && !draft" class="skill-surface new-draft-panel">
        <div class="section-head">
          <span class="section-badge">01</span>
          <div>
            <h2>新建草稿 · 为这个 Skill 确定唯一地址</h2>
            <p class="section-sub">发布账号：<strong>{{ authorName }}</strong>（与当前租户无关）</p>
          </div>
        </div>
        <a-form :model="creationModel" layout="vertical" novalidate :scroll-to-first-error="{ block: 'center' }" @finish="state.create">
          <RequiredFormItem name="slug" label="Skill 标识（slug）" message="请填写 Skill 标识" :rules="slugRules">
            <a-input v-model:value="slug" :maxlength="64" placeholder="例如 review-helper，创建后固定" class="skill-mono" />
          </RequiredFormItem>
          <div class="slug-preview">
            地址预览：verse / skills / <strong>{{ slug.trim() || 'your-skill-slug' }}</strong>
          </div>
          <a-alert
            type="info"
            show-icon
            message="创建草稿后不会立即公开"
            description="接下来可上传 ZIP 包或从公开 GitHub 仓库导入，核对文件清单与声明后再确认发布首版 v1。"
            class="create-hint"
          />
          <a-button type="primary" html-type="submit" :loading="busy" :disabled="busy || loading || !options">创建草稿</a-button>
        </a-form>
      </div>

      <template v-else-if="draft">
        <div v-if="githubIntent" class="skill-surface panel recovery">
          <h3>恢复导入命令结果</h3>
          <p>上次请求的结果尚未确认，请先恢复同一次操作。</p>
          <a-button type="primary" :loading="busy" @click="state.retryGithubIntent">恢复原操作</a-button>
        </div>
        <div v-if="submitIntent && !publication" class="skill-surface panel recovery">
          <h3>恢复提交结果</h3>
          <p>此草稿存在已发起的提交。请先使用原始修订与幂等键查询或重试，避免重复提交。</p>
          <a-button type="primary" :loading="busy" @click="state.retrySubmission">恢复原提交</a-button>
        </div>
        <a-alert v-if="!editable && !submitIntent" type="info" :message="`草稿${skillStatusLabel(draft.status)}，无法继续编辑`" show-icon class="notice">
          <template v-if="draft.status === 'SUBMITTED'" #action>
            <router-link :to="`/skills/${draft.skillId}`">查看公开页面</router-link>
          </template>
        </a-alert>

        <div class="skill-stepper" aria-label="发布步骤">
          <span class="skill-step" :class="ready ? 'is-complete' : 'is-active'">
            <b><CheckOutlined v-if="ready" /><template v-else>1</template></b>
            准备 Skill 包
          </span>
          <span class="skill-step-line" :class="{ 'is-complete': ready }" />
          <span class="skill-step" :class="metadataComplete ? 'is-complete' : ready ? 'is-active' : ''">
            <b><CheckOutlined v-if="metadataComplete" /><template v-else>2</template></b>
            完善公开信息
          </span>
          <span class="skill-step-line" :class="{ 'is-complete': metadataComplete }" />
          <span class="skill-step" :class="declarationsComplete ? 'is-complete' : metadataComplete ? 'is-active' : ''">
            <b><CheckOutlined v-if="declarationsComplete" /><template v-else>3</template></b>
            核对声明并发布 v1
          </span>
        </div>

        <a-form
          :key="draft.draftId"
          ref="editorForm"
          :model="form"
          layout="vertical"
          novalidate
          class="editor-grid"
          :class="{ readonly: !editable || !!submitIntent }"
          :disabled="busy || !editable || !!submitIntent || !!githubIntent"
        >
          <div class="editor-main">
            <section class="skill-surface panel upload-panel">
              <div class="section-head-row">
                <div class="section-head">
                  <span class="section-badge">01</span>
                  <div>
                    <h2>Skill 包与导入来源</h2>
                    <p class="section-sub">单个 Skill，支持根目录或一层同名包装目录。完整保留资源文件，不执行包内脚本。</p>
                  </div>
                </div>
                <a-tag :color="ready ? 'green' : undefined">{{ skillStatusLabel(draft.status) }}</a-tag>
              </div>

              <a-radio-group
                :value="sourceType"
                :disabled="busy || !editable || !!submitIntent || !!githubIntent"
                class="source-tabs"
                @change="onSourceChange"
              >
                <a-radio-button value="ZIP"><FileZipOutlined /> 上传 ZIP</a-radio-button>
                <a-radio-button value="GITHUB"><GithubOutlined /> GitHub 导入</a-radio-button>
              </a-radio-group>

              <template v-if="sourceType === 'ZIP'">
                <div class="upload-box">
                  <div class="upload-left">
                    <span class="upload-icon"><UploadOutlined /></span>
                    <div class="upload-copy">
                      <strong>{{ draft.packageName || '选择你的 Skill 包' }}</strong>
                      <span>ZIP ≤ {{ skillBytes(options?.maxArchiveBytes) }} · 最多 {{ options?.maxFiles || 500 }} 个文件</span>
                    </div>
                  </div>
                  <input
                    ref="fileInput"
                    type="file"
                    accept=".zip,application/zip"
                    class="file-input"
                    aria-label="选择Skill ZIP"
                    :disabled="busy || checking || !editable || !!submitIntent"
                    @change="selectFile"
                  />
                  <a-button
                    :type="draft.packageName ? 'default' : 'primary'"
                    :loading="busy"
                    :disabled="busy || checking || !editable || !!submitIntent"
                    @click="fileInput?.click()"
                  >{{ draft.packageName ? '重新选择 ZIP' : '选择 ZIP 文件' }}</a-button>
                </div>
              </template>
              <SkillGithubSourceForm
                v-else
                v-model="githubInput"
                :busy="busy"
                :disabled="checking || waiting || !editable || !!submitIntent || !!githubIntent"
                :max-archive-bytes="options?.githubLimits?.maxArchiveBytes"
                @import="state.startGithub"
              />

              <div v-if="task && !sourceChanged" class="task-status" aria-live="polite">
                <a-spin v-if="checking" size="small" />
                <CheckCircleOutlined v-else-if="task.status === 'SUCCEEDED'" class="task-ok-icon" />
                <strong>
                  {{
                    task.status === 'RUNNING' && task.sourceType === 'GITHUB'
                      ? ({ RESOLVE: '正在解析引用', FETCH: '正在获取与扫描快照', VALIDATE: '正在检查所选 Skill' }[task.phase || ''] || skillStatusLabel(task.status))
                      : skillStatusLabel(task.status)
                  }}
                </strong>
                <a-button v-if="checking || waiting" size="small" :disabled="busy" @click="state.cancel">取消</a-button>
              </div>

              <template v-if="task && !sourceChanged">
                <a-alert v-if="task.reason" :type="task.status === 'FAILED' ? 'error' : 'info'" :message="task.reason" show-icon class="inner-alert" />
                <p v-if="task.retryAt && task.status === 'FAILED'" class="task-note">建议重试时间：{{ task.retryAt }}</p>
                <a-alert
                  v-for="issue in task.issues || []"
                  :key="`${issue.code}:${issue.path}`"
                  type="error"
                  show-icon
                  :message="`${issue.path}：${issue.message}`"
                  class="inner-alert"
                />
                <SkillGithubSourceConfirmation
                  v-if="task.status === 'WAITING_CONFIRMATION'"
                  :options="task.sourceOptions || []"
                  :busy="busy"
                  @confirm="state.confirmSource"
                />
                <SkillGithubCandidateList
                  v-if="task.status === 'WAITING_SELECTION' && candidates"
                  :result="candidates"
                  :busy="busy"
                  :loading="candidatesLoading"
                  @select="state.selectCandidate"
                  @page="state.loadCandidates"
                />
                <div v-if="(task.sourceType === 'GITHUB' && task.status === 'FAILED' && task.source?.commitSha) || (!checking && task.status !== 'SUCCEEDED')" class="task-links">
                  <a-button
                    v-if="task.sourceType === 'GITHUB' && task.status === 'FAILED' && task.source?.commitSha"
                    size="small"
                    :disabled="busy || !!githubIntent"
                    @click="state.retryFixedGithub"
                  >重试此固定提交</a-button>
                  <a-button v-if="!checking && task.status !== 'SUCCEEDED'" type="link" size="small" @click="state.refreshDraft">重新读取状态</a-button>
                </div>
                <p v-if="checking || waiting" class="task-note">任务已保存，离开后可以从「我的发布」继续。</p>
              </template>

              <SkillSourceSummary v-if="draft.source && !sourceChanged" :source="draft.source" />

              <div v-if="draft.archiveBytes && !sourceChanged" class="package-meta">
                <span><CheckCircleOutlined class="task-ok-icon" /> {{ skillBytes(draft.archiveBytes) }} · {{ draft.fileCount }} 个文件</span>
                <a-button type="link" size="small" @click="showPreview = !showPreview">
                  {{ showPreview ? '收起正文' : '预览 SKILL.md' }}
                </a-button>
              </div>
              <div v-if="showPreview && draft.skillMarkdown && !sourceChanged" class="md-preview-box">
                <SkillMarkdown :text="draft.skillMarkdown" />
              </div>
              <SkillDraftFileList v-if="ready && files" :result="files" :loading="filesLoading" @page="state.loadFiles" />
            </section>

            <section class="skill-surface panel">
              <div class="section-head">
                <span class="section-badge">02</span>
                <div>
                  <h2>公开信息</h2>
                  <p class="section-sub">用于在 Skill 广场与详情页展示，让其他开发者快速理解适用场景。</p>
                </div>
              </div>
              <RequiredFormItem name="name" label="名称">
                <a-input v-model:value="form.name" :maxlength="80" placeholder="输入清晰易懂的 Skill 名称" />
              </RequiredFormItem>
              <RequiredFormItem name="summary" label="简介">
                <a-textarea v-model:value="form.summary" :maxlength="300" :rows="4" show-count placeholder="简明说明此 Skill 解决的问题与适用场景" />
              </RequiredFormItem>
              <div class="form-row">
                <RequiredFormItem name="categoryId" label="分类" message="请选择分类">
                  <a-select v-model:value="form.categoryId" placeholder="选择分类" :options="options?.categories.map(item => ({ value: item.id, label: item.name }))" />
                </RequiredFormItem>
                <a-form-item label="目标版本">
                  <div class="readonly-version">
                    <span class="skill-pill skill-pill--primary skill-pill--mono">v1</span>
                    <small>由平台生成，首次发布仅正式版</small>
                  </div>
                </a-form-item>
              </div>
              <a-form-item name="tags" label="标签（最多5个）">
                <a-select
                  v-model:value="form.tags"
                  mode="multiple"
                  placeholder="选择最多 5 个相关标签"
                  :options="options?.tags.map(item => ({ value: item.id, label: item.name, disabled: form.tags.length >= 5 && !form.tags.includes(item.id) }))"
                />
              </a-form-item>
              <RequiredFormItem name="releaseNotes" label="首版说明">
                <a-textarea v-model:value="form.releaseNotes" :maxlength="2000" :rows="4" show-count placeholder="描述首版核心能力、目录结构及使用注意事项" />
              </RequiredFormItem>
            </section>

            <section class="skill-surface panel">
              <div class="section-head">
                <span class="section-badge">03</span>
                <div>
                  <h2>分发与环境声明</h2>
                  <p class="section-sub">请明确许可证、原作者、兼容环境及外部依赖费用，便于安全审查。</p>
                </div>
              </div>
              <div class="form-row">
                <RequiredFormItem name="license" label="许可证或分发许可">
                  <a-input v-model:value="form.license" :maxlength="200" placeholder="例如 MIT；请确认它与包内许可一致" />
                </RequiredFormItem>
                <RequiredFormItem name="originalAuthor" label="原作者">
                  <a-input v-model:value="form.originalAuthor" :maxlength="100" placeholder="本人原创也请明确填写" />
                </RequiredFormItem>
              </div>
              <a-form-item v-if="sourceType === 'ZIP'" name="sourceUrl" label="来源地址（可选，作者提供）">
                <a-input v-model:value="form.sourceUrl" :maxlength="500" placeholder="https://...，不含账号凭据" />
              </a-form-item>
              <RequiredFormItem name="compatibility" label="兼容环境">
                <a-textarea v-model:value="form.compatibility" :maxlength="500" :rows="3" placeholder="明确适用客户端、系统与版本要求" />
              </RequiredFormItem>
              <RequiredFormItem name="dependencies" label="依赖和费用">
                <a-textarea v-model:value="form.dependencies" :maxlength="2000" :rows="4" placeholder="声明依赖、环境变量名称及费用；没有依赖请明确填写「无」。不要填写真实密钥。" />
              </RequiredFormItem>
              <div class="declaration-checks">
                <a-form-item name="distributionAuthorized" :rules="distributionRules" class="check-form-item">
                  <a-checkbox v-model:checked="form.distributionAuthorized" :disabled="!ready">
                    我确认拥有此内容的分发权，许可证允许本平台公开分发。
                  </a-checkbox>
                </a-form-item>
                <a-form-item name="declarationsConfirmed" :rules="declarationRules" class="check-form-item">
                  <a-checkbox v-model:checked="form.declarationsConfirmed" :disabled="!ready">
                    我已核对兼容环境、依赖、费用与秘密信息，声明真实完整。
                  </a-checkbox>
                </a-form-item>
              </div>
            </section>
          </div>

          <aside class="skill-surface publish-aside">
            <div class="aside-head">
              <h3>发布检查</h3>
              <span class="skill-pill skill-pill--mono">v1</span>
            </div>
            <div class="aside-identity">
              <strong>{{ authorName }}</strong>
              <code class="skill-mono">{{ draft.slug }}</code>
            </div>
            <ul class="check-list">
              <li :class="{ done: ready }">
                <span class="check-mark"><CheckOutlined v-if="ready" /><template v-else>1</template></span>
                检查通过的完整 Skill
              </li>
              <li :class="{ done: metadataComplete }">
                <span class="check-mark"><CheckOutlined v-if="metadataComplete" /><template v-else>2</template></span>
                可读的公开信息与文件列表
              </li>
              <li :class="{ done: declarationsComplete }">
                <span class="check-mark"><CheckOutlined v-if="declarationsComplete" /><template v-else>3</template></span>
                明确的许可及依赖声明
              </li>
            </ul>
            <div class="aside-actions">
              <a-button block :disabled="busy || !editable || !!submitIntent || !!githubIntent" :loading="busy" @click="validateEditor('save')">
                保存待发布内容
              </a-button>
              <a-button block type="primary" :disabled="busy || !ready || !!submitIntent || !!githubIntent" :loading="busy" @click="validateEditor('submit')">
                确认声明并发布
              </a-button>
            </div>
            <small class="aside-note">发布后的包和声明不可覆盖。</small>
          </aside>
        </a-form>
      </template>
    </a-spin>

    <a-modal :open="!!requestedSource" title="更换 Skill 来源" :confirm-loading="busy" @ok="confirmSourceChange" @cancel="requestedSource = undefined">
      <p>更换来源将停止当前未完成的导入。新来源需要重新检查，并重新确认分发和依赖声明。</p>
    </a-modal>

    <a-modal
      v-model:open="initialConfirmation"
      title="确认首次正式发布"
      :width="640"
      :mask-closable="false"
      :closable="!busy"
      :confirm-loading="busy"
      :cancel-button-props="{ disabled: busy }"
      ok-text="确认发布 v1"
      @ok="async () => { await state.submit(); if (publication || submitIntent) initialConfirmation = false }"
    >
      <div class="confirm-hero">
        <h2>v1 · 正式版</h2>
        <p>首次发布将公开内容，并启用当前正式版下载。已发布文件和声明不可覆盖。</p>
      </div>
      <div class="confirm-meta">
        <strong>{{ form.name }}</strong>
        <span>{{ draft?.fileCount }} 个文件</span>
      </div>
      <div class="confirm-notes">{{ form.releaseNotes }}</div>
      <SkillSourceSummary v-if="draft?.source" :source="draft.source" />
      <p class="confirm-digest">内容摘要：<code>{{ draft?.contentSha256 }}</code></p>
      <a-alert v-if="error" type="error" :message="error" show-icon />
    </a-modal>
  </section>
</template>

<style lang="scss" scoped>
@use 'views/skill/skill-hub';

.notice {
  margin-bottom: 16px;
}

.header-link-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  border-radius: $radius-button;
  border: 1px solid $color-border-input;
  background: $color-bg;
  color: $color-text-primary;
  font-size: $font-size-body;
  transition: border-color 0.14s, color 0.14s;

  &:hover {
    border-color: $color-primary;
    color: $color-primary;
  }
}

.new-draft-panel {
  max-width: 620px;
  margin: 12px auto;
  padding: 28px 30px;
}

.slug-preview {
  margin: -6px 0 16px;
  padding: 8px 12px;
  border-radius: 6px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: $font-size-caption;
  color: $color-text-secondary;

  strong {
    color: $color-primary;
  }
}

.create-hint {
  margin-bottom: 18px;
}

.editor-grid {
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

.panel {
  padding: 20px 22px;
}

.recovery {
  margin-bottom: 16px;
  border-color: $color-primary;

  h3 {
    margin: 0 0 6px;
    font-size: 15px;
    color: $color-text-primary;
  }

  p {
    margin: 0 0 12px;
    color: $color-text-secondary;
  }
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
  gap: 11px;
  margin-bottom: 16px;

  h2 {
    margin: 0;
    font-size: 15.5px;
    font-weight: 650;
    color: $color-text-primary;
  }
}

.section-sub {
  margin: 3px 0 0;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.55;
}

.section-badge {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: $color-primary-bg;
  color: $color-primary;
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: $font-size-caption;
  font-weight: 650;
}

.source-tabs {
  margin-bottom: 14px;
}

.upload-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
  padding: 20px 18px;
  background: $color-bg-secondary;
  border: 1.5px dashed $color-border-input;
  border-radius: $radius-input;
  transition: border-color 0.15s, background 0.15s;

  &:hover {
    border-color: $color-primary;
    background: $color-primary-bg;
  }
}

.upload-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.upload-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg;
  color: $color-primary;
  font-size: 18px;
}

.upload-copy {
  min-width: 0;

  strong {
    display: block;
    font-size: $font-size-body;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }

  span {
    display: block;
    margin-top: 2px;
    font-size: $font-size-caption;
    color: $color-text-tertiary;
  }
}

.file-input {
  display: none;
}

.task-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 8px;
  font-size: 13px;
}

.task-ok-icon {
  color: $color-success;
}

.inner-alert {
  margin-top: 10px;
}

.task-links {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}

.task-note {
  margin: 8px 0 0;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

.package-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
  padding: 9px 12px;
  border-radius: $radius-input;
  background: var(--verse-success-bg);
  border: 1px solid theme-alpha('success', 0.28);
  color: $color-text-primary;
  font-size: 13px;
}

.md-preview-box {
  margin-top: 12px;
  padding: 16px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  max-height: 360px;
  overflow: auto;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.readonly-version {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 4px 10px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;

  small {
    color: $color-text-secondary;
    font-size: $font-size-caption;
  }
}

.panel :deep(textarea.ant-input) {
  resize: none;
  overflow-y: auto;
}

.declaration-checks {
  display: grid;
  gap: 8px;
  margin-top: 4px;
}

.check-form-item {
  margin-bottom: 0;
  padding: 10px 12px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;

  :deep(.ant-checkbox-wrapper) {
    display: flex;
    align-items: flex-start;
    line-height: 1.55;
  }
}

.publish-aside {
  position: sticky;
  top: 20px;
  padding: 18px;
  display: grid;
  gap: 14px;
}

.aside-head {
  display: flex;
  align-items: center;
  justify-content: space-between;

  h3 {
    margin: 0;
    font-size: $font-size-body;
    font-weight: 650;
    color: $color-text-primary;
  }
}

.aside-identity {
  padding-bottom: 12px;
  border-bottom: 1px solid $color-border;

  strong {
    display: block;
    font-size: $font-size-body;
    color: $color-text-primary;
  }

  code {
    display: block;
    margin-top: 2px;
    font-size: $font-size-caption;
    color: $color-text-tertiary;
    overflow-wrap: anywhere;
  }
}

.check-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 10px;

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: $color-text-secondary;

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

.aside-actions {
  display: grid;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid $color-border;
}

.aside-note {
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  line-height: 1.55;
}

.confirm-hero {
  padding: 14px 16px;
  margin-bottom: 14px;
  border-radius: $radius-input;
  background: $color-primary-bg;
  border: 1px solid theme-alpha('link', 0.22);

  h2 {
    margin: 0 0 6px;
    font-size: 18px;
    color: $color-text-primary;
  }

  p {
    margin: 0;
    font-size: 13px;
    color: $color-text-secondary;
    line-height: 1.6;
  }
}

.confirm-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  font-size: $font-size-body;

  span {
    font-size: $font-size-caption;
    color: $color-text-tertiary;
  }
}

.confirm-notes {
  padding: 12px 14px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 13px;
  line-height: 1.65;
}

.confirm-digest {
  margin: 12px 0 0;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
  word-break: break-all;
}

@media (max-width: 960px) {
  .editor-grid {
    grid-template-columns: 1fr;
  }

  .publish-aside {
    position: static;
  }
}

@media (max-width: 600px) {
  .panel,
  .new-draft-panel {
    padding: 16px;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
