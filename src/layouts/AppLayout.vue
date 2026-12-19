<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { useUserStore } from '@/stores/user'
import { useWebSocketNotification } from '@/composables/useWebSocketNotification'
import SideMenu from './SideMenu.vue'
import TenantSwitcher from './TenantSwitcher.vue'
import SidebarUserArea from './SidebarUserArea.vue'
import {
  CloseOutlined,
  CrownOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  RocketOutlined,
} from '@ant-design/icons-vue'
import NotificationPopover from './NotificationPopover.vue'
import UpgradePlanModal from '@/components/UpgradePlanModal.vue'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { registerTenantContextRecovery } from '@/utils/tenantContextRecovery'
import { resolveHeaderPlanEntry } from '@/utils/tenantPlanEntry'
import { message } from 'ant-design-vue'

const themeStore = useThemeStore()
const userStore = useUserStore()
const tenantStore = useTenantStore()
const tenantPlanStore = useTenantPlanStore()
const router = useRouter()
// Playground 采用铺满内容区的工作台布局，其他页面保持原有间距。
const isPlayground = computed(() => router.currentRoute.value.path === '/playground')
const isNarrow = ref(false)
const mobileDrawerOpen = ref(false)
const dismissedPlanCardKeys = ref<Record<string, boolean>>({})
const { connect, disconnect } = useWebSocketNotification()

const headerPlanEntry = computed(() =>
  resolveHeaderPlanEntry(tenantPlanStore.currentTier, tenantPlanStore.planExpireAt),
)

const siderPlanCardKey = computed(() => {
  const tenantId = tenantStore.currentTenantId
  if (!tenantId || !tenantPlanStore.plan) return null
  return `verse_sider_plan_dismissed:${tenantId}:${tenantPlanStore.currentTier}`
})

const showSidebarPlanCard = computed(() => {
  if (!tenantPlanStore.showUpgradeEntry) return false
  const key = siderPlanCardKey.value
  if (!key) return true
  if (dismissedPlanCardKeys.value[key]) return false
  try {
    return window.localStorage.getItem(key) !== '1'
  } catch {
    return true
  }
})

function dismissSidebarPlanCard() {
  const key = siderPlanCardKey.value
  if (!key) return
  dismissedPlanCardKeys.value = { ...dismissedPlanCardKeys.value, [key]: true }
  try {
    window.localStorage.setItem(key, '1')
  } catch {
    // 忽略受限环境下的本地存储写入异常，本次会话内仍保持关闭。
  }
}

// 登录后连接 WebSocket，登出时断开
watch(() => userStore.token, (token) => {
  disconnect()
  if (token) {
    connect()
  } else {
    disconnect()
    tenantPlanStore.reset()
  }
}, { immediate: true })

// 当前租户变化时自动拉取租户套餐与实时配额
watch(() => [userStore.token, tenantStore.currentTenantId] as const, ([token, tenantId]) => {
  if (token && tenantId) {
    void tenantPlanStore.fetchPlan(tenantId)
  } else {
    tenantPlanStore.reset()
  }
}, { immediate: true })

let unregisterRecovery: (() => void) | null = null
let narrowViewport: MediaQueryList | null = null
function collapseOnNarrowViewport(event: MediaQueryListEvent | MediaQueryList) {
  isNarrow.value = event.matches
  mobileDrawerOpen.value = false
  themeStore.setSidebarCollapsed(event.matches)
}
watch(mobileDrawerOpen, (open) => {
  if (isNarrow.value) themeStore.setSidebarCollapsed(!open)
})
watch(() => router.currentRoute.value.fullPath, () => { mobileDrawerOpen.value = false })
onMounted(() => {
  narrowViewport = window.matchMedia('(max-width: 760px)')
  collapseOnNarrowViewport(narrowViewport)
  narrowViewport.addEventListener('change', collapseOnNarrowViewport)
  unregisterRecovery = registerTenantContextRecovery(async () => {
    await tenantStore.initialize(true)
    message.warning('租户上下文已变化，已为你恢复到当前工作空间')
    if (router.currentRoute.value.name !== 'UserCenter' && router.currentRoute.value.meta.accountScoped !== true) await router.replace('/dashboard')
  })
})
onUnmounted(() => {
  disconnect()
  narrowViewport?.removeEventListener('change', collapseOnNarrowViewport)
  unregisterRecovery?.()
})
</script>

