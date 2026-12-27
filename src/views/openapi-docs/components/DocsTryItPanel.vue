<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  CheckCircleOutlined,
  ClearOutlined,
  CodeOutlined,
  CopyOutlined,
  ExclamationCircleOutlined,
  KeyOutlined,
  SendOutlined,
  SettingOutlined,
  StopOutlined,
  ThunderboltOutlined,
  UndoOutlined,
} from '@ant-design/icons-vue'
import {
  buildOpenApiRelativeUrl,
  findMissingPathParams,
  OPENAPI_KEY_PATTERN,
  OPENAPI_REQUEST_ID_PATTERN,
  sendOpenApiDebugRequest,
} from '@/api/openapiDebugger'
import {
  generateOpenApiCodeSnippet,
  OPENAPI_CODE_LANGUAGES,
} from '@/utils/openapiCodeGen'
import type {
  OpenApiCodeLanguage,
  OpenApiDebugResponse,
  OpenApiEndpointDoc,
} from '@/types/openapiDocs'
import DocsCodeBlock from './DocsCodeBlock.vue'

const props = defineProps<{
  endpoint: OpenApiEndpointDoc | null
  apiKey: string
  baseUrl: string
  sharedPathParams: Record<string, string>
}>()

const emit = defineEmits<{
  (e: 'update:apiKey', value: string): void
  (e: 'update:baseUrl', value: string): void
  (e: 'update-shared-path-param', key: string, value: string): void
  (e: 'select-doc', docId: string): void
}>()

const keyInputWrapRef = ref<HTMLElement | null>(null)
const showAdvanced = ref(false)
const customRequestId = ref('')
const activeLanguage = ref<OpenApiCodeLanguage>('curl')
const maskKeyInSnippet = ref(false)
const activeResponseTab = ref<'body' | 'headers'>('body')
const sending = ref(false)
const validationError = ref('')
const debugResponse = ref<OpenApiDebugResponse | null>(null)

const pathValues = reactive<Record<string, string>>({})
const queryValues = reactive<Record<string, string>>({})
const bodyText = ref('')

let activeController: AbortController | null = null

function clearRecord(target: Record<string, string>) {
  for (const key of Object.keys(target)) {
    delete target[key]
  }
}

function initFormForEndpoint(ep: OpenApiEndpointDoc | null) {
  activeController?.abort()
  activeController = null
  sending.value = false
  validationError.value = ''
  debugResponse.value = null
  activeResponseTab.value = 'body'

  clearRecord(pathValues)
  clearRecord(queryValues)
  bodyText.value = ''

  if (!ep) return

  for (const param of ep.pathParams ?? []) {
    pathValues[param.name] = props.sharedPathParams[param.name] ?? ''
  }
  for (const param of ep.queryParams ?? []) {
    queryValues[param.name] = ''
  }
  if (ep.requestBodyExample) {
    bodyText.value = JSON.stringify(ep.requestBodyExample, null, 2)
  }
}

watch(
  () => props.endpoint?.id,
  () => {
    initFormForEndpoint(props.endpoint)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  activeController?.abort()
  activeController = null
})

const apiKeyModel = computed({
  get: () => props.apiKey,
  set: (val: string) => emit('update:apiKey', val),
})

const baseUrlModel = computed({
  get: () => props.baseUrl,
  set: (val: string) => emit('update:baseUrl', val),
})

const trimmedKey = computed(() => props.apiKey.trim())
const keyFormatValid = computed(() => OPENAPI_KEY_PATTERN.test(trimmedKey.value))
const requestIdInvalid = computed(() => {
  const val = customRequestId.value.trim()
  return val.length > 0 && !OPENAPI_REQUEST_ID_PATTERN.test(val)
})

const hasBodyEditor = computed(() => Boolean(props.endpoint?.requestBodyFields?.length))

const jsonBodyError = computed(() => {
  if (!hasBodyEditor.value) return ''
  const trimmed = bodyText.value.trim()
  if (!trimmed) return ''
  try {
    JSON.parse(trimmed)
    return ''
  } catch {
    return '请求体 JSON 格式有误，请检查引号、逗号或括号匹配'
  }
})

const resolvedPreviewUrl = computed(() => {
  if (!props.endpoint) return ''
  return buildOpenApiRelativeUrl(props.endpoint.path, pathValues, queryValues)
})

const defaultOrigin = computed(() => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return 'https://api.verse.example.com'
})

