<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import type { FormInstance } from 'ant-design-vue'
import { CheckOutlined, CopyOutlined } from '@ant-design/icons-vue'
import { createOpenApiKey, getOpenApiScopeCatalog } from '@/api/openapiKey'
import { useTenantStore } from '@/stores/tenant'
import { getPopupContainer } from '@/utils/popupContainer'
import {
  FALLBACK_OPENAPI_SCOPE_CATALOG,
  OPENAPI_KEY_EXPIRY_OPTIONS,
  type OpenApiKeyCreateRespDTO,
  type OpenApiKeyExpiryPolicy,
  type OpenApiScopeCatalogRespDTO,
} from '@/types/openapiKey'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'created'): void
}>()

const tenantStore = useTenantStore()
const formRef = ref<FormInstance>()
const submitting = ref(false)
const copied = ref(false)
const catalogLoaded = ref(false)
const catalog = ref<OpenApiScopeCatalogRespDTO>(FALLBACK_OPENAPI_SCOPE_CATALOG)
const createdResult = ref<OpenApiKeyCreateRespDTO | null>(null)

const form = reactive<{
  name: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  scopes: string[]
  tenantMode: 'ALL' | 'SELECTED'
  allowedTenantIds: string[]
}>({
  name: '',
  expiryPolicy: 'THREE_MONTHS',
  scopes: [...(FALLBACK_OPENAPI_SCOPE_CATALOG.presets[0]?.scopes ?? ['identity:read'])],
  tenantMode: 'ALL',
  allowedTenantIds: [],
})

const joinedTenants = computed(() => tenantStore.tenants || [])

const maxAllowedTenants = computed(() => catalog.value.maxAllowedTenants || 20)

const activePresetCode = computed(() => {
  const selected = [...form.scopes].sort().join(',')
  const matched = catalog.value.presets.find(
    (preset) => [...preset.scopes].sort().join(',') === selected,
  )
  return matched?.code ?? null
})

const selectedScopeSet = computed(() => new Set(form.scopes))

const hasWriteScope = computed(() => {
  const writeSet = new Set(
    catalog.value.scopes.filter((item) => item.write).map((item) => item.code),
  )
  return form.scopes.some((code) => writeSet.has(code))
})

const rules = {
  name: [
    { required: true, message: '请输入密钥名称', trigger: 'blur' },
    {
      validator: (_rule: unknown, value: string) =>
        !value || value.trim().length > 0 ? Promise.resolve() : Promise.reject(new Error('密钥名称不能为空白字符')),
      trigger: 'blur',
    },
    { max: 64, message: '密钥名称不能超过 64 个字符', trigger: 'blur' },
  ],
  expiryPolicy: [{ required: true, message: '请选择密钥有效期', trigger: 'change' }],
  scopes: [
    {
      validator: (_rule: unknown, value: string[]) =>
        Array.isArray(value) && value.length > 0
          ? Promise.resolve()
          : Promise.reject(new Error('请至少选择一项权限 Scope')),
      trigger: 'change',
    },
  ],
  allowedTenantIds: [
    {
      validator: (_rule: unknown, value: string[]) => {
        if (form.tenantMode !== 'SELECTED') {
          return Promise.resolve()
        }
        if (!Array.isArray(value) || value.length === 0) {
          return Promise.reject(new Error('请至少选择一个允许访问的租户'))
        }
        if (value.length > maxAllowedTenants.value) {
          return Promise.reject(new Error(`租户白名单最多支持 ${maxAllowedTenants.value} 个租户`))
        }
        return Promise.resolve()
      },
      trigger: 'change',
    },
  ],
}

const isNeverExpire = computed(() => form.expiryPolicy === 'NEVER')

function resolveSampleEndpoint(created: OpenApiKeyCreateRespDTO | null): string {
  const scopes = created?.scopes ?? null
  const legacy = Boolean(created?.legacyFullAccess)
  const firstTenantId = created?.allowedTenantIds?.[0] || '<TENANT_ID>'
  const has = (code: string) => legacy || (Array.isArray(scopes) && scopes.includes(code))

  if (has('identity:read')) return '/openapi/v1/users/me'
  if (has('tenant:read')) return '/openapi/v1/tenants'
  if (has('llm:read')) return '/openapi/v1/llm/tags'
  if (has('billing:read')) return '/openapi/v1/billing/providers'
  if (has('usage:read')) return `/openapi/v1/tenants/${firstTenantId}/usage/dashboard`
  if (has('budget:read')) return `/openapi/v1/tenants/${firstTenantId}/cost-status`
  if (has('apikey:read')) return `/openapi/v1/tenants/${firstTenantId}/api-keys`
  if (has('audit:read')) return `/openapi/v1/tenants/${firstTenantId}/llm-audits`
  if (has('notification:read')) {
    return created?.allowedTenantIds?.length
      ? `/openapi/v1/tenants/${firstTenantId}/notifications/recent`
      : '/openapi/v1/notifications/unread-count'
  }
  return '/openapi/v1/users/me'
}