<template>
  <a-layout style="height: 100vh">
    <a-layout-sider
      v-if="!isNarrow"
      v-model:collapsed="themeStore.sidebarCollapsed"
      :trigger="null"
      collapsible
      :width="240"
      :collapsed-width="80"
      theme="light"
      class="app-sider"
    >
      <div class="brand-row">
        <a-tooltip v-if="themeStore.sidebarCollapsed" title="展开侧边栏" placement="right">
          <button
            type="button"
            class="brand-expand"
            aria-label="展开侧边栏"
            @click="themeStore.toggleSidebar()"
          >
            <span class="brand-mark">V</span>
          </button>
        </a-tooltip>
        <template v-else>
          <div class="brand-lockup" aria-label="Verse">
            <span class="brand-mark">V</span>
            <span class="brand-word">Verse</span>
          </div>
          <a-tooltip title="折叠侧边栏" placement="right">
            <button
              type="button"
              class="collapse-control"
              aria-label="折叠侧边栏"
              @click="themeStore.toggleSidebar()"
            >
              <MenuFoldOutlined />
            </button>
          </a-tooltip>
        </template>
      </div>
      <TenantSwitcher />
      <div class="sider-menu-wrap">
        <SideMenu />
      </div>
      <div v-if="showSidebarPlanCard" class="sider-plan-wrap" :class="{ collapsed: themeStore.sidebarCollapsed }">
        <a-tooltip v-if="themeStore.sidebarCollapsed" :title="`${tenantPlanStore.planDisplayName} · 升级方案`" placement="right">
          <button type="button" class="sider-plan-icon-btn" aria-label="升级方案" @click="tenantPlanStore.openUpgradeModal()">
            <RocketOutlined />
          </button>
        </a-tooltip>
        <div v-else class="sider-plan-card">
          <div class="sider-plan-head">
            <span class="sider-plan-name">
              <CrownOutlined v-if="tenantPlanStore.currentTier === 'STANDARD'" />
              <RocketOutlined v-else />
              {{ tenantPlanStore.planDisplayName }}
            </span>
            <div class="sider-plan-head-right">
              <span v-if="tenantPlanStore.hasSoftLocks" class="sider-soft-lock-dot">已超限</span>
              <button
                type="button"
                class="sider-plan-close"
                aria-label="关闭升级提示"
                title="关闭"
                @click="dismissSidebarPlanCard"
              >
                <CloseOutlined />
              </button>
            </div>
          </div>
          <p class="sider-plan-desc">
            {{ tenantPlanStore.currentTier === 'FREE' ? '升级解锁多模态、调用审计与租户成本管控' : '升级尊享版解锁无限管理员、短信对账与 365 天留存' }}
          </p>
          <a-button type="primary" size="small" block @click="tenantPlanStore.openUpgradeModal()">
            升级方案
          </a-button>
        </div>
      </div>
      <SidebarUserArea />
    </a-layout-sider>
    <a-drawer v-model:open="mobileDrawerOpen" placement="left" :width="260" :closable="false"
      :body-style="{ padding: '0', display: 'flex', flexDirection: 'column' }" title="Verse 导航">
      <div class="mobile-nav">
        <TenantSwitcher />
        <div class="sider-menu-wrap"><SideMenu /></div>
        <div v-if="showSidebarPlanCard" class="sider-plan-wrap">
          <div class="sider-plan-card">
            <div class="sider-plan-head">
              <span class="sider-plan-name"><RocketOutlined /> {{ tenantPlanStore.planDisplayName }}</span>
              <button
                type="button"
                class="sider-plan-close"
                aria-label="关闭升级提示"
                title="关闭"
                @click="dismissSidebarPlanCard"
              >
                <CloseOutlined />
              </button>
            </div>
            <a-button type="primary" size="small" block @click="mobileDrawerOpen = false; tenantPlanStore.openUpgradeModal()">
              升级方案
            </a-button>
          </div>
        </div>
        <SidebarUserArea />
      </div>
    </a-drawer>
    <a-layout>
      <a-layout-header class="header">
        <button v-if="isNarrow" type="button" class="mobile-menu-button" aria-label="打开导航"
          @click="mobileDrawerOpen = true"><MenuOutlined /></button>
        <div class="header-right">
          <button
            v-if="tenantPlanStore.showPlanManagementEntry"
            type="button"
            class="header-upgrade-btn"
            :title="headerPlanEntry.hint"
            :aria-label="headerPlanEntry.hint"
            :class="{
              'is-premium-target': tenantPlanStore.currentTier === 'STANDARD' || tenantPlanStore.currentTier === 'PREMIUM',
              'has-soft-lock': tenantPlanStore.hasSoftLocks,
            }"
            @click="tenantPlanStore.openUpgradeModal()"
          >
            <CrownOutlined v-if="tenantPlanStore.currentTier !== 'FREE'" class="upgrade-icon" />
            <RocketOutlined v-else class="upgrade-icon" />
            <span>{{ headerPlanEntry.label }}</span>
            <span v-if="tenantPlanStore.hasSoftLocks" class="upgrade-alert-pill">超限</span>
            <span v-else-if="headerPlanEntry.badge" class="upgrade-alert-pill">{{ headerPlanEntry.badge }}</span>
          </button>
          <NotificationPopover />
        </div>
      </a-layout-header>
      <a-layout-content class="content" :class="{ 'workbench-content': isPlayground }" data-popup-container>
        <slot />
      </a-layout-content>
    </a-layout>
    <UpgradePlanModal />
  </a-layout>
