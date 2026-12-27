<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import type { FormInstance } from 'ant-design-vue'
import { renameOpenApiKey } from '@/api/openapiKey'
import type { OpenApiKeyItemRespDTO } from '@/types/openapiKey'

const props = defineProps<{
  open: boolean
  target: OpenApiKeyItemRespDTO | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'renamed'): void
}>()

const formRef = ref<FormInstance>()
const submitting = ref(false)
const form = reactive({
  name: '',
})

const rules = {
  name: [
    { required: true, message: '请输入新的密钥名称', trigger: 'blur' },
    {
      validator: (_rule: unknown, value: string) =>
        !value || value.trim().length > 0 ? Promise.resolve() : Promise.reject(new Error('密钥名称不能为空白字符')),
      trigger: 'blur',
    },
    { max: 64, message: '密钥名称不能超过 64 个字符', trigger: 'blur' },
  ],
}

watch(
  () => [props.open, props.target] as const,
  ([visible, target]) => {
    if (visible && target) {
      form.name = target.name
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
  if (!props.target) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  const trimmed = form.name.trim()
  if (trimmed === props.target.name) {
    emit('update:open', false)
    return
  }
  submitting.value = true
  try {
    await renameOpenApiKey(props.target.openApiKeyId, { name: trimmed })
    message.success('密钥名称已更新')
    emit('update:open', false)
    emit('renamed')
  } catch {
    // handled by interceptor
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <a-modal
    :open="open"
    title="重命名 OpenAPI 密钥"
    :width="440"
    :mask-closable="false"
    :confirm-loading="submitting"
    ok-text="保存"
    cancel-text="取消"
    @ok="handleSubmit"
    @cancel="handleClose"
  >
    <a-form ref="formRef" :model="form" :rules="rules" layout="vertical" @finish="handleSubmit">
      <a-form-item v-if="target" label="密钥标识">
        <span class="mono-mask">{{ target.maskedKey }}</span>
      </a-form-item>
      <a-form-item name="name" label="密钥名称">
        <a-input
          v-model:value="form.name"
          placeholder="请输入新的密钥名称"
          :maxlength="64"
          show-count
          autocomplete="off"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<style lang="scss" scoped>
.mono-mask {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  color: $color-text-secondary;
  font-size: 13px;
}
</style>
