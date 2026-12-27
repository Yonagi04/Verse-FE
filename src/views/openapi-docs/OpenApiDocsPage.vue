<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import {
  isGuideDocId,
  OPENAPI_GUIDE_ITEMS,
} from '@/data/openapiDocs'
import { useOpenApiDocsCatalog } from '@/composables/useOpenApiDocsCatalog'
import { OPENAPI_KEY_PATTERN } from '@/api/openapiDebugger'
import type { OpenApiGuideId } from '@/types/openapiDocs'
import DocsHeader from './components/DocsHeader.vue'
import DocsSidebar from './components/DocsSidebar.vue'
import DocsGuideView from './components/DocsGuideView.vue'
import DocsEndpointView from './components/DocsEndpointView.vue'
import DocsTryItPanel from './components/DocsTryItPanel.vue'

const SESSION_API_KEY_STORAGE = 'verse_openapi_docs_session_key'
const SESSION_BASE_URL_STORAGE = 'verse_openapi_docs_session_base_url'
const DEFAULT_DOC_ID = 'get-current-identity'

const route = useRoute()
const router = useRouter()
const {
  endpoints,
  source: catalogSource,
  loading: catalogLoading,
  loadError: catalogError,
  findEndpoint,
  syncFromBackend,
} = useOpenApiDocsCatalog()

const contentScrollRef = ref<HTMLElement | null>(null)
const tryPanelRef = ref<InstanceType<typeof DocsTryItPanel> | null>(null)
const drawerTryPanelRef = ref<InstanceType<typeof DocsTryItPanel> | null>(null)

const isCompactViewport = ref(false)
const isNarrowDebugger = ref(false)
const mobileSidebarOpen = ref(false)
const debuggerOpen = ref(true)

const apiKey = ref(readSessionValue(SESSION_API_KEY_STORAGE))
const baseUrl = ref(readSessionValue(SESSION_BASE_URL_STORAGE))
const sharedPathParams = reactive<Record<string, string>>({})

