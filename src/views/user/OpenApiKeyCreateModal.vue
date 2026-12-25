<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import type { FormInstance } from 'ant-design-vue'
import { CheckOutlined, CopyOutlined } from '@ant-design/icons-vue'
import { createOpenApiKey } from '@/api/openapiKey'
import { getPopupContainer } from '@/utils/popupContainer'
import {
  OPENAPI_KEY_EXPIRY_OPTIONS,
  type OpenApiKeyCreateRespDTO,
  type OpenApiKeyExpiryPolicy,
} from '@/types/openapiKey'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'created'): void
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const copied = ref(false)
const createdResult = ref<OpenApiKeyCreateRespDTO | null>(null)

const form = reactive<{
  name: string
  expiryPolicy: OpenApiKeyExpiryPolicy
}>({
  name: '',
  expiryPolicy: 'THREE_MONTHS',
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
}

const isNeverExpire = computed(() => form.expiryPolicy === 'NEVER')

const curlSnippet = computed(() => {
  const key = createdResult.value?.secretKey || '<YOUR_OPENAPI_KEY>'
  const origin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://your-verse-host'
  return `curl -H "Authorization: Bearer ${key}" "${origin}/openapi/v1/tenants"`
})

watch(
  () => props.open,
  (visible) => {
    if (visible) {
      form.name = ''
      form.expiryPolicy = 'THREE_MONTHS'
      createdResult.value = null
      copied.value = false
      submitting.value = false
      formRef.value?.clearValidate()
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
    const result = await createOpenApiKey({
      name: form.name.trim(),
      expiryPolicy: form.expiryPolicy,
    })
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
    :width="560"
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
            placeholder="例如：运维成员同步脚本、OA 审批集成"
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
          description="长期有效的 OpenAPI 密钥永不过期，一旦泄露将持续拥有与您账号等同的开放平台操作权限。建议优先选择有限有效期并定期轮换；若确需长期使用，请妥善保存在服务端密钥管理系统中，切勿硬编码或提交至代码仓库。"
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
.reveal-warning {
  margin-bottom: 18px;
}

.secret-block,
.curl-block {
  margin-bottom: 16px;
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
</style>
