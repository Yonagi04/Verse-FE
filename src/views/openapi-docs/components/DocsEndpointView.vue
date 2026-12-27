<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckOutlined,
  CopyOutlined,
  InfoCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue'
import { TENANT_SCOPE_MODE_META } from '@/data/openapiDocs'
import { useOpenApiDocsCatalog } from '@/composables/useOpenApiDocsCatalog'
import { methodSupportsBody } from '@/api/openapiDebugger'
import type { OpenApiEndpointDoc } from '@/types/openapiDocs'
import DocsCodeBlock from './DocsCodeBlock.vue'
import DocsSchemaTree from './DocsSchemaTree.vue'

const props = defineProps<{
  endpoint: OpenApiEndpointDoc
}>()

const emit = defineEmits<{
  (e: 'select-doc', docId: string): void
  (e: 'fill-request-body', jsonText: string): void
}>()

const { endpoints, rateLimits, findCategory } = useOpenApiDocsCatalog()
const pathCopied = ref(false)
const activeVariantKey = ref('')

watch(
  () => props.endpoint.id,
  () => {
    activeVariantKey.value = props.endpoint.responseVariants?.[0]?.key ?? ''
    pathCopied.value = false
  },
  { immediate: true },
)

const category = computed(() => findCategory(props.endpoint.categoryId))
const tenantScopeMeta = computed(() => TENANT_SCOPE_MODE_META[props.endpoint.tenantScope])
const isWriteEndpoint = computed(() => methodSupportsBody(props.endpoint.method) || props.endpoint.method === 'DELETE')

const activeVariant = computed(() => {
  const variants = props.endpoint.responseVariants
  if (!variants?.length) return null
  return variants.find((v) => v.key === activeVariantKey.value) ?? variants[0] ?? null
})

const requestExampleJson = computed(() => {
  if (!props.endpoint.requestBodyExample) return ''
  return JSON.stringify(props.endpoint.requestBodyExample, null, 2)
})

const responseEnvelopeExampleJson = computed(() => {
  const data = activeVariant.value ? activeVariant.value.exampleData : props.endpoint.responseExampleData
  return JSON.stringify(
    {
      code: '0',
      message: null,
      data: data ?? null,
      requestId: 'req_a1b2c3d4e5f6789012345678',
    },
    null,
    2,
  )
})

const responseKindLabel = computed(() => {
  switch (props.endpoint.responseDataKind) {
    case 'array':
      return 'JSON 数组（array）'
    case 'page':
      return '标准分页对象（OpenApiPageRespDTO）'
    case 'cursor-page':
      return '游标分页对象（OpenApiCursorPageRespDTO）'
    case 'polymorphic':
      return '按角色多态响应（FULL / SUMMARY）'
    default:
      return 'JSON 对象（object）'
  }
})

const adjacentEndpoints = computed(() => {
  const list = endpoints.value
  const currentIdx = list.findIndex((item) => item.id === props.endpoint.id)
  return {
    prev: currentIdx > 0 ? list[currentIdx - 1] : null,
    next: currentIdx >= 0 && currentIdx < list.length - 1
      ? list[currentIdx + 1]
      : null,
  }
})

async function copyEndpointPath() {
  try {
    await navigator.clipboard.writeText(`${props.endpoint.method} ${props.endpoint.path}`)
    pathCopied.value = true
    message.success('已复制请求路径')
    setTimeout(() => {
      pathCopied.value = false
    }, 1600)
  } catch {
    message.error('复制失败，请手动复制')
  }
}

function handleFillBody() {
  if (!requestExampleJson.value) return
  emit('fill-request-body', requestExampleJson.value)
  message.success('已将示例 JSON 填入右侧调试台')
}

function httpStatusClass(status: number): string {
  if (status >= 500) return 's-5xx'
  if (status === 429) return 's-429'
  if (status >= 400) return 's-4xx'
  return 's-2xx'
}
</script>