const curlSnippet = computed(() => {
  const key = createdResult.value?.secretKey || '<YOUR_OPENAPI_KEY>'
  const origin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://your-verse-host'
  const path = resolveSampleEndpoint(createdResult.value)
  return `curl -H "Authorization: Bearer ${key}" "${origin}${path}"`
})

async function ensureScopeCatalog() {
  if (catalogLoaded.value) return
  try {
    const resp = await getOpenApiScopeCatalog()
    if (resp && Array.isArray(resp.scopes) && resp.scopes.length > 0) {
      catalog.value = resp
      catalogLoaded.value = true
    }
  } catch {
    // 静默回退内置目录，最终权限仍由后端权威校验
  }
}

function applyPreset(scopes: string[]) {
  form.scopes = [...scopes]
  formRef.value?.clearValidate(['scopes'])
}

function clearScopes() {
  form.scopes = []
}

watch(
  () => props.open,
  (visible) => {
    if (visible) {
      void ensureScopeCatalog()
      form.name = ''
      form.expiryPolicy = 'THREE_MONTHS'
      const defaultPreset = catalog.value.presets[0]
      form.scopes = defaultPreset ? [...defaultPreset.scopes] : ['identity:read']
      form.tenantMode = 'ALL'
      form.allowedTenantIds = []
      createdResult.value = null
      copied.value = false
      submitting.value = false
      formRef.value?.clearValidate()
    }
  },
)

watch(
  () => form.tenantMode,
  (mode) => {
    if (mode === 'ALL') {
      form.allowedTenantIds = []
      formRef.value?.clearValidate(['allowedTenantIds'])
    }
  },
)

function handleClose() {
  if (submitting.value) return
  emit('update:open', false)
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    const payload = {
      name: form.name.trim(),
      expiryPolicy: form.expiryPolicy,
      scopes: [...form.scopes],
      ...(form.tenantMode === 'SELECTED' ? { allowedTenantIds: [...form.allowedTenantIds] } : {}),
    }
    const result = await createOpenApiKey(payload)
    createdResult.value = result
    emit('created')
  } catch {
    // handled by interceptor
  } finally {
    submitting.value = false
  }
}

async function copyText(text: string, successTip: string) {
  try {
    await navigator.clipboard.writeText(text)
    message.success(successTip)
    return true
  } catch {
    message.error('复制失败，请手动选中复制')
    return false
  }
}

async function handleCopySecret() {
  if (!createdResult.value) return
  const ok = await copyText(createdResult.value.secretKey, 'OpenAPI 密钥已复制到剪贴板')
  if (ok) {
    copied.value = true
  }
}

async function handleCopyCurl() {
  await copyText(curlSnippet.value, '示例命令已复制到剪贴板')
}
</script>