const activeLanguageMeta = computed(
  () => OPENAPI_CODE_LANGUAGES.find((item) => item.id === activeLanguage.value) ?? OPENAPI_CODE_LANGUAGES[0]!,
)

const generatedCode = computed(() => {
  if (!props.endpoint) return ''
  return generateOpenApiCodeSnippet(
    activeLanguage.value,
    {
      method: props.endpoint.method,
      pathTemplate: props.endpoint.path,
      baseUrl: props.baseUrl,
      apiKey: props.apiKey,
      pathParams: { ...pathValues },
      queryParams: { ...queryValues },
      requestId: customRequestId.value,
      bodyText: hasBodyEditor.value ? bodyText.value : undefined,
    },
    {
      maskApiKey: maskKeyInSnippet.value,
      defaultOrigin: defaultOrigin.value,
    },
  )
})

const responseStatusTone = computed(() => {
  const resp = debugResponse.value
  if (!resp || !resp.ok) return 'error'
  if (resp.status >= 200 && resp.status < 300) return 'success'
  if (resp.status === 429) return 'purple'
  if (resp.status >= 400 && resp.status < 500) return 'warning'
  return 'error'
})

function handlePathInput(name: string, value: string) {
  pathValues[name] = value
  emit('update-shared-path-param', name, value)
  if (validationError.value) validationError.value = ''
}

function handleQueryInput(name: string, value: string | undefined) {
  queryValues[name] = value ?? ''
}

function formatBodyJson() {
  const trimmed = bodyText.value.trim()
  if (!trimmed) return
  try {
    bodyText.value = JSON.stringify(JSON.parse(trimmed), null, 2)
    validationError.value = ''
  } catch {
    message.warning('当前内容不是合法 JSON，无法格式化')
  }
}

function restoreExampleBody() {
  if (!props.endpoint?.requestBodyExample) return
  bodyText.value = JSON.stringify(props.endpoint.requestBodyExample, null, 2)
  validationError.value = ''
}

function clearBody() {
  bodyText.value = ''
  validationError.value = ''
}

function resetParams() {
  if (!props.endpoint) return
  for (const param of props.endpoint.pathParams ?? []) {
    pathValues[param.name] = ''
  }
  for (const param of props.endpoint.queryParams ?? []) {
    queryValues[param.name] = ''
  }
  bodyText.value = props.endpoint.requestBodyExample
    ? JSON.stringify(props.endpoint.requestBodyExample, null, 2)
    : ''
  validationError.value = ''
}

function cancelRequest() {
  activeController?.abort()
  activeController = null
}

async function handleSendRequest() {
  if (!props.endpoint) return
  if (sending.value) {
    cancelRequest()
    return
  }

  const missingPath = findMissingPathParams(props.endpoint.path, pathValues)
  if (missingPath.length > 0) {
    validationError.value = `请先填写必填路径参数：${missingPath.join('、')}`
    return
  }

  if (hasBodyEditor.value) {
    const trimmedBody = bodyText.value.trim()
    if (!trimmedBody && !props.endpoint.requestBodyOptional) {
      validationError.value = '该接口需要 JSON 请求体，请填写或点击「恢复示例」'
      return
    }
    if (jsonBodyError.value) {
      validationError.value = jsonBodyError.value
      return
    }
  }

  if (requestIdInvalid.value) {
    validationError.value = '自定义 X-Request-Id 仅允许 1~64 位字母、数字、下划线、点或连字符'
    return
  }

  validationError.value = ''
  const controller = new AbortController()
  activeController = controller
  sending.value = true

  try {
    const resp = await sendOpenApiDebugRequest(
      {
        method: props.endpoint.method,
        pathTemplate: props.endpoint.path,
        baseUrl: props.baseUrl,
        apiKey: props.apiKey,
        pathParams: { ...pathValues },
        queryParams: { ...queryValues },
        requestId: customRequestId.value,
        bodyText: hasBodyEditor.value ? bodyText.value : undefined,
      },
      controller.signal,
    )
    if (activeController !== controller) return
    debugResponse.value = resp
    activeResponseTab.value = 'body'
  } finally {
    if (activeController === controller) {
      activeController = null
      sending.value = false
    }
  }
}

