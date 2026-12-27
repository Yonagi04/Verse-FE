<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BookOutlined,
  DownOutlined,
  FilterOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import { OPENAPI_GUIDE_ITEMS } from '@/data/openapiDocs'
import { useOpenApiDocsCatalog } from '@/composables/useOpenApiDocsCatalog'
import type { OpenApiGuideId, OpenApiHttpMethod } from '@/types/openapiDocs'

const props = defineProps<{
  activeDocId: string
}>()

const emit = defineEmits<{
  (e: 'select', docId: string): void
}>()

const { categories, endpoints } = useOpenApiDocsCatalog()
const filterKeyword = ref('')
const collapsedGroups = ref<Record<string, boolean>>({})

const activeEndpointCategoryId = computed(() => {
  const matched = endpoints.value.find((ep) => ep.id === props.activeDocId)
  return matched?.categoryId ?? null
})

watch(
  activeEndpointCategoryId,
  (categoryId) => {
    if (categoryId && collapsedGroups.value[categoryId]) {
      collapsedGroups.value = { ...collapsedGroups.value, [categoryId]: false }
    }
  },
  { immediate: true },
)

const filteredCategories = computed(() => {
  const q = filterKeyword.value.trim().toLowerCase()
  if (!q) return categories.value
  return categories.value.map((category) => {
    const categoryMatched =
      category.name.toLowerCase().includes(q) || category.subtitle.toLowerCase().includes(q)
    const endpoints = categoryMatched
      ? category.endpoints
      : category.endpoints.filter(
          (ep) =>
            ep.title.toLowerCase().includes(q) ||
            ep.path.toLowerCase().includes(q) ||
            ep.method.toLowerCase().includes(q) ||
            ep.scope.toLowerCase().includes(q),
        )
    return { ...category, endpoints }
  }).filter((category) => category.endpoints.length > 0)
})

function isGroupExpanded(categoryId: string): boolean {
  if (filterKeyword.value.trim()) return true
  return !collapsedGroups.value[categoryId]
}

function toggleGroup(categoryId: string) {
  collapsedGroups.value = {
    ...collapsedGroups.value,
    [categoryId]: !collapsedGroups.value[categoryId],
  }
}

function shortMethod(method: OpenApiHttpMethod): string {
  return method === 'DELETE' ? 'DEL' : method
}

function guideIcon(id: OpenApiGuideId) {
  switch (id) {
    case 'guide-quickstart':
      return BookOutlined
    case 'guide-scopes':
      return SafetyCertificateOutlined
    case 'guide-errors':
      return WarningOutlined
  }
}
</script>

<template>
  <aside class="docs-sidebar" aria-label="开放平台接口目录">
    <div class="sidebar-filter">
      <FilterOutlined class="filter-icon" />
      <input
        v-model="filterKeyword"
        type="text"
        class="filter-input"
        placeholder="筛选分类或接口…"
        aria-label="筛选分类或接口"
      />
    </div>

    <nav class="sidebar-scroll">
      <section v-if="!filterKeyword.trim()" class="nav-section">
        <div class="section-label">接入指南</div>
        <button
          v-for="guide in OPENAPI_GUIDE_ITEMS"
          :key="guide.id"
          type="button"
          class="guide-item"
          :class="{ active: activeDocId === guide.id }"
          :aria-current="activeDocId === guide.id ? 'page' : undefined"
          @click="emit('select', guide.id)"
        >
          <component :is="guideIcon(guide.id)" class="guide-icon" />
          <span class="guide-title">{{ guide.title }}</span>
        </button>
      </section>

      <section class="nav-section">
        <div class="section-label">
          <span>API 接口目录</span>
          <span class="total-badge">{{ endpoints.length }}</span>
        </div>

        <div v-if="!filteredCategories.length" class="empty-filter">
          未找到匹配的接口分类
        </div>

        <div v-for="category in filteredCategories" :key="category.id" class="category-group">
          <button
            type="button"
            class="category-trigger"
            :aria-expanded="isGroupExpanded(category.id)"
            @click="toggleGroup(category.id)"
          >
            <DownOutlined v-if="isGroupExpanded(category.id)" class="chevron" />
            <RightOutlined v-else class="chevron" />
            <span class="category-name">{{ category.name }}</span>
            <span class="category-count">{{ category.endpoints.length }}</span>
          </button>

          <div v-show="isGroupExpanded(category.id)" class="endpoint-list">
            <button
              v-for="ep in category.endpoints"
              :key="ep.id"
              type="button"
              class="endpoint-item"
              :class="{ active: activeDocId === ep.id }"
              :aria-current="activeDocId === ep.id ? 'page' : undefined"
              :title="`${ep.method} ${ep.path}`"
              @click="emit('select', ep.id)"
            >
              <span class="method-pill" :class="`m-${ep.method.toLowerCase()}`">
                {{ shortMethod(ep.method) }}
              </span>
              <span class="endpoint-title">{{ ep.title }}</span>
            </button>
          </div>
        </div>
      </section>
    </nav>
  </aside>