<template>
  <article class="endpoint-doc">
    <header class="doc-header">
      <div class="doc-breadcrumb">
        <span>{{ category?.name || '开放平台' }}</span>
        <span class="sep">/</span>
        <span class="index-tag">接口 #{{ endpoint.index }}</span>
      </div>
      <h1>{{ endpoint.title }}</h1>
      <p class="doc-summary">{{ endpoint.summary }}</p>

      <div class="endpoint-url-bar">
        <span class="method-badge" :class="`m-${endpoint.method.toLowerCase()}`">
          {{ endpoint.method }}
        </span>
        <code class="endpoint-path">{{ endpoint.path }}</code>
        <button
          type="button"
          class="copy-path-btn"
          aria-label="复制接口路径"
          @click="copyEndpointPath"
        >
          <CheckOutlined v-if="pathCopied" />
          <CopyOutlined v-else />
          <span>{{ pathCopied ? '已复制' : '复制路径' }}</span>
        </button>
      </div>

      <div class="meta-grid">
        <div class="meta-item">
          <span class="meta-label">所需 Scope</span>
          <code class="meta-code">{{ endpoint.scope }}</code>
        </div>
        <div class="meta-item">
          <span class="meta-label">租户作用域</span>
          <span class="meta-val">{{ tenantScopeMeta.label }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">角色与可见性</span>
          <span class="meta-val">{{ endpoint.roleRequirement }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">成功状态 / 限流桶</span>
          <span class="meta-val">
            HTTP {{ endpoint.successStatus }} · {{ isWriteEndpoint ? `写桶 ${rateLimits.writeRpm}/${rateLimits.windowSeconds}s` : `读桶 ${rateLimits.readRpm}/${rateLimits.windowSeconds}s` }}
          </span>
        </div>
        <div v-if="endpoint.planRequirement" class="meta-item full-span">
          <span class="meta-label">套餐要求</span>
          <span class="meta-val highlight">{{ endpoint.planRequirement }}</span>
        </div>
      </div>

      <div v-if="endpoint.notes?.length || endpoint.specialHeaders?.length" class="callout-box">
        <div class="callout-title">
          <InfoCircleOutlined />业务约束与安全说明
        </div>
        <ul class="callout-list">
          <li v-for="(note, idx) in endpoint.notes" :key="idx">{{ note }}</li>
          <li v-if="endpoint.specialHeaders?.length">
            特殊响应头：
            <code v-for="hdr in endpoint.specialHeaders" :key="hdr" class="hdr-chip">{{ hdr }}</code>
          </li>
        </ul>
      </div>
    </header>

    <!-- 请求头 -->
    <section class="doc-section">
      <h2>请求头（Headers）</h2>
      <div class="table-wrap">
        <table class="param-table">
          <thead>
            <tr>
              <th>Header</th>
              <th>必填</th>
              <th>示例值</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code class="param-name">Authorization</code></td>
              <td><span class="req-badge yes">必填</span></td>
              <td><code>Bearer vok_...</code></td>
              <td>OpenAPI 密钥（需包含 <code>{{ endpoint.scope }}</code> 权限）</td>
            </tr>
            <tr v-if="endpoint.requestBodyFields?.length">
              <td><code class="param-name">Content-Type</code></td>
              <td>
                <span class="req-badge" :class="endpoint.requestBodyOptional ? 'no' : 'yes'">
                  {{ endpoint.requestBodyOptional ? '按需' : '必填' }}
                </span>
              </td>
              <td><code>application/json</code></td>
              <td>携带 JSON 请求体时必须声明为 <code>application/json</code></td>
            </tr>
            <tr>
              <td><code class="param-name">X-Request-Id</code></td>
              <td><span class="req-badge no">可选</span></td>
              <td><code>req_trace_001</code></td>
              <td>自定义全链路追踪 ID（<code>^[A-Za-z0-9_.-]{1,64}$</code>），省略自动生成</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 路径参数 -->
    <section v-if="endpoint.pathParams?.length" class="doc-section">
      <h2>路径参数（Path Parameters）</h2>
      <div class="table-wrap">
        <table class="param-table">
          <thead>
            <tr>
              <th>参数名</th>
              <th>类型</th>
              <th>必填</th>
              <th>说明与约束</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="param in endpoint.pathParams" :key="param.name">
              <td><code class="param-name">{{ param.name }}</code></td>
              <td><span class="type-pill">{{ param.type }}</span></td>
              <td><span class="req-badge yes">必填</span></td>
              <td>
                <div>{{ param.description }}</div>
                <div v-if="param.constraints" class="param-constraint">约束：{{ param.constraints }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 查询参数 -->
    <section v-if="endpoint.queryParams?.length" class="doc-section">
      <h2>查询参数（Query Parameters）</h2>
      <div class="table-wrap">
        <table class="param-table">
          <thead>
            <tr>
              <th>参数名</th>
              <th>类型</th>
              <th>必填</th>
              <th>默认值</th>
              <th>说明与约束</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="param in endpoint.queryParams" :key="param.name">
              <td><code class="param-name">{{ param.name }}</code></td>
              <td><span class="type-pill">{{ param.type }}</span></td>
              <td>
                <span class="req-badge" :class="param.required ? 'yes' : 'no'">
                  {{ param.required ? '必填' : '可选' }}
                </span>
              </td>
              <td><code>{{ param.defaultValue ?? '—' }}</code></td>
              <td>
                <div>{{ param.description }}</div>
                <div v-if="param.enumValues?.length" class="param-constraint">
                  枚举：{{ param.enumValues.join(' | ') }}
                </div>
                <div v-if="param.constraints" class="param-constraint">
                  约束：{{ param.constraints }}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 请求体 -->
    <section v-if="endpoint.requestBodyFields?.length" class="doc-section">
      <div class="section-head">
        <h2>
          请求体（Request Body · JSON）
          <span v-if="endpoint.requestBodyOptional" class="optional-note">可省略</span>
        </h2>
      </div>
      <p v-if="endpoint.requestBodyDescription" class="section-desc">
        {{ endpoint.requestBodyDescription }}
      </p>
      <DocsSchemaTree :fields="endpoint.requestBodyFields" mode="request" />

      <div v-if="requestExampleJson" class="example-wrap">
        <DocsCodeBlock :code="requestExampleJson" language="json" title="请求体示例（application/json）">
          <template #actions>
            <button type="button" class="fill-btn" @click="handleFillBody">
              <ThunderboltOutlined />填入调试台
            </button>
          </template>
        </DocsCodeBlock>
      </div>
    </section>

    <!-- 响应结构 -->
    <section class="doc-section">
      <div class="section-head">
        <h2>响应结构（HTTP {{ endpoint.successStatus }} · Result&lt;data&gt;）</h2>
        <span class="kind-pill">{{ responseKindLabel }}</span>
      </div>
      <p class="section-desc">
        外层统一包装为 <code>{ code: "0", message: null, data, requestId }</code>，下方展示 <code>data</code> 载荷字段定义：
      </p>

      <div v-if="endpoint.responseVariants?.length" class="variant-switcher">
        <a-radio-group v-model:value="activeVariantKey" size="small">
          <a-radio-button
            v-for="variant in endpoint.responseVariants"
            :key="variant.key"
            :value="variant.key"
          >
            {{ variant.label }}
          </a-radio-button>
        </a-radio-group>
        <p v-if="activeVariant?.description" class="variant-desc">{{ activeVariant.description }}</p>
      </div>

      <DocsSchemaTree
        v-if="activeVariant ? activeVariant.fields.length : endpoint.responseFields?.length"
        :fields="activeVariant ? activeVariant.fields : (endpoint.responseFields ?? [])"
        mode="response"
      />

      <div class="example-wrap">
        <DocsCodeBlock
          :code="responseEnvelopeExampleJson"
          language="json"
          :title="`响应示例（HTTP ${endpoint.successStatus}）`"
          max-height="420px"
        />
      </div>
    </section>

    <!-- 常见错误码 -->
    <section class="doc-section">
      <div class="section-head">
        <h2>常见错误码</h2>
        <button type="button" class="text-link" @click="emit('select-doc', 'guide-errors')">
          查看完整错误码字典
        </button>
      </div>
      <div class="table-wrap">
        <table class="param-table">
          <thead>
            <tr>
              <th>HTTP</th>
              <th>错误码</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="err in endpoint.errors || []" :key="`${err.httpStatus}-${err.code}`">
              <td><span class="http-badge" :class="httpStatusClass(err.httpStatus)">{{ err.httpStatus }}</span></td>
              <td><code class="param-name">{{ err.code }}</code></td>
              <td>{{ err.description }}</td>
            </tr>
            <tr>
              <td><span class="http-badge s-4xx">401</span></td>
              <td><code class="param-name">A002300 / A002301 / A002302</code></td>
              <td>缺少 OpenAPI 密钥、密钥无效/已吊销或已过期</td>
            </tr>
            <tr>
              <td><span class="http-badge s-4xx">403</span></td>
              <td><code class="param-name">A002308 / A002309</code></td>
              <td>缺少所需 Scope（<code>{{ endpoint.scope }}</code>）或租户白名单未命中</td>
            </tr>
            <tr>
              <td><span class="http-badge s-429">429</span></td>
              <td><code class="param-name">A002303</code></td>
              <td>单密钥触发{{ isWriteEndpoint ? '写' : '读' }}分桶限流，请依据 <code>Retry-After</code> 退避重试</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 上下篇跳转 -->
    <footer class="doc-pager">
      <button
        v-if="adjacentEndpoints.prev"
        type="button"
        class="pager-card"
        @click="emit('select-doc', adjacentEndpoints.prev.id)"
      >
        <span class="pager-dir"><ArrowLeftOutlined /> 上一个接口</span>
        <strong>{{ adjacentEndpoints.prev.title }}</strong>
      </button>
      <div v-else />

      <button
        v-if="adjacentEndpoints.next"
        type="button"
        class="pager-card align-right"
        @click="emit('select-doc', adjacentEndpoints.next.id)"
      >
        <span class="pager-dir">下一个接口 <ArrowRightOutlined /></span>
        <strong>{{ adjacentEndpoints.next.title }}</strong>
      </button>
    </footer>
  </article>
</template>

<style lang="scss" scoped>
.endpoint-doc {
  max-width: 880px;
  margin: 0 auto;
  padding: 24px 28px 56px;
  color: $color-text-primary;
}

.doc-header {
  padding-bottom: 22px;
  margin-bottom: 24px;
  border-bottom: 1px solid $color-border;

  h1 {
    margin: 6px 0 8px;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.3;
  }
}

.doc-breadcrumb {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: $color-text-tertiary;

  .sep {
    opacity: 0.6;
  }

  .index-tag {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    color: $color-text-secondary;
  }
}

.doc-summary {
  margin: 0 0 16px;
  font-size: 14px;
  line-height: 1.7;
  color: $color-text-secondary;
}

.endpoint-url-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  margin-bottom: 14px;
}

.method-badge {
  padding: 3px 9px;
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;

  &.m-get { background: var(--verse-success-bg); color: $color-success; }
  &.m-post { background: $color-primary-bg; color: $color-primary; }
  &.m-put { background: var(--verse-warning-bg); color: $color-warning; }
  &.m-patch { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
  &.m-delete { background: var(--verse-danger-bg); color: $color-danger; }
}

.endpoint-path {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13.5px;
  font-weight: 600;
  color: $color-text-primary;
  overflow-wrap: anywhere;
}

.copy-path-btn,
.fill-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border: 1px solid $color-border;
  border-radius: 6px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11.5px;
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.15s, border-color 0.15s, background 0.15s;

  &:hover {
    color: $color-primary;
    border-color: theme-alpha('link', 0.45);
    background: $color-primary-bg;
  }
}

.fill-btn {
  height: 24px;
  color: $color-primary;
  background: $color-primary-bg;
  border-color: theme-alpha('link', 0.3);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;

  &.full-span {
    grid-column: 1 / -1;
  }
}

.meta-label {
  font-size: 11.5px;
  color: $color-text-tertiary;
}

.meta-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  color: $color-primary;
}

.meta-val {
  font-size: 13px;
  color: $color-text-primary;
  font-weight: 500;

  &.highlight {
    color: $color-warning;
  }
}

.callout-box {
  padding: 12px 14px;
  border: 1px solid theme-alpha('link', 0.25);
  border-radius: $radius-input;
  background: $color-primary-bg;
}

.callout-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: $color-primary;
  margin-bottom: 6px;
}

