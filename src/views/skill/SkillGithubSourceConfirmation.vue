<script setup lang="ts">
import { ref, watch } from 'vue'
import type { SkillGithubSourceOption } from '@/types/skill'

const props = defineProps<{ options: SkillGithubSourceOption[]; busy: boolean }>()
const emit = defineEmits<{ confirm: [id: string] }>()
const selected = ref('')
watch(() => props.options, values => { selected.value = values.length === 1 ? values[0]!.sourceOptionId : '' }, { immediate: true })
</script>

<template>
  <section class="source-confirmation" aria-label="确认固定 GitHub 来源">
    <h3>确认导入来源</h3>
    <p>请核对引用与目录。分支或 Tag 此后变化不会修改本次快照。</p>
    <a-radio-group v-model:value="selected" :disabled="busy" class="source-options">
      <label
        v-for="option in options"
        :key="option.sourceOptionId"
        class="source-option"
        :class="{ active: selected === option.sourceOptionId }"
      >
        <a-radio :value="option.sourceOptionId">{{ option.source.resolvedRefType }} · {{ option.source.requestedRef }}</a-radio>
        <span>{{ option.source.repositoryUrl }}</span>
        <span>目录：<code>{{ option.source.directory || '仓库根目录' }}</code></span>
        <code class="sha">{{ option.source.commitSha }}</code>
      </label>
    </a-radio-group>
    <a-button type="primary" :disabled="!selected || busy" :loading="busy" @click="emit('confirm', selected)">确认并获取固定提交</a-button>
  </section>
</template>

<style scoped lang="scss">
.source-confirmation {
  margin-top: 14px;
  padding: 16px;
  border-radius: $radius-input;
  border: 1px solid theme-alpha('link', 0.28);
  background: $color-primary-bg;

  h3 {
    margin: 0 0 4px;
    font-size: $font-size-body;
    font-weight: 600;
    color: $color-text-primary;
  }

  p {
    margin: 0 0 12px;
    font-size: $font-size-caption;
    color: $color-text-secondary;
    line-height: 1.6;
  }
}

.source-options {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
  width: 100%;
}

.source-option {
  display: grid;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  min-width: 0;
  cursor: pointer;

  &.active {
    border-color: $color-primary;
  }

  span,
  code {
    overflow-wrap: anywhere;
    font-size: $font-size-caption;
    color: $color-text-secondary;
  }

  .sha {
    font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
    color: $color-text-tertiary;
  }

  .ant-radio-wrapper {
    color: $color-text-primary;
    font-weight: 600;
  }
}
</style>
