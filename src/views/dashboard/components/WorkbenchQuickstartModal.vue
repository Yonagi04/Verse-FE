<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CopyOutlined } from '@ant-design/icons-vue'
import { buildQuickstartSnippet, type QuickstartLang } from '@/utils/workbench'
import type { LlmServiceInfo } from '@/types/llmService'

const props = defineProps<{
  open: boolean
  services: LlmServiceInfo[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const lang = ref<QuickstartLang>('curl')
const selectedModel = ref('')

const gatewayBaseUrl = computed(() => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-verse-host'
  return `${origin}/v1`
})

const modelOptions = computed(() =>
  props.services
    .filter((s) => s.status === 1)
    .map((s) => ({
      value: s.name || s.modelName,
      label: s.name ? `${s.name} (${s.provider})` : s.modelName,
    })),
)

watch(
  () => [props.open, modelOptions.value] as const,
  ([isOpen, options]) => {
    if (isOpen && !selectedModel.value && options.length > 0) {
      selectedModel.value = options[0].value
    }
  },
  { immediate: true },
)

const codeText = computed(() => buildQuickstartSnippet(lang.value, selectedModel.value, gatewayBaseUrl.value))

async function copyCode() {
  try {
    await navigator.clipboard.writeText(codeText.value)
    message.success('接入代码已复制到剪贴板')
  } catch {
    message.warning('复制失败，请手动选中代码复制')
  }
}
</script>

<template>
  <a-modal
    :open="open"
    title="API 快速接入指南（OpenAI 兼容协议）"
    :width="640"
    :footer="null"
    @update:open="(val: boolean) => emit('update:open', val)"
  >
    <div class="toolbar">
      <a-radio-group v-model:value="lang" button-style="solid" size="small">
        <a-radio-button value="curl">cURL</a-radio-button>
        <a-radio-button value="python">Python SDK</a-radio-button>
        <a-radio-button value="node">Node.js</a-radio-button>
      </a-radio-group>

      <a-select
        v-if="modelOptions.length"
        v-model:value="selectedModel"
        size="small"
        style="min-width: 200px"
        placeholder="选择模型服务"
        :options="modelOptions"
      />
      <a-input
        v-else
        v-model:value="selectedModel"
        size="small"
        style="width: 200px"
        placeholder="输入模型别名（如 gpt-4.1）"
      />
    </div>

    <pre class="code-box"><code>{{ codeText }}</code></pre>

    <div class="modal-footer">
      <span class="hint">将 <code>$VERSE_API_KEY</code> 替换为你创建的 API Key 即可调用。</span>
      <a-button type="primary" size="small" @click="copyCode">
        <CopyOutlined /> 复制代码
      </a-button>
    </div>
  </a-modal>
</template>

<style lang="scss" scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.code-box {
  margin: 14px 0;
  padding: 14px 16px;
  border-radius: $radius-input;
  background: #111827;
  color: #e5e7eb;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  overflow-x: auto;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.hint {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}
</style>