async function copyRequestId(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    message.success('已复制 X-Request-Id')
  } catch {
    message.error('复制失败')
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

function focusKeyInput() {
  void nextTick(() => {
    const input = keyInputWrapRef.value?.querySelector('input')
    input?.focus()
    input?.select()
  })
}

function setBodyText(json: string) {
  bodyText.value = json
  validationError.value = ''
}

defineExpose({
  focusKeyInput,
  setBodyText,
})
</script>

<template>
  <aside class="try-panel" aria-label="开放平台在线调试与代码示例">
    <div class="try-scroll">
      <!-- 1. OpenAPI Key 鉴权配置 -->
      <section class="panel-card auth-card">
        <div class="card-head">
          <div class="card-title">
            <KeyOutlined />
            <span>OpenAPI 密钥</span>
          </div>
          <div class="card-tools">
            <button
              v-if="trimmedKey"
              type="button"
              class="mini-btn"
              title="清空当前会话中的密钥"
              @click="apiKeyModel = ''"
            >
              <ClearOutlined />清空
            </button>
            <button
              type="button"
              class="mini-btn"
              :class="{ active: showAdvanced }"
              @click="showAdvanced = !showAdvanced"
            >
              <SettingOutlined />高级
            </button>
          </div>
        </div>

        <div ref="keyInputWrapRef">
          <a-input-password
            v-model:value="apiKeyModel"
            autocomplete="off"
            placeholder="粘贴你的 OpenAPI Key（vok_...）"
            allow-clear
          />
        </div>

        <div class="key-hint-row">
          <span v-if="!trimmedKey" class="hint-neutral">
            仅暂存于当前浏览器会话，关闭标签页自动清除；可在
            <router-link to="/profile?panel=openapi-keys" class="inline-link">密钥管理</router-link>
            获取。
          </span>
          <span v-else-if="keyFormatValid" class="hint-ok">
            <CheckCircleOutlined />密钥格式校验通过（68 位 vok_ 凭证）
          </span>
          <span v-else class="hint-warn">
            <ExclamationCircleOutlined />建议为 vok_ 开头的 68 位密钥（仍可发送以验证 401 响应）
          </span>
        </div>

        <div v-if="showAdvanced" class="advanced-fields">
          <div class="field-item">
            <label class="field-label" for="openapi-base-url">自定义 Base URL（选填）</label>
            <a-input
              id="openapi-base-url"
              v-model:value="baseUrlModel"
              size="small"
              allow-clear
              placeholder="留空走同源代理；例：https://api.verse.example.com"
            />
            <span class="field-sub">用于生成目标域名代码；留空时浏览器调试自动发往同源 <code>/openapi/v1/...</code>。</span>
          </div>

          <div class="field-item">
            <label class="field-label" for="openapi-request-id">自定义 X-Request-Id（选填）</label>
            <a-input
              id="openapi-request-id"
              v-model:value="customRequestId"
              size="small"
              allow-clear
              placeholder="例：req_debug_001（留空自动生成）"
            />
            <span v-if="requestIdInvalid" class="field-error">
              仅允许 1~64 位字母、数字、下划线、点或连字符
            </span>
          </div>
        </div>
      </section>

      <!-- 指南页引导卡 -->
      <section v-if="!endpoint" class="panel-card guide-prompt-card">
        <div class="guide-prompt-icon">
          <ThunderboltOutlined />
        </div>
        <h3>在线调试台已就绪</h3>
        <p>
          从左侧目录选择任意开放平台接口，即可在此填入参数直接发送真实请求，并一键复制 cURL、Java、Python、Node.js、Go 五种语言代码。
        </p>
        <a-button type="primary" block @click="emit('select-doc', 'get-current-identity')">
          试调「获取当前身份与密钥信息」
        </a-button>
      </section>

      <!-- 选中具体接口时的调试表单 + 代码生成 + 响应结果 -->
      <template v-else>
        <!-- 2. 参数调试区 -->
        <section class="panel-card">
          <div class="card-head">
            <div class="card-title">
              <ThunderboltOutlined />
              <span>在线调试</span>
            </div>
            <button type="button" class="mini-btn" @click="resetParams">
              <UndoOutlined />重置参数
            </button>
          </div>

          <div class="url-preview" :title="resolvedPreviewUrl">
            <span class="preview-method" :class="`m-${endpoint.method.toLowerCase()}`">
              {{ endpoint.method }}
            </span>
            <code class="preview-path">{{ resolvedPreviewUrl }}</code>
          </div>

          <!-- Path Parameters -->
          <div v-if="endpoint.pathParams?.length" class="param-group">
            <div class="group-title">路径参数（Path）</div>
            <div v-for="param in endpoint.pathParams" :key="param.name" class="field-item">
              <label class="field-label" :for="`path-${param.name}`">
                <code>{{ param.name }}</code>
                <span class="req-star">*</span>
                <span class="field-type-note">{{ param.type }}</span>
              </label>
              <a-input
                :id="`path-${param.name}`"
                :value="pathValues[param.name]"
                size="small"
                :placeholder="param.example ? `例：${param.example}` : `请输入 ${param.name}`"
                @update:value="(v: string) => handlePathInput(param.name, v)"
              />
            </div>
          </div>

          <!-- Query Parameters -->
          <div v-if="endpoint.queryParams?.length" class="param-group">
            <div class="group-title">查询参数（Query）</div>
            <div v-for="param in endpoint.queryParams" :key="param.name" class="field-item">
              <label class="field-label" :for="`query-${param.name}`">
                <code>{{ param.name }}</code>
                <span v-if="param.required" class="req-star">*</span>
                <span class="field-type-note">{{ param.type }}</span>
              </label>
              <a-select
                v-if="param.enumValues?.length"
                :id="`query-${param.name}`"
                :value="queryValues[param.name] || undefined"
                size="small"
                allow-clear
                style="width: 100%"
                :placeholder="param.defaultValue ? `默认：${param.defaultValue}` : '全部 / 不限'"
                @update:value="(v: string | undefined) => handleQueryInput(param.name, v)"
              >
                <a-select-option v-for="opt in param.enumValues" :key="opt" :value="opt">
                  {{ opt }}
                </a-select-option>
              </a-select>
              <a-input
                v-else
                :id="`query-${param.name}`"
                :value="queryValues[param.name]"
                size="small"
                allow-clear
                :placeholder="param.defaultValue ? `默认：${param.defaultValue}${param.example ? `（例：${param.example}）` : ''}` : (param.example ? `例：${param.example}` : '选填')"
                @update:value="(v: string) => handleQueryInput(param.name, v)"
              />
            </div>
          </div>

          <!-- Request Body Editor -->
          <div v-if="hasBodyEditor" class="param-group">
            <div class="group-head">
              <span class="group-title">请求体（JSON Body）</span>
              <div class="body-actions">
                <button type="button" class="mini-btn" @click="formatBodyJson">格式化</button>
                <button
                  v-if="endpoint.requestBodyExample"
                  type="button"
                  class="mini-btn"
                  @click="restoreExampleBody"
                >
                  恢复示例
                </button>
                <button type="button" class="mini-btn" @click="clearBody">清空</button>
              </div>
            </div>
            <textarea
              v-model="bodyText"
              class="json-editor"
              spellcheck="false"
              aria-label="JSON 请求体编辑框"
              placeholder='{ "key": "value" }'
            />
            <div v-if="jsonBodyError" class="field-error">{{ jsonBodyError }}</div>
          </div>

          <a-alert
            v-if="validationError"
            type="warning"
            show-icon
            :message="validationError"
            class="validation-alert"
          />

          <div class="send-bar">
            <a-button
              :type="sending ? 'default' : 'primary'"
              :danger="sending"
              block
              @click="handleSendRequest"
            >
              <template #icon>
                <StopOutlined v-if="sending" />
                <SendOutlined v-else />
              </template>
              {{ sending ? '取消请求' : '发送请求' }}
            </a-button>
          </div>
        </section>

        <!-- 3. 多语言请求代码实时生成 -->
        <section class="panel-card">
          <div class="card-head">
            <div class="card-title">
              <CodeOutlined />
              <span>请求代码示例</span>
            </div>
            <label class="mask-toggle">
              <input v-model="maskKeyInSnippet" type="checkbox" />
              <span>隐藏密钥</span>
            </label>
          </div>

          <div class="lang-tabs" role="tablist" aria-label="代码示例语言">
            <button
              v-for="lang in OPENAPI_CODE_LANGUAGES"
              :key="lang.id"
              type="button"
              role="tab"
              class="lang-tab"
              :class="{ active: activeLanguage === lang.id }"
              :aria-selected="activeLanguage === lang.id"
              @click="activeLanguage = lang.id"
            >
              {{ lang.label }}
            </button>
          </div>

          <DocsCodeBlock
            :code="generatedCode"
            :language="activeLanguageMeta.hljsLanguage"
            :title="`${activeLanguageMeta.label} · 随参数实时更新`"
            max-height="290px"
            compact
          />
        </section>

        <!-- 4. 调试响应结果 -->
        <section class="panel-card response-card">
          <div class="card-head">
            <div class="card-title">
              <span>响应结果</span>
            </div>
            <div v-if="debugResponse" class="resp-metrics">
              <span class="status-pill" :class="`tone-${responseStatusTone}`">
                {{ debugResponse.ok ? `HTTP ${debugResponse.status}` : (debugResponse.aborted ? '已取消' : '请求失败') }}
              </span>
              <span class="metric-chip">{{ debugResponse.durationMs }} ms</span>
              <span v-if="debugResponse.ok" class="metric-chip">{{ formatBytes(debugResponse.sizeBytes) }}</span>
            </div>
          </div>

          <div v-if="sending" class="resp-loading">
            <a-spin size="small" />
            <span>正在请求 {{ resolvedPreviewUrl }} …</span>
          </div>

          <div v-else-if="!debugResponse" class="resp-empty">
            填写 OpenAPI Key 与参数后点击「发送请求」，可在此实时查看真实 HTTP 状态码、限流配额与响应内容。
          </div>

          <template v-else>
            <a-alert
              v-if="debugResponse.errorMessage"
              type="error"
              show-icon
              :message="debugResponse.errorMessage"
              class="resp-error"
            />

            <div
              v-if="debugResponse.requestId || debugResponse.rateLimit.limit"
              class="resp-meta-strip"
            >
              <button
                v-if="debugResponse.requestId"
                type="button"
                class="req-id-chip"
                title="点击复制 X-Request-Id"
                @click="copyRequestId(debugResponse.requestId)"
              >
                <span>ID: {{ debugResponse.requestId }}</span>
                <CopyOutlined />
              </button>
              <span v-if="debugResponse.rateLimit.limit" class="rate-chip">
                限流剩余 {{ debugResponse.rateLimit.remaining ?? '—' }} / {{ debugResponse.rateLimit.limit }}
                <template v-if="debugResponse.rateLimit.reset">（{{ debugResponse.rateLimit.reset }}s 重置）</template>
              </span>
              <span v-if="debugResponse.rateLimit.retryAfter" class="rate-chip danger">
                Retry-After: {{ debugResponse.rateLimit.retryAfter }}s
              </span>
            </div>

            <template v-if="debugResponse.ok">
              <div class="resp-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  class="resp-tab"
                  :class="{ active: activeResponseTab === 'body' }"
                  :aria-selected="activeResponseTab === 'body'"
                  @click="activeResponseTab = 'body'"
                >
                  响应体
                </button>
                <button
                  type="button"
                  role="tab"
                  class="resp-tab"
                  :class="{ active: activeResponseTab === 'headers' }"
                  :aria-selected="activeResponseTab === 'headers'"
                  @click="activeResponseTab = 'headers'"
                >
                  响应头 ({{ debugResponse.headers.length }})
                </button>
              </div>

              <DocsCodeBlock
                v-if="activeResponseTab === 'body'"
                :code="debugResponse.formattedJson ?? (debugResponse.rawBody || '(空响应体)')"
                :language="debugResponse.formattedJson ? 'json' : 'text'"
                max-height="320px"
                compact
              />

              <div v-else class="headers-table-wrap">
                <table class="headers-table">
                  <tbody>
                    <tr v-for="hdr in debugResponse.headers" :key="hdr.name">
                      <td class="hdr-name">{{ hdr.name }}</td>
                      <td class="hdr-val">{{ hdr.value }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>
          </template>
        </section>
      </template>
    </div>
  </aside>
</template>

<style lang="scss" scoped>
.try-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: $color-bg-canvas;
  border-left: 1px solid $color-border;
  min-width: 0;
}

.try-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-card {
  padding: 14px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.card-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 600;
  color: $color-text-primary;
}

.card-tools,
.body-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid $color-border;
  border-radius: 6px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11.5px;
  cursor: pointer;

  &:hover,
  &.active {
    color: $color-primary;
    border-color: theme-alpha('link', 0.4);
    background: $color-primary-bg;
  }
}

