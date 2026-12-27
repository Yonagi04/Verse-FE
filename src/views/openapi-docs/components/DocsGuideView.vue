<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ApiOutlined,
  ArrowRightOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue'
import { TENANT_SCOPE_MODE_META } from '@/data/openapiDocs'
import { useOpenApiDocsCatalog } from '@/composables/useOpenApiDocsCatalog'
import { FALLBACK_OPENAPI_SCOPE_CATALOG } from '@/types/openapiKey'
import type { OpenApiGuideId } from '@/types/openapiDocs'
import DocsCodeBlock from './DocsCodeBlock.vue'

defineProps<{
  guideId: OpenApiGuideId
}>()

const emit = defineEmits<{
  (e: 'select-doc', docId: string): void
}>()

const { categories, endpoints, scopes, rateLimits, errors } = useOpenApiDocsCatalog()
const scopeTypeFilter = ref<'ALL' | 'READ' | 'WRITE'>('ALL')
const errorDomainFilter = ref<string>('ALL')
const errorKeyword = ref('')

const filteredScopes = computed(() => {
  const list = scopes.value
  if (scopeTypeFilter.value === 'READ') return list.filter((s) => !s.write)
  if (scopeTypeFilter.value === 'WRITE') return list.filter((s) => s.write)
  return list
})

const readScopeCount = computed(() => scopes.value.filter((s) => !s.write).length)
const writeScopeCount = computed(() => scopes.value.filter((s) => s.write).length)

const errorDomains = computed(() => {
  const seen = new Set<string>()
  for (const item of errors.value) {
    seen.add(item.domain)
  }
  return ['ALL', ...seen]
})

const filteredErrors = computed(() => {
  const kw = errorKeyword.value.trim().toLowerCase()
  return errors.value.filter((item) => {
    if (errorDomainFilter.value !== 'ALL' && item.domain !== errorDomainFilter.value) {
      return false
    }
    if (!kw) return true
    return (
      item.code.toLowerCase().includes(kw) ||
      String(item.httpStatus).includes(kw) ||
      item.description.toLowerCase().includes(kw) ||
      item.domain.toLowerCase().includes(kw)
    )
  })
})

const tenantScopeModes = Object.values(TENANT_SCOPE_MODE_META)

const quickStartCurl = `curl -X GET 'https://api.verse.example.com/openapi/v1/users/me' \\
  -H 'Authorization: Bearer vok_<64位十六进制密钥>' \\
  -H 'Accept: application/json' \\
  -H 'X-Request-Id: req_custom_trace_001'`

const resultEnvelopeExample = `{
  "code": "0",
  "message": null,
  "data": {
    "user": { "userId": "10001", "username": "alice" },
    "apiKey": { "openApiKeyId": "9001", "status": "ACTIVE" }
  },
  "requestId": "req_a1b2c3d4e5f6789012345678"
}`

const errorEnvelopeExample = `{
  "code": "A002308",
  "message": "当前 OpenAPI 密钥缺少访问该接口所需的权限 Scope",
  "data": null,
  "requestId": "req_a1b2c3d4e5f6789012345678"
}`

const pageEnvelopeExample = `{
  "page": 1,
  "size": 20,
  "total": 42,
  "totalPages": 3,
  "items": [ ... ]
}`

const cursorEnvelopeExample = `{
  "items": [ ... ],
  "nextCursor": "eyJvY2N1cnJlZEF0IjoiMjAyNi0xMi0yNlQxNDoyMjoxMCswODowMCIsImlkIjo4MTAyOTN9",
  "hasMore": true
}`

function statusClass(status: number): string {
  if (status >= 500) return 's-5xx'
  if (status === 429) return 's-429'
  if (status >= 400) return 's-4xx'
  return 's-2xx'
}
</script>

