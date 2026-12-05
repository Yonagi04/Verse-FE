<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ currentPage: number; totalPages: number; disabled?: boolean }>()
const emit = defineEmits<{ change: [page: number]; collapse: [] }>()
const pages = computed(() => {
  const numbers = [...new Set([1, props.currentPage - 1, props.currentPage, props.currentPage + 1, props.totalPages])]
    .filter(page => page >= 1 && page <= props.totalPages).sort((a, b) => a - b)
  const items: Array<number | string> = []
  for (const page of numbers) {
    const previous = items.at(-1)
    if (typeof previous === 'number' && page - previous > 1) items.push(`gap-${page}`)
    items.push(page)
  }
  return items
})

function change(page: number) {
  if (!props.disabled && page !== props.currentPage && page >= 1 && page <= props.totalPages) emit('change', page)
}
</script>

<template>
  <nav v-if="totalPages > 1" class="reply-pagination" aria-label="子评论分页">
    <span class="page-total">共 {{ totalPages }} 页</span>
    <template v-for="page in pages" :key="page">
      <button
        v-if="typeof page === 'number'"
        type="button"
        :disabled="disabled"
        :class="{ current: page === currentPage }"
        :aria-current="page === currentPage ? 'page' : undefined"
        :aria-label="`第${page}页`"
        @click="change(page)"
      >{{ page }}</button>
      <span v-else class="page-gap" aria-hidden="true">…</span>
    </template>
    <button v-if="currentPage < totalPages" type="button" :disabled="disabled" @click="change(currentPage + 1)">下一页</button>
    <button type="button" class="collapse-btn" :disabled="disabled" @click="emit('collapse')">收起</button>
  </nav>
</template>

<style lang="scss" scoped>
.reply-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: $font-size-caption;
  line-height: 22px;
}

.page-total {
  margin-right: 4px;
  color: $color-text-tertiary;
}

button {
  padding: 0 5px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: $color-text-secondary;
  font: inherit;
  cursor: pointer;

  &.current,
  &:hover:not(:disabled) {
    color: $color-primary;
    background: $color-primary-bg;
  }

  &.current {
    font-weight: 600;
  }

  &:disabled {
    color: $color-text-tertiary;
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid $color-primary;
    outline-offset: 2px;
  }
}

.collapse-btn {
  margin-left: 4px;
  color: $color-text-tertiary;
}

.page-gap {
  color: $color-text-tertiary;
}
</style>