.callout-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $color-text-secondary;
}

.hdr-chip {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  background: $color-bg;
  border: 1px solid $color-border;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
  color: $color-text-primary;
}

.doc-section {
  margin-bottom: 28px;

  h2 {
    margin: 0 0 10px;
    font-size: 16px;
    font-weight: 600;
    color: $color-text-primary;
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;

  h2 {
    margin: 0;
  }
}

.optional-note,
.kind-pill {
  padding: 2px 8px;
  border-radius: 999px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  font-size: 11.5px;
  font-weight: 500;
  color: $color-text-secondary;
}

.section-desc {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: $color-text-secondary;

  code {
    padding: 1px 5px;
    border-radius: 4px;
    background: $color-bg-secondary;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 12px;
  }
}

.variant-switcher {
  margin-bottom: 12px;
}

.variant-desc {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: $color-text-secondary;
}

.table-wrap {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  overflow-x: auto;
}

.param-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;

  th,
  td {
    padding: 10px 12px;
    border-bottom: 1px solid $color-border;
    text-align: left;
    vertical-align: top;
    line-height: 1.55;
  }

  th {
    background: $color-bg-secondary;
    font-size: 12px;
    font-weight: 600;
    color: $color-text-secondary;
    white-space: nowrap;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  td {
    color: $color-text-secondary;

    code {
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 12px;
    }
  }
}

.param-name {
  font-weight: 600;
  color: $color-text-primary;
  white-space: nowrap;
}

.type-pill {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  color: $color-primary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
  white-space: nowrap;
}

.req-badge {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;

  &.yes {
    background: var(--verse-danger-bg);
    color: $color-danger;
  }

  &.no {
    background: $color-bg-secondary;
    color: $color-text-tertiary;
  }
}

.param-constraint {
  margin-top: 4px;
  font-size: 12px;
  color: $color-text-tertiary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.example-wrap {
  margin-top: 12px;
}

.text-link {
  border: 0;
  background: transparent;
  padding: 0;
  color: $color-primary;
  font-size: 12.5px;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.http-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
  font-weight: 700;

  &.s-2xx { background: var(--verse-success-bg); color: $color-success; }
  &.s-4xx { background: var(--verse-warning-bg); color: $color-warning; }
  &.s-429 { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
  &.s-5xx { background: var(--verse-danger-bg); color: $color-danger; }
}

.doc-pager {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid $color-border;
}

.pager-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;

  &:hover {
    border-color: theme-alpha('link', 0.45);
    background: $color-primary-bg;
  }

  &.align-right {
    text-align: right;
    align-items: flex-end;
  }

  strong {
    font-size: 13.5px;
    color: $color-text-primary;
  }
}

.pager-dir {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: $color-text-tertiary;
}

@media (max-width: 720px) {
  .endpoint-doc {
    padding: 18px 16px 40px;
  }

  .meta-grid,
  .doc-pager {
    grid-template-columns: 1fr;
  }
}
</style>