<template>
  <a-modal
    :open="open"
    :title="createdResult ? 'OpenAPI 密钥已创建' : '创建 OpenAPI 密钥'"
    :width="680"
    :mask-closable="false"
    :keyboard="!createdResult"
    :closable="!submitting"
    :footer="null"
    @cancel="handleClose"
  >
    <div v-if="!createdResult" class="create-stage">
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical" @finish="handleSubmit">
        <a-form-item name="name" label="密钥名称">
          <a-input
            v-model:value="form.name"
            placeholder="例如：FinOps 用量巡检、CI 密钥轮换脚本"
            :maxlength="64"
            show-count
            autocomplete="off"
          />
        </a-form-item>

        <a-form-item name="expiryPolicy" label="密钥有效期">
          <a-select
            v-model:value="form.expiryPolicy"
            :get-popup-container="getPopupContainer"
            placeholder="请选择密钥有效期"
          >
            <a-select-option
              v-for="option in OPENAPI_KEY_EXPIRY_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              <span>{{ option.label }}</span>
              <span v-if="option.hint" class="expiry-hint">（{{ option.hint }}）</span>
            </a-select-option>
          </a-select>
        </a-form-item>

        <a-alert
          v-if="isNeverExpire"
          type="warning"
          show-icon
          class="never-expire-warning"
          message="长期有效密钥存在持续安全风险"
          description="长期有效的 OpenAPI 密钥永不过期，建议优先选择有限有效期并定期轮换；若确需长期使用，请结合最小权限 Scope 与租户白名单收敛风险，切勿硬编码或提交至代码仓库。"
        />

        <a-form-item name="scopes" label="权限范围（Scope）">
          <div class="preset-section">
            <div class="preset-header">
              <span class="preset-label">快捷预设</span>
              <div class="preset-summary">
                <span class="preset-count">已选 {{ form.scopes.length }} / {{ catalog.scopes.length }} 项</span>
                <span v-if="!activePresetCode && form.scopes.length > 0" class="preset-custom-badge">自定义</span>
                <button
                  type="button"
                  class="preset-clear-btn"
                  :disabled="form.scopes.length === 0"
                  @click="clearScopes"
                >
                  清空
                </button>
              </div>
            </div>

            <div class="preset-grid" role="group" aria-label="权限快捷预设">
              <button
                v-for="preset in catalog.presets"
                :key="preset.code"
                type="button"
                class="preset-card"
                :class="{ 'is-active': activePresetCode === preset.code }"
                :aria-pressed="activePresetCode === preset.code"
                @click="applyPreset(preset.scopes)"
              >
                <span class="preset-card-head">
                  <span class="preset-card-title">{{ preset.label }}</span>
                  <span class="preset-card-meta">
                    <span class="preset-card-count">{{ preset.scopes.length }} 项</span>
                    <CheckOutlined v-if="activePresetCode === preset.code" class="preset-card-check" />
                  </span>
                </span>
                <span class="preset-card-desc" :title="preset.description">{{ preset.description }}</span>
              </button>
            </div>
          </div>

          <a-checkbox-group v-model:value="form.scopes" class="scope-grid">
            <div
              v-for="item in catalog.scopes"
              :key="item.code"
              class="scope-card"
              :class="{ 'is-checked': selectedScopeSet.has(item.code) }"
            >
              <a-checkbox :value="item.code">
                <span class="scope-head">
                  <code class="scope-code">{{ item.code }}</code>
                  <span class="scope-label">{{ item.label }}</span>
                  <a-tag v-if="item.write" color="orange" class="scope-tag">写入</a-tag>
                </span>
                <span class="scope-desc">{{ item.description }}</span>
              </a-checkbox>
            </div>
          </a-checkbox-group>
        </a-form-item>

        <a-form-item name="allowedTenantIds" label="允许访问的租户范围">
          <a-radio-group v-model:value="form.tenantMode" class="tenant-mode-group">
            <a-radio value="ALL">全部已加入租户（跟随本人实时加入状态）</a-radio>
            <a-radio value="SELECTED">指定租户白名单（最多 {{ maxAllowedTenants }} 个）</a-radio>
          </a-radio-group>

          <div v-if="form.tenantMode === 'SELECTED'" class="tenant-select-wrap">
            <a-select
              v-model:value="form.allowedTenantIds"
              mode="multiple"
              :get-popup-container="getPopupContainer"
              :max-tag-count="4"
              placeholder="请选择允许此密钥访问的租户"
            >
              <a-select-option
                v-for="tenant in joinedTenants"
                :key="tenant.tenantId"
                :value="tenant.tenantId"
              >
                {{ tenant.name }}（{{ tenant.type === 'PERSONAL' ? '个人' : '团队' }} · {{ tenant.tenantId }}）
              </a-select-option>
            </a-select>
            <p class="tenant-hint">
              绑定租户白名单后，该密钥仅可访问所选租户资源，且禁止调用跨租户个人接口（如创建新租户、个人费用预警与通知收件箱）。
            </p>
          </div>
        </a-form-item>

        <a-alert
          v-if="hasWriteScope && form.tenantMode === 'ALL'"
          type="info"
          show-icon
          class="scope-tip"
          message="最小权限提示：当前已勾选写权限且未限制租户范围，建议按业务场景收敛租户白名单；权限在创建后不可修改，后续调整可通过新建并吊销旧密钥完成轮换。"
        />

        <div class="modal-actions">
          <a-button :disabled="submitting" @click="handleClose">取消</a-button>
          <a-button type="primary" html-type="submit" :loading="submitting">确认创建</a-button>
        </div>
      </a-form>
    </div>

    <div v-else class="reveal-stage">
      <a-alert
        type="warning"
        show-icon
        class="reveal-warning"
        message="请立即复制并保存密钥"
        :description="createdResult.securityNotice"
      />

      <div class="secret-block">
        <div class="block-label">完整 OpenAPI 密钥（仅展示一次）</div>
        <div class="secret-row">
          <code class="secret-value">{{ createdResult.secretKey }}</code>
          <a-button type="primary" @click="handleCopySecret">
            <CheckOutlined v-if="copied" />
            <CopyOutlined v-else />
            {{ copied ? '已复制' : '复制' }}
          </a-button>
        </div>
      </div>

      <div class="summary-block">
        <div class="block-label">已授予权限摘要（创建后不可修改）</div>
        <div class="summary-tags">
          <a-tag v-if="createdResult.legacyFullAccess" color="gold">全权（兼容模式）</a-tag>
          <template v-else-if="createdResult.scopes?.length">
            <a-tag v-for="code in createdResult.scopes" :key="code" color="blue">{{ code }}</a-tag>
          </template>
          <a-tag v-if="createdResult.allowedTenantIds?.length" color="purple">
            限定 {{ createdResult.allowedTenantIds.length }} 个租户
          </a-tag>
          <a-tag v-else>全部已加入租户</a-tag>
        </div>
      </div>

      <div class="curl-block">
        <div class="block-label">
          <span>快速调用示例</span>
          <a-button type="link" size="small" @click="handleCopyCurl">
            <CopyOutlined />复制示例
          </a-button>
        </div>
        <pre class="curl-code"><code>{{ curlSnippet }}</code></pre>
      </div>

      <div class="modal-actions">
        <a-button type="primary" @click="handleClose">我已妥善保存</a-button>
      </div>
    </div>
  </a-modal>
