<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Icon, {
  ApiOutlined,
  DesktopOutlined,
  KeyOutlined,
  MenuOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons-vue'
import { useThemeStore } from '@/stores/theme'
import { useOpenApiDocsCatalog, type OpenApiCatalogSource } from '@/composables/useOpenApiDocsCatalog'
import type { OpenApiSearchResult } from '@/data/openapiDocs'
import type { ThemeMode } from '@/utils/appearance'

const props = defineProps<{
  hasApiKey: boolean
  apiKeyValidFormat: boolean
  debuggerOpen: boolean
  isCompactViewport: boolean
  catalogSource: OpenApiCatalogSource
  catalogLoading: boolean
  catalogError: string | null
  endpointCount: number
}>()

const emit = defineEmits<{
  (e: 'select-doc', docId: string): void
  (e: 'focus-key'): void
  (e: 'toggle-sidebar'): void
  (e: 'toggle-debugger'): void
  (e: 'refresh-spec'): void
}>()

const themeStore = useThemeStore()
const { searchDocs } = useOpenApiDocsCatalog()
const searchQuery = ref('')
const searchFocused = ref(false)
const activeResultIndex = ref(0)
const searchWrapRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)

const searchResults = computed(() => searchDocs(searchQuery.value))
const dropdownVisible = computed(() => searchFocused.value && searchQuery.value.trim().length > 0)

const nextThemeMode = computed<{ mode: ThemeMode; label: string }>(() => {
  if (themeStore.mode === 'light') return { mode: 'dark', label: '当前浅色，点击切换深色' }
  if (themeStore.mode === 'dark') return { mode: 'auto', label: '当前深色，点击切换跟随系统' }
  return { mode: 'light', label: '当前跟随系统，点击切换浅色' }
})

function cycleTheme() {
  themeStore.setMode(nextThemeMode.value.mode)
}

function selectResult(item: OpenApiSearchResult) {
  emit('select-doc', item.id)
  searchQuery.value = ''
  searchFocused.value = false
  activeResultIndex.value = 0
}

