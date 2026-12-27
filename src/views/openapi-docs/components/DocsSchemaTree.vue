<script setup lang="ts">
import { ref } from 'vue'
import { DownOutlined, RightOutlined } from '@ant-design/icons-vue'
import type { OpenApiSchemaField } from '@/types/openapiDocs'

defineOptions({
  name: 'DocsSchemaTree',
})

const props = withDefaults(
  defineProps<{
    fields: ReadonlyArray<OpenApiSchemaField>
    mode?: 'request' | 'response'
    depth?: number
  }>(),
  {
    mode: 'response',
    depth: 0,
  },
)

const expandedMap = ref<Record<string, boolean>>({})

function isExpanded(fieldName: string): boolean {
  const explicit = expandedMap.value[fieldName]
  if (explicit !== undefined) return explicit
  // 默认展开第一层较紧凑的嵌套结构，更深层级按需展开保持阅读清爽
  return props.depth === 0 && props.fields.length <= 6
}

function toggleField(fieldName: string) {
  expandedMap.value = {
    ...expandedMap.value,
    [fieldName]: !isExpanded(fieldName),
  }
}
</script>

<template>
  <div class="schema-tree" :class="{ nested: depth > 0 }">
    <div v-for="field in fields" :key="field.name" class="schema-node">
      <div class="schema-row">
        <div class="schema-main">
          <div class="field-head">
            <button
              v-if="field.children?.length"
              type="button"
              class="expand-btn"
              :aria-expanded="isExpanded(field.name)"
              :aria-label="`展开或收起 ${field.name}`"
              @click="toggleField(field.name)"
            >
              <DownOutlined v-if="isExpanded(field.name)" />
              <RightOutlined v-else />
            </button>
            <span v-else class="expand-spacer" aria-hidden="true" />
            <code class="field-name">{{ field.name }}</code>
            <span class="field-type">{{ field.type }}</span>
            <span v-if="mode === 'request' && field.required" class="badge required">必填</span>
            <span v-else-if="mode === 'request'" class="badge optional">可选</span>
            <span v-if="field.nullable" class="badge nullable">可空</span>
          </div>
          <p class="field-desc">{{ field.description }}</p>
          <p v-if="field.constraints" class="field-constraints">
            <span>约束：</span>{{ field.constraints }}
          </p>
        </div>
      </div>

      <div v-if="field.children?.length && isExpanded(field.name)" class="schema-children">
        <DocsSchemaTree :fields="field.children" :mode="mode" :depth="depth + 1" />
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.schema-tree {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  overflow: hidden;

  &.nested {
    border: 0;
    border-radius: 0;
    background: transparent;
  }
}

.schema-node {
  border-bottom: 1px solid $color-border;

  &:last-child {
    border-bottom: 0;
  }
}

.schema-row {
  padding: 11px 14px;
  transition: background 0.12s;

  &:hover {
    background: $color-bg-hover;
  }
}

.schema-main {
  min-width: 0;
}

.field-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.expand-btn {
  width: 20px;
  height: 20px;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 1px solid $color-border;
  border-radius: 4px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 10px;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    color: $color-primary;
    border-color: theme-alpha('link', 0.45);
  }
}

.expand-spacer {
  width: 6px;
  flex-shrink: 0;
}

.field-name {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.field-type {
  padding: 1px 6px;
  border-radius: 4px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11.5px;
  color: $color-primary;
}

.badge {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.4;

  &.required {
    background: var(--verse-danger-bg);
    color: $color-danger;
  }

  &.optional {
    background: $color-bg-secondary;
    color: $color-text-tertiary;
  }

  &.nullable {
    background: var(--verse-warning-bg);
    color: $color-warning;
  }
}

.field-desc {
  margin: 5px 0 0 12px;
  font-size: 13px;
  line-height: 1.55;
  color: $color-text-secondary;
  overflow-wrap: anywhere;
}

.field-constraints {
  margin: 4px 0 0 12px;
  font-size: 12px;
  line-height: 1.5;
  color: $color-text-tertiary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow-wrap: anywhere;

  span {
    font-family: $font-family;
    color: $color-text-secondary;
  }
}

.schema-children {
  margin: 0 0 8px 22px;
  padding-left: 10px;
  border-left: 2px solid theme-alpha('link', 0.2);
}
</style>