</template>

<style lang="scss" scoped>
.expiry-hint {
  font-size: 12px;
  color: $color-text-secondary;
}

.never-expire-warning,
.reveal-warning,
.scope-tip {
  margin-bottom: 16px;
}

.preset-section {
  margin-bottom: 12px;
}

.preset-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.preset-label {
  font-size: $font-size-caption;
  font-weight: 500;
  color: $color-text-secondary;
}

.preset-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: $font-size-caption;
}

.preset-count {
  color: $color-text-secondary;
  font-variant-numeric: tabular-nums;
}

.preset-custom-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  color: $color-text-secondary;
  font-size: 11px;
  line-height: 16px;
}

.preset-clear-btn {
  padding: 0;
  border: none;
  background: transparent;
  font-family: inherit;
  font-size: $font-size-caption;
  color: $color-primary;
  cursor: pointer;
  transition: opacity 0.15s ease;

  &:hover:not(:disabled) {
    text-decoration: underline;
  }

  &:disabled {
    color: $color-text-tertiary;
    cursor: not-allowed;
  }
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.preset-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;

  &:hover {
    border-color: theme-alpha('link', 0.45);
    background: $color-bg-hover;
  }

  &:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px $color-focus;
  }

  &.is-active {
    border-color: $color-primary;
    background: theme-alpha('link', 0.08);
    box-shadow: 0 0 0 1px theme-alpha('link', 0.16);

    .preset-card-title {
      color: $color-primary;
    }

    .preset-card-count {
      background: theme-alpha('link', 0.14);
      color: $color-primary;
    }
  }
}

.preset-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.preset-card-title {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: $color-text-primary;
  min-width: 0;
}

.preset-card-meta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.preset-card-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
}

.preset-card-check {
  font-size: 12px;
  color: $color-primary;
}

.preset-card-desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.45;
  color: $color-text-secondary;
}

.scope-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  max-height: 260px;
  overflow-y: auto;
  padding: 10px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  // 抵消 ant-design-vue 4 CheckboxGroup 样式误注入的 white-space: nowrap 与 line-height: 1
  white-space: normal;
  line-height: 1.5;
  cursor: default;
}

.scope-card {
  min-width: 0;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: theme-alpha('link', 0.35);
  }

  &.is-checked {
    border-color: theme-alpha('link', 0.4);
    background: theme-alpha('link', 0.05);
  }

  :deep(.ant-checkbox-wrapper) {
    display: flex;
    align-items: flex-start;
    width: 100%;
    height: 100%;
    padding: 10px 12px;
    margin: 0;
    white-space: normal;
    line-height: 1.5;

    &::after {
      display: none;
    }
  }

  :deep(.ant-checkbox) {
    align-self: flex-start;
    margin-top: 2px;
    flex-shrink: 0;
  }

  :deep(.ant-checkbox + span) {
    flex: 1;
    min-width: 0;
    padding-inline-start: 8px;
    padding-inline-end: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}

.scope-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.scope-code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  color: $color-primary;
}

.scope-label {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-primary;
}

.scope-tag {
  margin: 0;
  font-size: 11px;
  line-height: 16px;
}

.scope-desc {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.5;
  color: $color-text-secondary;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.tenant-mode-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tenant-select-wrap {
  margin-top: 10px;
}

.tenant-hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: $color-text-secondary;
  line-height: 1.5;
}

.secret-block,
.summary-block,
.curl-block {
  margin-bottom: 16px;
}

.summary-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.block-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: $font-size-caption;
  font-weight: 500;
  color: $color-text-secondary;
}

.secret-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.secret-value {
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  word-break: break-all;
  color: $color-text-primary;
}

.curl-code {
  margin: 0;
  padding: 12px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  color: $color-text-primary;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

@media (max-width: 640px) {
  .preset-grid,
  .scope-grid {
    grid-template-columns: 1fr;
  }
}
</style>