function handleSearchKeydown(event: KeyboardEvent) {
  const list = searchResults.value
  if (event.key === 'Escape') {
    searchFocused.value = false
    searchInputRef.value?.blur()
    return
  }
  if (!list.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeResultIndex.value = (activeResultIndex.value + 1) % list.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeResultIndex.value = (activeResultIndex.value - 1 + list.length) % list.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const picked = list[activeResultIndex.value] ?? list[0]
    if (picked) selectResult(picked)
  }
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchInputRef.value?.focus()
    searchFocused.value = true
  }
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as Node | null
  if (searchWrapRef.value && target && !searchWrapRef.value.contains(target)) {
    searchFocused.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <header class="docs-header">
    <div class="header-left">
      <button
        v-if="isCompactViewport"
        type="button"
        class="icon-btn"
        aria-label="打开接口分类菜单"
        @click="emit('toggle-sidebar')"
      >
        <MenuOutlined />
      </button>

      <button
        type="button"
        class="brand-button"
        aria-label="Verse 开放平台文档首页"
        @click="emit('select-doc', 'guide-quickstart')"
      >
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none">
            <path d="M3.5 5H8.3L12 15.8L15.7 5H20.5L14.2 19.5H9.8L3.5 5Z" fill="currentColor" />
          </svg>
        </span>
        <span class="brand-word">Verse</span>
        <span class="brand-divider" aria-hidden="true">/</span>
        <span class="brand-sub">开放平台文档</span>
        <span class="version-pill">OpenAPI v1</span>
      </button>
    </div>

    <div ref="searchWrapRef" class="header-search">
      <label class="search-box" aria-label="搜索开放平台接口文档">
        <SearchOutlined class="search-icon" />
        <input
          ref="searchInputRef"
          v-model="searchQuery"
          type="search"
          class="search-input"
          placeholder="搜索接口名称、路径或 Scope…"
          @focus="searchFocused = true"
          @input="activeResultIndex = 0"
          @keydown="handleSearchKeydown"
        />
        <kbd class="search-kbd">Ctrl K</kbd>
      </label>

      <div v-if="dropdownVisible" class="search-dropdown" role="listbox" aria-label="搜索结果">
        <template v-if="searchResults.length">
          <button
            v-for="(item, idx) in searchResults"
            :key="item.id"
            type="button"
            role="option"
            class="search-item"
            :class="{ active: idx === activeResultIndex }"
            :aria-selected="idx === activeResultIndex"
            @mouseenter="activeResultIndex = idx"
            @click="selectResult(item)"
          >
            <div class="search-item-top">
              <span
                v-if="item.method"
                class="method-tag"
                :class="`m-${item.method.toLowerCase()}`"
              >
                {{ item.method }}
              </span>
              <span v-else class="guide-tag">指南</span>
              <strong class="search-item-title">{{ item.title }}</strong>
              <span class="search-item-cat">{{ item.categoryName }}</span>
            </div>
            <div class="search-item-sub">{{ item.subtitle }}</div>
          </button>
        </template>
        <div v-else class="search-empty">未找到与「{{ searchQuery }}」匹配的文档或接口</div>
      </div>
    </div>

    <div class="header-right">
      <a-tooltip
        :title="
          props.catalogSource === 'live'
            ? `已同步后端实时 OpenAPI 3.0 契约（共 ${props.endpointCount} 个接口），点击重新拉取`
            : `当前展示本地快照${props.catalogError ? `（${props.catalogError}）` : ''}，点击重试同步后端契约`
        "
        placement="bottomRight"
      >
        <button
          type="button"
          class="sync-status-pill"
          :class="{ live: props.catalogSource === 'live', loading: props.catalogLoading }"
          :disabled="props.catalogLoading"
          @click="emit('refresh-spec')"
        >
          <ReloadOutlined :spin="props.catalogLoading" />
          <span>{{ props.catalogSource === 'live' ? `实时契约 · ${props.endpointCount}` : '离线快照' }}</span>
        </button>
      </a-tooltip>

      <button
        type="button"
        class="key-status-pill"
        :class="{ ready: props.hasApiKey && props.apiKeyValidFormat, warn: props.hasApiKey && !props.apiKeyValidFormat }"
        title="点击定位到调试台 OpenAPI Key 输入框"
        @click="emit('focus-key')"
      >
        <KeyOutlined />
        <span>
          {{ !props.hasApiKey ? '配置 Key' : props.apiKeyValidFormat ? 'Key 已就绪' : 'Key 格式待核对' }}
        </span>
      </button>

      <button
        type="button"
        class="debugger-toggle-btn"
        :class="{ active: props.debuggerOpen }"
        :aria-pressed="props.debuggerOpen"
        title="展开或收起右侧在线调试台"
        @click="emit('toggle-debugger')"
      >
        <ApiOutlined />
        <span>调试台</span>
      </button>

      <a-tooltip :title="nextThemeMode.label" placement="bottomRight">
        <button
          type="button"
          class="icon-btn"
          :aria-label="nextThemeMode.label"
          @click="cycleTheme"
        >
          <Icon v-if="themeStore.mode === 'light'" view-box="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </Icon>
          <Icon v-else-if="themeStore.mode === 'dark'" view-box="0 0 24 24" aria-hidden="true">
            <path d="M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          </Icon>
          <DesktopOutlined v-else aria-hidden="true" />
        </button>
      </a-tooltip>

      <router-link to="/profile?panel=openapi-keys" custom v-slot="{ href }">
        <a class="console-link" :href="href">管理密钥</a>
      </router-link>
    </div>
  </header>
</template>

<style lang="scss" scoped>
.docs-header {
  height: 58px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 18px;
  background: $color-bg;
  border-bottom: 1px solid $color-border;
  position: relative;
  z-index: 30;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.brand-button {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 4px 6px 4px 0;
  border: 0;
  border-radius: $radius-button;
  background: transparent;
  cursor: pointer;
  color: $color-text-primary;
  text-align: left;

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 2px;
  }
}

.brand-mark {
  width: 30px;
  height: 30px;
  display: inline-grid;
  place-items: center;
  border-radius: $radius-button;
  background: $color-primary-solid;
  color: $color-on-primary;
  box-shadow: 0 2px 8px theme-alpha('link', 0.24);
  flex-shrink: 0;
}

.brand-word {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.3px;
  color: $color-text-primary;
}

.brand-divider {
  color: $color-text-tertiary;
  font-size: 14px;
}

.brand-sub {
  font-size: 14px;
  font-weight: 500;
  color: $color-text-secondary;
  white-space: nowrap;
}

.version-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: $color-primary-bg;
  border: 1px solid theme-alpha('link', 0.25);
  color: $color-primary;
  font-size: 11px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.header-search {
  position: relative;
  flex: 1;
  max-width: 440px;
  min-width: 160px;
}

.search-box {
  height: 36px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px 0 12px;
  border: 1px solid $color-border-input;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;

  &:focus-within {
    background: $color-bg;
    border-color: $color-primary;
    box-shadow: 0 0 0 2px theme-alpha('link', 0.15);
  }
}

.search-icon {
  color: $color-text-tertiary;
  font-size: 14px;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: $color-text-primary;
  font-size: 13px;
  outline: none;

  &::placeholder {
    color: $color-text-tertiary;
  }
}

.search-kbd {
  padding: 1px 6px;
  border: 1px solid $color-border;
  border-radius: 4px;
  background: $color-bg;
  color: $color-text-tertiary;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  flex-shrink: 0;
}

.search-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 420px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg-elevated;
  box-shadow: $shadow-light;
  z-index: 60;
}