<template>
  <article class="guide-article">
    <!-- ========== 1. 快速开始与鉴权协议 ========== -->
    <template v-if="guideId === 'guide-quickstart'">
      <header class="guide-hero">
        <div class="eyebrow">VERSE OPENAPI v1</div>
        <h1>Verse 开放平台接入指南</h1>
        <p class="lead">
          Verse 开放平台（<code>/openapi/v1/**</code>）面向自动化运维、FinOps 成本治理、OA/HR 成员同步与外部观测系统提供无状态 RESTful 接口，目前已覆盖
          <strong>{{ categories.length }} 大领域共 {{ endpoints.length }} 个端点</strong>。
        </p>
        <div class="hero-actions">
          <a-button type="primary" @click="emit('select-doc', 'get-current-identity')">
            <ThunderboltOutlined />立即试调 GET /openapi/v1/users/me
          </a-button>
          <a-button @click="emit('select-doc', 'guide-scopes')">
            <SafetyCertificateOutlined />查看 14 项权限 Scope
          </a-button>
        </div>
      </header>

      <section class="guide-section">
        <h2>1. 认证方式与密钥格式</h2>
        <p>
          所有开放平台请求均须在 HTTP 请求头中携带 Bearer OpenAPI 密钥，且<strong>不依赖也不修改</strong> Web 控制台的当前活跃租户上下文：
        </p>
        <div class="info-grid">
          <div class="info-card">
            <div class="info-label">请求头格式</div>
            <div class="info-value mono">Authorization: Bearer vok_...</div>
            <p class="info-desc">密钥前缀固定为 <code>vok_</code>，后接 64 位小写十六进制字符（正则 <code>^vok_[0-9a-f]{64}$</code>，总长 68 位）。</p>
          </div>
          <div class="info-card">
            <div class="info-label">凭证严格隔离</div>
            <div class="info-value">不可与 JWT 或 sk_ 混用</div>
            <p class="info-desc">传入控制台 JWT 或推理 API Key（<code>sk_...</code>）将被鉴权过滤器在查库前直接拒绝（<code>401 A002301</code>）。</p>
          </div>
          <div class="info-card">
            <div class="info-label">链路追踪头</div>
            <div class="info-value mono">X-Request-Id（可选）</div>
            <p class="info-desc">若传入合法值（<code>^[A-Za-z0-9_.-]{1,64}$</code>）将原样回传，否则服务端自动生成 <code>req_&lt;24位十六进制&gt;</code>。</p>
          </div>
        </div>
        <DocsCodeBlock :code="quickStartCurl" language="bash" title="最小连通性自检请求（cURL）" />
      </section>

      <section class="guide-section">
        <h2>2. 统一响应信封与数据类型约定</h2>
        <p>
          开放平台严格返回真实 HTTP 状态码（<code>200</code> / <code>201</code> / <code>400</code> / <code>401</code> / <code>403</code> / <code>404</code> / <code>409</code> / <code>429</code> / <code>5xx</code>），并统一包裹在 <code>Result&lt;T&gt;</code> JSON 信封中：
        </p>
        <div class="two-col">
          <DocsCodeBlock :code="resultEnvelopeExample" language="json" title="成功响应示例（HTTP 200 / 201）" />
          <DocsCodeBlock :code="errorEnvelopeExample" language="json" title="错误响应示例（HTTP 403）" />
        </div>
        <ul class="bullet-list">
          <li><strong>大整数 ID 字符串化</strong>：全部雪花业务 ID（<code>tenantId</code>、<code>userId</code>、<code>serviceId</code>、<code>apiKeyId</code> 等）在 JSON 响应中统一以 <code>string</code> 返回，避免 JavaScript 53 位精度丢失。</li>
          <li><strong>统一时间戳格式</strong>：所有时间字段统一归一化为上海时区秒级 ISO-8601：<code>yyyy-MM-dd'T'HH:mm:ss+08:00</code>。</li>
          <li><strong>金额精度约定</strong>：预算限额、消耗与费用预警均以整数「分」的字符串形式传输（如 <code>"500000"</code> 表示 ¥5,000.00），禁止使用浮点数或 JSON 数字提交预算限额。</li>
        </ul>
      </section>

      <section class="guide-section">
        <h2>3. 标准分页与游标分页</h2>
        <p>列表型接口主要使用页码分页（<code>page &gt;= 1</code>，常规 <code>1 &lt;= size &lt;= 100</code>，账单订单上限 <code>50</code>）；租户操作动态流使用游标分页（<code>1 &lt;= limit &lt;= 50</code>）：</p>
        <div class="two-col">
          <DocsCodeBlock :code="pageEnvelopeExample" language="json" title="OpenApiPageRespDTO<T>" />
          <DocsCodeBlock :code="cursorEnvelopeExample" language="json" title="OpenApiCursorPageRespDTO<T>" />
        </div>
      </section>

      <section class="guide-section">
        <h2>4. 开放能力分类速览</h2>
        <div class="category-grid">
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            class="cat-card"
            @click="cat.endpoints[0] && emit('select-doc', cat.endpoints[0].id)"
          >
            <div class="cat-card-head">
              <strong>{{ cat.name }}</strong>
              <span class="cat-badge">{{ cat.endpoints.length }} 个接口</span>
            </div>
            <p>{{ cat.description }}</p>
            <span class="cat-link">
              查看首个接口 <ArrowRightOutlined />
            </span>
          </button>
        </div>
      </section>
    </template>

    <!-- ========== 2. 权限 Scope 与租户作用域 ========== -->
    <template v-else-if="guideId === 'guide-scopes'">
      <header class="guide-hero">
        <div class="eyebrow">AUTHORIZATION</div>
        <h1>权限 Scope 与租户作用域</h1>
        <p class="lead">
          每个 OpenAPI 端点均采用 Fail-Closed 细粒度授权策略，同时校验 <strong>功能权限 Scope</strong>、<strong>密钥租户白名单</strong> 与 <strong>用户目标租户角色</strong> 三层防线。
        </p>
      </header>

      <section class="guide-section">
        <div class="section-toolbar">
          <h2>1. 全部 {{ scopes.length }} 项标准 Scope</h2>
          <a-radio-group v-model:value="scopeTypeFilter" size="small">
            <a-radio-button value="ALL">全部 ({{ scopes.length }})</a-radio-button>
            <a-radio-button value="READ">仅只读 ({{ readScopeCount }})</a-radio-button>
            <a-radio-button value="WRITE">仅写操作 ({{ writeScopeCount }})</a-radio-button>
          </a-radio-group>
        </div>

        <div class="table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>Scope 编码</th>
                <th>类型</th>
                <th>中文名称</th>
                <th>授权范围说明</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="scope in filteredScopes" :key="scope.code">
                <td><code class="mono-primary">{{ scope.code }}</code></td>
                <td>
                  <span class="rw-pill" :class="scope.write ? 'write' : 'read'">
                    {{ scope.write ? '写操作' : '只读' }}
                  </span>
                </td>
                <td><strong>{{ scope.label }}</strong></td>
                <td>{{ scope.description }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="guide-section">
        <h2>2. 推荐场景预设模板</h2>
        <p>在「个人中心 → OpenAPI 密钥」创建密钥时可直接一键勾选以下推荐组合：</p>
        <div class="preset-grid">
          <div v-for="preset in FALLBACK_OPENAPI_SCOPE_CATALOG.presets" :key="preset.code" class="preset-box">
            <strong>{{ preset.label }}</strong>
            <p>{{ preset.description }}</p>
            <div class="preset-tags">
              <code v-for="code in preset.scopes" :key="code" class="scope-chip">{{ code }}</code>
            </div>
          </div>
        </div>
      </section>

      <section class="guide-section">
        <h2>3. 五种租户作用域裁决模式</h2>
        <p>当 OpenAPI Key 配置了 <code>allowedTenantIds</code> 租户白名单（最多 20 个租户）时，不同类型端点的放行规则如下：</p>
        <div class="table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>裁决模式</th>
                <th>适用场景</th>
                <th>配置租户白名单时的行为</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in tenantScopeModes" :key="item.mode">
                <td><code class="mono-primary">{{ item.mode }}</code></td>
                <td>{{ item.summary }}</td>
                <td>{{ item.behaviorWithAllowlist }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- ========== 3. 限流策略与错误码总览 ========== -->
    <template v-else>
      <header class="guide-hero">
        <div class="eyebrow">RATE LIMIT &amp; ERRORS</div>
        <h1>限流策略与错误码总览</h1>
        <p class="lead">
          所有开放平台请求均执行单 OpenAPI Key 读写分桶固定窗口 Redis Lua 限流，并在每个响应中输出标准限流头与全链路 <code>X-Request-Id</code>。
        </p>
      </header>

      <section class="guide-section">
        <h2>1. 读写分桶限流规则与响应头</h2>
        <div class="info-grid">
          <div class="info-card">
            <div class="info-label">读请求分桶（GET / HEAD / OPTIONS）</div>
            <div class="info-value">{{ rateLimits.readRpm }} 次 / {{ rateLimits.windowSeconds }} 秒</div>
            <p class="info-desc">单 OpenAPI Key 独立计数，固定 {{ rateLimits.windowSeconds }} 秒窗口。</p>
          </div>
          <div class="info-card">
            <div class="info-label">写请求分桶（POST / PUT / PATCH / DELETE）</div>
            <div class="info-value">{{ rateLimits.writeRpm }} 次 / {{ rateLimits.windowSeconds }} 秒</div>
            <p class="info-desc">与读请求分桶完全隔离，互不影响剩余额度。</p>
          </div>
          <div class="info-card">
            <div class="info-label">超限响应与 Fail-Closed</div>
            <div class="info-value">HTTP 429 / A002303</div>
            <p class="info-desc">触发限流额外返回 <code>Retry-After</code> 秒数；Redis 不可用时 Fail-Closed 返回 <code>503 B002300</code>。</p>
          </div>
        </div>

        <div class="table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>响应头名称</th>
                <th>示例值</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><code class="mono-primary">X-Request-Id</code></td>
                <td><code>req_a1b2c3d4e5f6789012345678</code></td>
                <td>全链路追踪 ID，与 JSON 响应体中的 <code>requestId</code> 一致</td>
              </tr>
              <tr>
                <td><code class="mono-primary">X-RateLimit-Limit</code></td>
                <td><code>120</code></td>
                <td>当前分桶单窗口最大允许请求次数</td>
              </tr>
              <tr>
                <td><code class="mono-primary">X-RateLimit-Remaining</code></td>
                <td><code>118</code></td>
                <td>当前窗口内剩余可用请求次数（最小为 0）</td>
              </tr>
              <tr>
                <td><code class="mono-primary">X-RateLimit-Reset</code></td>
                <td><code>47</code></td>
                <td>距离当前限流窗口重置的剩余秒数（至少为 1）</td>
              </tr>
              <tr>
                <td><code class="mono-primary">Retry-After</code></td>
                <td><code>47</code></td>
                <td>仅在触发限流（HTTP 429）时返回，建议客户端等待的秒数</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="guide-section">
        <div class="section-toolbar">
          <h2>2. 开放平台完整错误码字典</h2>
          <div class="error-filters">
            <a-select
              v-model:value="errorDomainFilter"
              size="small"
              style="width: 148px"
              aria-label="按业务域筛选错误码"
            >
              <a-select-option v-for="domain in errorDomains" :key="domain" :value="domain">
                {{ domain === 'ALL' ? '全部业务域' : domain }}
              </a-select-option>
            </a-select>
            <a-input
              v-model:value="errorKeyword"
              size="small"
              allow-clear
              placeholder="筛选错误码或说明…"
              style="width: 200px"
            />
          </div>
        </div>

        <div class="table-wrap">
          <table class="doc-table">
            <thead>
              <tr>
                <th>业务域</th>
                <th>HTTP</th>
                <th>错误码</th>
                <th>含义与触发条件</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in filteredErrors" :key="`${entry.domain}-${entry.code}`">
                <td><span class="domain-pill">{{ entry.domain }}</span></td>
                <td>
                  <span class="http-badge" :class="statusClass(entry.httpStatus)">
                    {{ entry.httpStatus }}
                  </span>
                </td>
                <td><code class="mono-primary">{{ entry.code }}</code></td>
                <td>{{ entry.description }}</td>
              </tr>
              <tr v-if="!filteredErrors.length">
                <td colspan="4" class="empty-cell">
                  <ApiOutlined /> 未找到匹配的错误码记录
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </article>
</template>

<style lang="scss" scoped>
.guide-article {
  max-width: 880px;
  margin: 0 auto;
  padding: 28px 28px 56px;
  color: $color-text-primary;
}

.guide-hero {
  padding-bottom: 24px;
  margin-bottom: 28px;
  border-bottom: 1px solid $color-border;

  .eyebrow {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.4px;
    color: $color-primary;
    margin-bottom: 8px;
  }

  h1 {
    margin: 0 0 10px;
    font-size: 26px;
    font-weight: 700;
    line-height: 1.3;
  }

  .lead {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.7;
    color: $color-text-secondary;

    code {
      padding: 1px 6px;
      border-radius: 4px;
      background: $color-bg-secondary;
      border: 1px solid $color-border;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 12.5px;
      color: $color-text-primary;
    }
  }
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.guide-section {
  margin-bottom: 32px;

  h2 {
    margin: 0 0 12px;
    font-size: 18px;
    font-weight: 600;
    color: $color-text-primary;
  }

  > p {
    margin: 0 0 14px;
    font-size: 14px;
    line-height: 1.7;
    color: $color-text-secondary;

    code {
      padding: 1px 5px;
      border-radius: 4px;
      background: $color-bg-secondary;
      font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
      font-size: 12.5px;
      color: $color-text-primary;
    }
  }
}

.section-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;

  h2 {
    margin: 0;
  }
}

.error-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.info-card {
  padding: 14px 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
}

.info-label {
  font-size: 12px;
  color: $color-text-tertiary;
  margin-bottom: 6px;
}

.info-value {
  font-size: 15px;
  font-weight: 600;
  color: $color-text-primary;
  margin-bottom: 6px;

  &.mono {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 13px;
    color: $color-primary;
  }
}

.info-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: $color-text-secondary;

  code {
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 11.5px;
  }
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.bullet-list {
  margin: 12px 0 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13.5px;
  line-height: 1.65;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }

  code {
    padding: 1px 5px;
    border-radius: 4px;
    background: $color-bg-secondary;
    font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
    font-size: 12px;
  }
}

.category-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.cat-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;

  &:hover {
    border-color: theme-alpha('link', 0.45);
    box-shadow: $shadow-light;
    transform: translateY(-1px);
  }

  p {
    margin: 0;
    flex: 1;
    font-size: 12.5px;
    line-height: 1.55;
    color: $color-text-secondary;
  }
}

.cat-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  strong {
    font-size: 14.5px;
    color: $color-text-primary;
  }
}

.cat-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: $color-primary-bg;
  color: $color-primary;
  font-size: 11px;
  font-weight: 600;
}

.cat-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 500;
  color: $color-primary;
}

.table-wrap {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  overflow-x: auto;
}

.doc-table {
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

    strong {
      color: $color-text-primary;
      font-weight: 500;
    }
  }
}

.mono-primary {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  color: $color-primary;
  white-space: nowrap;
}

.rw-pill {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;

  &.read {
    background: var(--verse-success-bg);
    color: $color-success;
  }

  &.write {
    background: var(--verse-warning-bg);
    color: $color-warning;
  }
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.preset-box {
  padding: 14px 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;

  strong {
    display: block;
    font-size: 14px;
    color: $color-text-primary;
    margin-bottom: 6px;
  }

  p {
    margin: 0 0 10px;
    font-size: 12.5px;
    line-height: 1.55;
    color: $color-text-secondary;
  }
}

.preset-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.scope-chip {
  padding: 2px 6px;
  border-radius: 4px;
  background: $color-primary-bg;
  color: $color-primary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
}

.domain-pill {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 4px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11.5px;
  white-space: nowrap;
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

.empty-cell {
  text-align: center !important;
  padding: 24px 12px !important;
  color: $color-text-tertiary;
}

@media (max-width: 820px) {
  .guide-article {
    padding: 20px 16px 40px;
  }

  .info-grid,
  .two-col,
  .category-grid,
  .preset-grid {
    grid-template-columns: 1fr;
  }
}
</style>