.key-hint-row {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.5;
}

.hint-neutral {
  color: $color-text-secondary;
}

.hint-ok {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: $color-success;
}

.hint-warn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: $color-warning;
}

.inline-link {
  color: $color-primary;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.advanced-fields {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed $color-border;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.guide-prompt-card {
  text-align: center;
  padding: 24px 18px;

  h3 {
    margin: 10px 0 6px;
    font-size: 15px;
    font-weight: 600;
    color: $color-text-primary;
  }

  p {
    margin: 0 0 16px;
    font-size: 13px;
    line-height: 1.65;
    color: $color-text-secondary;
  }
}

.guide-prompt-icon {
  width: 40px;
  height: 40px;
  margin: 0 auto;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: $color-primary-bg;
  color: $color-primary;
  font-size: 18px;
}

.url-preview {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  margin-bottom: 12px;
  min-width: 0;
}

.preview-method {
  padding: 1px 6px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 700;
  flex-shrink: 0;

  &.m-get { background: var(--verse-success-bg); color: $color-success; }
  &.m-post { background: $color-primary-bg; color: $color-primary; }
  &.m-put { background: var(--verse-warning-bg); color: $color-warning; }
  &.m-patch { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
  &.m-delete { background: var(--verse-danger-bg); color: $color-danger; }
}

.preview-path {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.param-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.group-title {
  font-size: 11.5px;
  font-weight: 600;
  color: $color-text-tertiary;
  letter-spacing: 0.3px;
}

.field-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: $color-text-primary;

  code {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-weight: 600;
  }
}

.req-star {
  color: $color-danger;
  font-weight: 700;
}

.field-type-note {
  margin-left: auto;
  font-size: 11px;
  color: $color-text-tertiary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.field-sub {
  font-size: 11.5px;
  color: $color-text-tertiary;
  line-height: 1.45;
}

.field-error {
  font-size: 12px;
  color: $color-danger;
}

// 遵循用户长期 UI 偏好：多行编辑框固定高度、禁止拖拽调整高度、超出内部滚动
.json-editor {
  width: 100%;
  height: 180px;
  resize: none;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid $color-border-input;
  border-radius: $radius-input;
  background: var(--verse-adaptive-code-bg, $color-bg-secondary);
  color: $color-text-primary;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  outline: none;

  &:focus {
    border-color: $color-primary;
    background: $color-bg;
    box-shadow: 0 0 0 2px theme-alpha('link', 0.14);
  }
}

.validation-alert {
  margin-bottom: 10px;
}

.send-bar {
  margin-top: 4px;
}

.mask-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: $color-text-secondary;
  cursor: pointer;
  user-select: none;

  input {
    accent-color: $color-primary-solid;
  }
}

.lang-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  margin-bottom: 10px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
}

.lang-tab {
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;

  &:hover {
    color: $color-text-primary;
  }

  &.active {
    background: $color-bg;
    color: $color-primary;
    font-weight: 600;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
}

.resp-metrics {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.status-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
  font-weight: 700;

  &.tone-success { background: var(--verse-success-bg); color: $color-success; }
  &.tone-warning { background: var(--verse-warning-bg); color: $color-warning; }
  &.tone-purple { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
  &.tone-error { background: var(--verse-danger-bg); color: $color-danger; }
}

.metric-chip {
  font-size: 11.5px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  color: $color-text-secondary;
}

.resp-loading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 8px;
  font-size: 12.5px;
  color: $color-text-secondary;
}

.resp-empty {
  padding: 18px 8px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $color-text-tertiary;
  text-align: center;
}

.resp-error {
  margin-bottom: 10px;
}

.resp-meta-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.req-id-chip,
.rate-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: $color-text-secondary;
}

.req-id-chip {
  cursor: pointer;

  &:hover {
    color: $color-primary;
    border-color: theme-alpha('link', 0.4);
  }
}

.rate-chip.danger {
  color: $color-danger;
  background: var(--verse-danger-bg);
  border-color: theme-alpha('danger', 0.35);
}

.resp-tabs {
  display: flex;
  gap: 12px;
  margin-bottom: 8px;
  border-bottom: 1px solid $color-border;
}

.resp-tab {
  padding: 5px 2px 7px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;

  &.active {
    color: $color-primary;
    border-bottom-color: $color-primary;
  }
}

.headers-table-wrap {
  max-height: 260px;
  overflow: auto;
  border: 1px solid $color-border;
  border-radius: 6px;
}

.headers-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;

  td {
    padding: 6px 8px;
    border-bottom: 1px solid $color-border;
    vertical-align: top;
    word-break: break-all;
  }

  tr:last-child td {
    border-bottom: 0;
  }
}

.hdr-name {
  color: $color-primary;
  white-space: nowrap;
  width: 42%;
}

.hdr-val {
  color: $color-text-secondary;
}
</style>
