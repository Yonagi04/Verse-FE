<script setup lang="ts">
import { ref, watch } from 'vue'
import type { SkillGithubCandidates } from '@/types/skill'
import { skillBytes } from '@/utils/skill'

const props = defineProps<{ result: SkillGithubCandidates; busy: boolean; loading: boolean }>()
const emit = defineEmits<{ select: [id: string]; page: [page: number] }>()
const selected = ref('')
watch(() => props.result.scanDigest, () => { selected.value = '' })
</script>

<template>
  <section class="candidate-panel" aria-label="选择一个 Skill 目录">
    <h3>选择一个 Skill</h3>
    <p>本次找到 {{ result.total }} 个匹配。初检可选的目录还会经过完整检查，每次只发布一个。</p>
    <a-spin :spinning="loading">
      <a-radio-group v-model:value="selected" :disabled="busy || loading" class="candidate-list">
        <article
          v-for="candidate in result.items"
          :key="candidate.candidateId"
          class="candidate"
          :class="{ active: selected === candidate.candidateId, disabled: !candidate.selectable }"
        >
          <a-radio :value="candidate.candidateId" :disabled="!candidate.selectable || busy">
            {{ candidate.packageName || '元信息待修正' }}
          </a-radio>
          <code>{{ candidate.directory || '仓库根目录' }}</code>
          <span v-if="candidate.packageDescription">{{ candidate.packageDescription }}</span>
          <small>{{ candidate.fileCount }} 个文件 · {{ skillBytes(candidate.unpackedBytes) }}</small>
          <a-alert
            v-for="issue in candidate.issues"
            :key="`${issue.code}:${issue.path}`"
            type="error"
            show-icon
            :message="`${issue.path}：${issue.message}`"
          />
        </article>
      </a-radio-group>
    </a-spin>
    <a-pagination
      v-if="result.total > result.size"
      :current="result.page"
      :total="result.total"
      :page-size="result.size"
      :disabled="busy || loading"
      :show-size-changer="false"
      class="candidate-pagination"
      @change="(page: number) => emit('page', page)"
    />
    <a-button type="primary" :disabled="!selected || busy || loading" :loading="busy" @click="emit('select', selected)">检查所选目录</a-button>
  </section>
</template>

<style scoped lang="scss">
.candidate-panel {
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

.candidate-list {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
  width: 100%;
}

.candidate {
  display: grid;
  gap: 6px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  min-width: 0;

  &.active {
    border-color: $color-primary;
  }

  &.disabled {
    opacity: 0.78;
  }

  code,
  span {
    overflow-wrap: anywhere;
    color: $color-text-secondary;
    font-size: $font-size-caption;
  }

  code {
    font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  }

  small {
    font-size: $font-size-caption;
    color: $color-text-tertiary;
  }
}

.candidate-pagination {
  margin-bottom: 14px;
}
</style>