</template>

<style lang="scss" scoped>
.docs-sidebar {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: $color-bg-sidebar;
  border-right: 1px solid $color-border;
  min-width: 0;
}

.sidebar-filter {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 12px 8px;
  padding: 0 10px;
  height: 32px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg-secondary;

  &:focus-within {
    border-color: $color-primary;
    background: $color-bg;
  }
}

.filter-icon {
  color: $color-text-tertiary;
  font-size: 12px;
  flex-shrink: 0;
}

.filter-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: $color-text-primary;
  font-size: 12.5px;
  outline: none;

  &::placeholder {
    color: $color-text-tertiary;
  }
}

.sidebar-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 10px 24px;
}

.nav-section {
  & + & {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid $color-border;
  }
}

.section-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: $color-text-tertiary;
  text-transform: uppercase;
}

.total-badge {
  padding: 0 6px;
  border-radius: 999px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 11px;
  font-weight: 600;
}

.guide-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  margin: 2px 0;
  border: 0;
  border-radius: $radius-input;
  background: transparent;
  color: $color-text-secondary;
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;

  &:hover {
    background: $color-bg-hover;
    color: $color-text-primary;
  }

  &.active {
    background: $color-primary-bg;
    color: $color-primary;
    box-shadow: inset 3px 0 0 $color-primary;
  }
}

.guide-icon {
  font-size: 14px;
  flex-shrink: 0;
}

.guide-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-group {
  margin-bottom: 4px;
}

.category-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: $color-text-primary;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: $color-bg-hover;
  }
}

.chevron {
  font-size: 10px;
  color: $color-text-tertiary;
  flex-shrink: 0;
}

.category-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-count {
  font-size: 11px;
  font-weight: 500;
  color: $color-text-tertiary;
}

.endpoint-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 2px 0 4px 6px;
}

.endpoint-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: $color-text-secondary;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;

  &:hover {
    background: $color-bg-hover;
    color: $color-text-primary;
  }

  &.active {
    background: $color-primary-bg;
    color: $color-primary;
    font-weight: 500;
    box-shadow: inset 3px 0 0 $color-primary;
  }
}

.method-pill {
  width: 38px;
  padding: 1px 0;
  border-radius: 4px;
  text-align: center;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
  letter-spacing: 0.2px;

  &.m-get { background: var(--verse-success-bg); color: $color-success; }
  &.m-post { background: $color-primary-bg; color: $color-primary; }
  &.m-put { background: var(--verse-warning-bg); color: $color-warning; }
  &.m-patch { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
  &.m-delete { background: var(--verse-danger-bg); color: $color-danger; }
}

.endpoint-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty-filter {
  padding: 16px 8px;
  text-align: center;
  font-size: 12.5px;
  color: $color-text-tertiary;
}
</style>