</template>

<style lang="scss" scoped>
// ========== Sider ==========
.app-sider {
  position: relative;
  z-index: 1;
  background: $color-bg-sidebar !important;
  border-right: 1px solid $color-border;

  :deep(.ant-layout-sider-children) {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
}

// ========== Brand ==========
.brand-row {
  height: $header-height;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px 0 16px;
  flex-shrink: 0;
}

.brand-lockup {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-mark {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  flex: 0 0 30px;
  border-radius: $radius-button;
  background: $color-primary-solid;
  color: $color-on-primary;
  font-size: 16px;
  font-weight: 600;
  line-height: 1;
  box-shadow: 0 2px 8px theme-alpha('link', 0.2);
}

.brand-word {
  color: $color-text-primary;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0.4px;
  white-space: nowrap;
}

.brand-expand,
.collapse-control {
  border: 0;
  background: transparent;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 2px;
  }
}

.brand-expand {
  padding: 0;
  border-radius: $radius-button;
}

.collapse-control {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: $radius-button;
  color: $color-text-secondary;
  font-size: 16px;
  transition: color 0.15s, background 0.15s;

  &:hover {
    color: $color-text-primary;
    background: $color-bg-secondary;
  }
}

.app-sider.ant-layout-sider-collapsed .brand-row {
  justify-content: center;
  padding: 0;
}

// ========== Menu wrapper ==========
.sider-menu-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}
.mobile-nav { display: flex; flex-direction: column; min-height: 100%; }
.mobile-menu-button { width: 36px; height: 36px; border: 0; border-radius: $radius-button; background: transparent; color: $color-text-primary; cursor: pointer; }
.mobile-menu-button:focus-visible { outline: 2px solid $color-primary; }

// ========== Sidebar Plan Card ==========
.sider-plan-wrap {
  padding: 8px 12px;
  flex-shrink: 0;

  &.collapsed {
    display: flex;
    justify-content: center;
    padding: 8px 0;
  }
}

.sider-plan-icon-btn {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border: 1px solid theme-alpha('link', 0.28);
  border-radius: $radius-button;
  background: theme-alpha('link', 0.08);
  color: $color-primary;
  font-size: 16px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: theme-alpha('link', 0.16);
  }
}

.sider-plan-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: $radius-card;
  background: theme-alpha('link', 0.05);
  border: 1px solid theme-alpha('link', 0.2);
}

.sider-plan-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sider-plan-head-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sider-plan-close {
  width: 20px;
  height: 20px;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: $color-text-tertiary;
  font-size: 11px;
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease;

  &:hover {
    color: $color-text-primary;
    background: theme-alpha('link', 0.1);
  }

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 1px;
  }
}

.sider-plan-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: $color-text-primary;
  font-size: 12px;
  font-weight: 600;
}

.sider-soft-lock-dot {
  padding: 1px 6px;
  border-radius: 999px;
  background: theme-alpha('warning', 0.16);
  color: $color-warning;
  font-size: 10px;
  font-weight: 600;
}

.sider-plan-desc {
  margin: 0;
  color: $color-text-secondary;
  font-size: 11px;
  line-height: 1.45;
}

// ========== Header ==========
.header {
  background: $color-bg;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  border-bottom: 1px solid $color-border;
  height: $header-height;
  line-height: $header-height;

  &-right {
    display: flex;
    align-items: center;
    gap: 12px;
  }
}

.header-upgrade-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #1677ff 0%, #4f46e5 100%);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.2px;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 2px 10px rgba(22, 119, 255, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;

  &:hover {
    filter: brightness(1.06);
    transform: translateY(-1px);
    box-shadow: 0 4px 14px rgba(22, 119, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  }

  &:active {
    transform: translateY(0);
    filter: brightness(0.98);
  }

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 2px;
  }

  &.is-premium-target {
    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
    box-shadow: 0 2px 10px rgba(245, 158, 11, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.26);

    &:hover {
      box-shadow: 0 4px 14px rgba(245, 158, 11, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.32);
    }
  }

  .upgrade-icon {
    font-size: 14px;
  }

  .upgrade-alert-pill {
    padding: 2px 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
    color: #ffffff;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .header-upgrade-btn {
    transition: none;

    &:hover {
      transform: none;
    }
  }
}

// ========== Content ==========
.content {
  padding: $content-padding;
  background: $color-bg-canvas;
  overflow-y: auto;
}

.workbench-content { padding: 0; overflow: hidden; min-height: 0; }

@media (max-width: 760px) {
  .content.workbench-content { padding: 0; }
  .header { justify-content: space-between; padding: 0 12px; }
  .content { padding: 16px 12px; }
}
</style>
