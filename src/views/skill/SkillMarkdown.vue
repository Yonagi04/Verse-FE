<script setup lang="ts">
import { computed } from 'vue'
import { Marked } from 'marked'
import DOMPurify from 'dompurify'

const props = defineProps<{ text: string }>()
const parser = new Marked({ gfm: true, breaks: false })
// 原始HTML仅显示文本；图片保留替代说明，不自动加载包内或外部资源。
parser.use({
  renderer: {
    html: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    image: ({ text }) => `[图片：${text.replace(/[<>&]/g, '') || '资源'}]`,
    link: ({ text }) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  },
})

const html = computed(() => DOMPurify.sanitize(parser.parse(props.text, { async: false }), {
  ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'del', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre',
    'code', 'ul', 'ol', 'li', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
  ALLOWED_ATTR: [],
}))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- 固定无链接/图片/属性的白名单净化，原始HTML先转义。 -->
  <article class="skill-markdown" v-html="html" />
</template>

<style lang="scss" scoped>
.skill-markdown {
  font-size: $skill-font-size-prose;
  overflow-wrap: anywhere;
  line-height: 1.78;
  color: $color-text-primary;

  :deep(h1),
  :deep(h2) {
    font-size: 18px;
    font-weight: 650;
    margin: 22px 0 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid $color-border;
    color: $color-text-primary;
  }

  :deep(h1:first-child),
  :deep(h2:first-child) {
    margin-top: 0;
  }

  :deep(h3) {
    font-size: 15px;
    font-weight: 600;
    margin: 18px 0 8px;
    color: $color-text-primary;
  }

  :deep(p) {
    margin: 8px 0 12px;
  }

  :deep(ul),
  :deep(ol) {
    margin: 8px 0 14px;
    padding-left: 20px;
  }

  :deep(li) {
    margin: 4px 0;
    color: $color-text-secondary;
  }

  :deep(li strong) {
    color: $color-text-primary;
  }

  :deep(pre) {
    margin: 12px 0;
    padding: 14px 16px;
    border-radius: $radius-input;
    background: $color-bg-secondary;
    border: 1px solid $color-border;
    overflow-x: auto;
    font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    font-size: $skill-font-size-code;
    line-height: 1.65;
  }

  :deep(code) {
    white-space: pre-wrap;
    font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    font-size: 0.9em;
  }

  :deep(:not(pre) > code) {
    padding: 1px 5px;
    border-radius: 4px;
    background: $color-bg-secondary;
    border: 1px solid $color-border;
  }

  :deep(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
    margin: 12px 0;
    font-size: 13.5px;
  }

  :deep(th) {
    background: $color-bg-secondary;
    font-weight: 600;
  }

  :deep(td),
  :deep(th) {
    padding: 8px 12px;
    border: 1px solid $color-border;
  }

  :deep(blockquote) {
    margin: 12px 0;
    padding: 8px 14px;
    border-left: 3px solid $color-primary;
    background: $color-primary-bg;
    border-radius: 0 6px 6px 0;
    color: $color-text-secondary;
    font-size: 13.5px;
  }

  :deep(hr) {
    border: 0;
    border-top: 1px solid $color-border;
    margin: 18px 0;
  }
}
</style>