.search-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  border: 0;
  border-radius: $radius-input;
  background: transparent;
  text-align: left;
  cursor: pointer;

  &.active,
  &:hover {
    background: $color-primary-bg;
  }
}

.search-item-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.search-item-title {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-item-cat {
  font-size: 11px;
  color: $color-text-tertiary;
  flex-shrink: 0;
}

.search-item-sub {
  font-size: 11.5px;
  color: $color-text-secondary;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-empty {
  padding: 18px 12px;
  text-align: center;
  font-size: 13px;
  color: $color-text-secondary;
}

.method-tag,
.guide-tag {
  display: inline-block;
  min-width: 44px;
  padding: 1px 5px;
  border-radius: 4px;
  text-align: center;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 700;
  flex-shrink: 0;
}

.guide-tag {
  background: $color-bg-secondary;
  color: $color-text-secondary;
}

.m-get { background: var(--verse-success-bg); color: $color-success; }
.m-post { background: $color-primary-bg; color: $color-primary; }
.m-put { background: var(--verse-warning-bg); color: $color-warning; }
.m-patch { background: var(--verse-adaptive-purple-bg, #f4f0ff); color: var(--verse-adaptive-purple, #722ed1); }
.m-delete { background: var(--verse-danger-bg); color: $color-danger; }

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.key-status-pill,
.debugger-toggle-btn,
.sync-status-pill {
  height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 11px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.15s, border-color 0.15s, background 0.15s;

  &:hover:not(:disabled) {
    color: $color-primary;
    border-color: theme-alpha('link', 0.4);
    background: $color-primary-bg;
  }

  &:disabled {
    opacity: 0.7;
    cursor: wait;
  }
}

.sync-status-pill.live {
  color: $color-primary;
  background: $color-primary-bg;
  border-color: theme-alpha('link', 0.3);
}

.key-status-pill.ready {
  color: $color-success;
  background: var(--verse-success-bg);
  border-color: theme-alpha('success', 0.35);
}

.key-status-pill.warn {
  color: $color-warning;
  background: var(--verse-warning-bg);
  border-color: theme-alpha('warning', 0.4);
}

.debugger-toggle-btn.active {
  color: $color-primary;
  background: $color-primary-bg;
  border-color: theme-alpha('link', 0.4);
}

.icon-btn {
  width: 32px;
  height: 32px;
  display: inline-grid;
  place-items: center;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: transparent;
  color: $color-text-secondary;
  font-size: 15px;
  cursor: pointer;

  &:hover {
    color: $color-text-primary;
    background: $color-bg-secondary;
  }
}

.console-link {
  height: 32px;
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  border-radius: $radius-button;
  background: $color-primary-solid;
  color: $color-on-primary;
  font-size: 12.5px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: filter 0.15s;

  &:hover {
    filter: brightness(1.08);
    color: $color-on-primary;
  }
}

@media (max-width: 960px) {
  .brand-divider,
  .version-pill,
  .search-kbd,
  .console-link,
  .sync-status-pill span {
    display: none;
  }
}

@media (max-width: 680px) {
  .docs-header {
    padding: 0 12px;
    gap: 8px;
  }

  .brand-sub,
  .key-status-pill span {
    display: none;
  }
}
</style>
