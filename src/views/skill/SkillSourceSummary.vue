<script setup lang="ts">
import { computed } from 'vue'
import { message } from 'ant-design-vue'
import { CopyOutlined, ExportOutlined, FileZipOutlined, GithubOutlined } from '@ant-design/icons-vue'
import type { SkillSource } from '@/types/skill'
import { skillGithubSourceUrl } from '@/utils/skill'

const props = defineProps<{ source: SkillSource }>()
const link = computed(() => skillGithubSourceUrl(props.source))

async function copyCommit(sha: string) {
  try {
    await navigator.clipboard?.writeText(sha)
    message.success('已复制完整 Commit SHA')
  } catch {
    message.warning('复制失败，请手动选中复制')
  }
}
</script>

<template>
  <div class="source-summary">
    <template v-if="source.type === 'GITHUB'">
      <div class="source-heading">
        <GithubOutlined />
        <strong>GitHub 固定来源</strong>
      </div>
      <a v-if="link" class="repository" :href="link" target="_blank" rel="noopener noreferrer">
        {{ source.repositoryUrl }} <ExportOutlined class="ext-icon" />
      </a>
      <span v-else class="repository">{{ source.repositoryUrl }}</span>
      <dl class="source-facts">
        <dt>目录</dt>
        <dd><code>{{ source.directory || '仓库根目录' }}</code></dd>
        <dt>引用</dt>
        <dd>
          <code>{{ source.requestedRef }}</code>
          <span v-if="source.resolvedRefType" class="ref-type">{{ source.resolvedRefType }}</span>
        </dd>
        <dt>Commit</dt>
        <dd class="commit-row">
          <code :title="source.commitSha || undefined">{{ source.commitSha }}</code>
          <button
            v-if="source.commitSha"
            type="button"
            class="copy-sha-btn"
            aria-label="复制 Commit SHA"
            @click="copyCommit(source.commitSha)"
          >
            <CopyOutlined />
          </button>
        </dd>
      </dl>
      <span v-if="source.fetchedAt" class="fetched-at">获取时间：{{ new Date(source.fetchedAt).toLocaleString('zh-CN', { hour12: false }) }}</span>
      <small>平台从此提交获取文件；仓库归属不代表原作者或分发权已验证。</small>
    </template>
    <div v-else class="source-heading">
      <FileZipOutlined />
      <strong>ZIP 上传 · 来源地址由作者提供</strong>
    </div>
  </div>
</template>

<style scoped lang="scss">
.source-summary {
  display: grid;
  gap: 8px;
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  font-size: $font-size-caption;
  line-height: 1.6;

  > * {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  code {
    min-width: 0;
    color: $color-text-primary;
    font: 12px/1.6 ui-monospace, 'SFMono-Regular', Consolas, monospace;
    user-select: all;
    overflow-wrap: anywhere;
  }

  small,
  .fetched-at {
    font-size: 11.5px;
    color: $color-text-tertiary;
  }

  small {
    padding-top: 8px;
    border-top: 1px solid $color-border;
  }
}

.source-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
    font-size: 13px;
    font-weight: 600;
  }

  .anticon {
    font-size: $font-size-body;
  }
}

.repository {
  color: $color-text-secondary;
  font-size: 12.5px;
}

a.repository {
  color: $color-primary;

  &:hover {
    text-decoration: underline;
  }
}

.ext-icon {
  font-size: 11px;
  margin-left: 2px;
}

.source-facts {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: baseline;
  gap: 6px 10px;
  margin: 2px 0;

  dt {
    color: $color-text-tertiary;
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.ref-type {
  display: inline-block;
  margin-left: 6px;
  padding: 0 5px;
  border-radius: 4px;
  background: $color-bg;
  border: 1px solid $color-border;
  color: $color-text-tertiary;
  font-size: 11px;
  line-height: 18px;
}

.commit-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.copy-sha-btn {
  flex: none;
  border: 0;
  background: transparent;
  padding: 2px 4px;
  border-radius: 4px;
  color: $color-text-tertiary;
  cursor: pointer;

  &:hover {
    color: $color-primary;
    background: $color-bg-hover;
  }
}
</style>