function readSessionValue(key: string): string {
  try {
    return window.sessionStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function writeSessionValue(key: string, value: string) {
  try {
    if (value) {
      window.sessionStorage.setItem(key, value)
    } else {
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // 忽略无痕/受限环境下的 sessionStorage 异常
  }
}

watch(apiKey, (val) => writeSessionValue(SESSION_API_KEY_STORAGE, val))
watch(baseUrl, (val) => writeSessionValue(SESSION_BASE_URL_STORAGE, val))

const routeDocId = computed(() => {
  const param = route.params.docId
  return typeof param === 'string' && param.trim() ? param.trim() : DEFAULT_DOC_ID
})

const activeEndpoint = computed(() => findEndpoint(routeDocId.value))

const activeGuideId = computed<OpenApiGuideId>(() => {
  if (isGuideDocId(routeDocId.value)) return routeDocId.value
  return 'guide-quickstart'
})

const activeDocId = computed(() => {
  if (activeEndpoint.value) return activeEndpoint.value.id
  return activeGuideId.value
})

const hasApiKey = computed(() => apiKey.value.trim().length > 0)
const apiKeyValidFormat = computed(() => OPENAPI_KEY_PATTERN.test(apiKey.value.trim()))

let previousDocumentTitle = ''

watch(
  activeDocId,
  () => {
    const ep = activeEndpoint.value
    if (ep) {
      document.title = `${ep.title} · Verse 开放平台文档`
    } else {
      const guide = OPENAPI_GUIDE_ITEMS.find((item) => item.id === activeGuideId.value)
      document.title = guide ? `${guide.title} · Verse 开放平台文档` : 'Verse 开放平台文档'
    }
    void nextTick(() => {
      contentScrollRef.value?.scrollTo({ top: 0 })
    })
  },
  { immediate: true },
)

function selectDoc(docId: string) {
  mobileSidebarOpen.value = false
  if (docId === activeDocId.value) return
  void router.push(`/docs/openapi/${encodeURIComponent(docId)}`)
}

function handleUpdateSharedPathParam(key: string, value: string) {
  sharedPathParams[key] = value
}

function handleFocusKey() {
  debuggerOpen.value = true
  void nextTick(() => {
    if (isNarrowDebugger.value) {
      drawerTryPanelRef.value?.focusKeyInput()
    } else {
      tryPanelRef.value?.focusKeyInput()
    }
  })
}

function handleFillRequestBody(jsonText: string) {
  debuggerOpen.value = true
  void nextTick(() => {
    if (isNarrowDebugger.value) {
      drawerTryPanelRef.value?.setBodyText(jsonText)
    } else {
      tryPanelRef.value?.setBodyText(jsonText)
    }
  })
}

let sidebarMedia: MediaQueryList | null = null
let debuggerMedia: MediaQueryList | null = null

function onSidebarMediaChange(e: MediaQueryListEvent | MediaQueryList) {
  isCompactViewport.value = e.matches
  if (!e.matches) mobileSidebarOpen.value = false
}

function onDebuggerMediaChange(e: MediaQueryListEvent | MediaQueryList) {
  isNarrowDebugger.value = e.matches
  debuggerOpen.value = !e.matches
}

onMounted(() => {
  previousDocumentTitle = document.title
  void syncFromBackend()
  sidebarMedia = window.matchMedia('(max-width: 1024px)')
  debuggerMedia = window.matchMedia('(max-width: 1260px)')
  onSidebarMediaChange(sidebarMedia)
  onDebuggerMediaChange(debuggerMedia)
  sidebarMedia.addEventListener('change', onSidebarMediaChange)
  debuggerMedia.addEventListener('change', onDebuggerMediaChange)
})

onBeforeUnmount(() => {
  sidebarMedia?.removeEventListener('change', onSidebarMediaChange)
  debuggerMedia?.removeEventListener('change', onDebuggerMediaChange)
  if (previousDocumentTitle) {
    document.title = previousDocumentTitle
  }
})
</script>

<template>
  <a-config-provider :locale="zhCN" :auto-insert-space-in-button="false">
    <div class="openapi-docs-shell">
      <DocsHeader
        :has-api-key="hasApiKey"
        :api-key-valid-format="apiKeyValidFormat"
        :debugger-open="debuggerOpen"
        :is-compact-viewport="isCompactViewport"
        :catalog-source="catalogSource"
        :catalog-loading="catalogLoading"
        :catalog-error="catalogError"
        :endpoint-count="endpoints.length"
        @select-doc="selectDoc"
        @focus-key="handleFocusKey"
        @toggle-sidebar="mobileSidebarOpen = !mobileSidebarOpen"
        @toggle-debugger="debuggerOpen = !debuggerOpen"
        @refresh-spec="syncFromBackend(true)"
      />

      <div
        class="docs-workspace"
        :class="{
          'hide-sidebar': isCompactViewport,
          'hide-debugger': isNarrowDebugger || !debuggerOpen,
        }"
      >
        <div v-if="!isCompactViewport" class="workspace-sidebar">
          <DocsSidebar :active-doc-id="activeDocId" @select="selectDoc" />
        </div>

        <main ref="contentScrollRef" class="workspace-main" data-popup-container>
          <DocsEndpointView
            v-if="activeEndpoint"
            :endpoint="activeEndpoint"
            @select-doc="selectDoc"
            @fill-request-body="handleFillRequestBody"
          />
          <DocsGuideView
            v-else
            :guide-id="activeGuideId"
            @select-doc="selectDoc"
          />
        </main>

        <div v-if="!isNarrowDebugger && debuggerOpen" class="workspace-debugger">
          <DocsTryItPanel
            ref="tryPanelRef"
            v-model:api-key="apiKey"
            v-model:base-url="baseUrl"
            :endpoint="activeEndpoint"
            :shared-path-params="sharedPathParams"
            @update-shared-path-param="handleUpdateSharedPathParam"
            @select-doc="selectDoc"
          />
        </div>
      </div>

      <!-- 窄屏左侧目录抽屉 -->
      <a-drawer
        v-model:open="mobileSidebarOpen"
        placement="left"
        :width="284"
        :body-style="{ padding: '0' }"
        title="Verse 开放平台目录"
      >
        <DocsSidebar :active-doc-id="activeDocId" @select="selectDoc" />
      </a-drawer>

      <!-- 中小屏右侧调试台抽屉 -->
      <a-drawer
        v-if="isNarrowDebugger"
        v-model:open="debuggerOpen"
        placement="right"
        :width="440"
        :body-style="{ padding: '0' }"
        title="在线调试与代码示例"
      >
        <DocsTryItPanel
          ref="drawerTryPanelRef"
          v-model:api-key="apiKey"
          v-model:base-url="baseUrl"
          :endpoint="activeEndpoint"
          :shared-path-params="sharedPathParams"
          @update-shared-path-param="handleUpdateSharedPathParam"
          @select-doc="selectDoc"
        />
      </a-drawer>
    </div>
  </a-config-provider>
</template>

<style lang="scss" scoped>
.openapi-docs-shell {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: $color-bg-canvas;
  color: $color-text-primary;
}

.docs-workspace {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 272px minmax(0, 1fr) 448px;

  &.hide-sidebar {
    grid-template-columns: minmax(0, 1fr) 448px;
  }

  &.hide-debugger {
    grid-template-columns: 272px minmax(0, 1fr);
  }

  &.hide-sidebar.hide-debugger {
    grid-template-columns: minmax(0, 1fr);
  }
}

.workspace-sidebar,
.workspace-debugger {
  min-height: 0;
  min-width: 0;
  height: 100%;
}

.workspace-main {
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  background: $color-bg-canvas;
}

@media (max-width: 1440px) {
  .docs-workspace:not(.hide-debugger):not(.hide-sidebar) {
    grid-template-columns: 252px minmax(0, 1fr) 416px;
  }
}
</style>
