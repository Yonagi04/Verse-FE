<script setup lang="ts">
import type { SkillDraftFiles } from '@/types/skill'
import { skillBytes } from '@/utils/skill'

defineProps<{ result: SkillDraftFiles; loading: boolean }>()
const emit = defineEmits<{ page: [page: number] }>()
</script>

<template>
  <section class="file-preview" aria-label="当前 Skill 文件清单">
    <div class="file-preview-head">
      <h3>即将公开的文件（{{ result.total }}）</h3>
    </div>
    <a-spin :spinning="loading">
      <ul>
        <li v-for="file in result.items" :key="file.relativePath">
          <code>{{ file.relativePath }}</code>
          <span>{{ skillBytes(file.sizeBytes) }}</span>
        </li>
      </ul>
    </a-spin>
    <div v-if="result.total > result.size" class="file-pagination">
      <a-pagination
        :current="result.page"
        :total="result.total"
        :page-size="result.size"
        :show-size-changer="false"
        :disabled="loading"
        size="small"
        @change="(page: number) => emit('page', page)"
      />
    </div>
  </section>
</template>

<style scoped lang="scss">
.file-preview {
  margin-top: 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  overflow: hidden;
  background: $color-bg;
}

.file-preview-head {
  padding: 8px 14px;
  background: $color-bg-secondary;
  border-bottom: 1px solid $color-border;

  h3 {
    margin: 0;
    color: $color-text-secondary;
    font-size: $font-size-caption;
    font-weight: 600;
  }
}

ul {
  padding: 0;
  margin: 0;
  list-style: none;
  max-height: 280px;
  overflow: auto;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-bottom: 1px solid $color-border;
  font-size: $font-size-caption;

  &:last-child {
    border-bottom: 0;
  }

  code {
    font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    overflow-wrap: anywhere;
    color: $color-text-primary;
  }

  span {
    flex: none;
    color: $color-text-tertiary;
    font-variant-numeric: tabular-nums;
  }
}

.file-pagination {
  display: flex;
  justify-content: flex-end;
  padding: 8px 14px;
  border-top: 1px solid $color-border;
}
</style>
