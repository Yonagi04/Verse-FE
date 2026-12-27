<script lang="ts">
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import java from 'highlight.js/lib/languages/java'
import python from 'highlight.js/lib/languages/python'
import javascript from 'highlight.js/lib/languages/javascript'
import go from 'highlight.js/lib/languages/go'
import json from 'highlight.js/lib/languages/json'

for (const [name, language] of Object.entries({ bash, java, python, javascript, go, json })) {
  hljs.registerLanguage(name, language)
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import DOMPurify from 'dompurify'
import { message } from 'ant-design-vue'
import { CheckOutlined, CopyOutlined } from '@ant-design/icons-vue'

const props = withDefaults(
  defineProps<{
    code: string
    language?: string
    title?: string
    maxHeight?: string
    compact?: boolean
  }>(),
  {
    language: 'json',
    title: '',
    maxHeight: '360px',
    compact: false,
  },
)

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

const highlightedHtml = computed(() => {
  const source = props.code ?? ''
  if (!source) return ''
  try {
    const lang = props.language && hljs.getLanguage(props.language) ? props.language : null
    if (!lang) return ''
    const raw = hljs.highlight(source, { language: lang, ignoreIllegals: true }).value
    return DOMPurify.sanitize(raw, { ALLOWED_TAGS: ['span'], ALLOWED_ATTR: ['class'] })
  } catch {
    return ''
  }
})

async function handleCopy() {
  try {
    await navigator.clipboard.writeText(props.code)
    copied.value = true
    message.success('已复制到剪贴板')
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
      copyTimer = null
    }, 1800)
  } catch {
    message.error('复制失败，请手动选中复制')
  }
}

onBeforeUnmount(() => {
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
})
</script>

<template>
  <div class="docs-code-block" :class="{ compact }">
    <div v-if="title || $slots.actions" class="code-header">
      <span class="code-title">{{ title }}</span>
      <div class="code-actions">
        <slot name="actions" />
        <button
          type="button"
          class="copy-btn"
          :class="{ copied }"
          aria-label="复制代码"
          @click="handleCopy"
        >
          <CheckOutlined v-if="copied" />
          <CopyOutlined v-else />
          <span>{{ copied ? '已复制' : '复制' }}</span>
        </button>
      </div>
    </div>
    <div class="code-scroll" :style="{ maxHeight }">
      <button
        v-if="!title && !$slots.actions"
        type="button"
        class="floating-copy-btn"
        :class="{ copied }"
        aria-label="复制代码"
        @click="handleCopy"
      >
        <CheckOutlined v-if="copied" />
        <CopyOutlined v-else />
        <span>{{ copied ? '已复制' : '复制' }}</span>
      </button>
      <!-- eslint-disable-next-line vue/no-v-html -- highlight.js 输出已经过 DOMPurify 仅保留 span/class 白名单净化 -->
      <pre v-if="highlightedHtml" class="code-pre"><code class="hljs" v-html="highlightedHtml" /></pre>
      <pre v-else class="code-pre"><code>{{ code }}</code></pre>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.docs-code-block {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: var(--verse-adaptive-code-bg, $color-bg-secondary);
  overflow: hidden;

  &.compact {
    border-radius: 6px;
  }
}

.code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 12px;
  border-bottom: 1px solid $color-border;
  background: $color-bg;
}

.code-title {
  font-size: 12px;
  font-weight: 500;
  color: $color-text-secondary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.code-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.copy-btn,
.floating-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid $color-border;
  border-radius: 6px;
  background: $color-bg;
  color: $color-text-secondary;
  font-size: 11px;
  font-family: $font-family;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, background 0.15s;

  &:hover {
    color: $color-primary;
    border-color: theme-alpha('link', 0.45);
    background: $color-primary-bg;
  }

  &.copied {
    color: $color-success;
    border-color: theme-alpha('success', 0.45);
  }
}

.code-scroll {
  position: relative;
  overflow: auto;
}

.floating-copy-btn {
  position: sticky;
  top: 8px;
  float: right;
  margin: 8px 8px 0 0;
  z-index: 2;
}

.code-pre {
  margin: 0;
  padding: 12px 14px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--verse-adaptive-code-text, $color-text-primary);
  white-space: pre;
  word-break: normal;
  tab-size: 2;

  code {
    font-family: inherit;
    background: transparent;
  }

  :deep(.hljs-attr),
  :deep(.hljs-property) {
    color: var(--verse-adaptive-code-key, #0550ae);
  }

  :deep(.hljs-string),
  :deep(.hljs-addition) {
    color: var(--verse-adaptive-code-string, #0a3069);
  }

  :deep(.hljs-number),
  :deep(.hljs-literal) {
    color: var(--verse-adaptive-code-number, #953800);
  }

  :deep(.hljs-keyword),
  :deep(.hljs-selector-tag),
  :deep(.hljs-built_in) {
    color: var(--verse-adaptive-code-boolean, #cf222e);
  }

  :deep(.hljs-type),
  :deep(.hljs-title),
  :deep(.hljs-title.class_),
  :deep(.hljs-title.function_) {
    color: var(--verse-adaptive-purple, #8250df);
  }

  :deep(.hljs-comment),
  :deep(.hljs-quote) {
    color: $color-text-tertiary;
  }
}
</style>
