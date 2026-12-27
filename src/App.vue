<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'
import { useThemeStore } from '@/stores/theme'
import { createAntTheme } from '@/utils/antTheme'
import { getPopupContainer } from '@/utils/popupContainer'
import SkillFavoriteHost from '@/views/skill/favorites/SkillFavoriteHost.vue'

const route = useRoute()
const themeStore = useThemeStore()
const appearance = computed(() => createAntTheme(themeStore.resolvedMode))

// 认证页与开放平台文档站使用独立全屏布局，不包裹主站侧边栏
const isStandaloneLayout = computed(() => route.meta.layout === 'auth' || route.meta.layout === 'docs')

</script>

<template>
  <a-config-provider :theme="appearance" :get-popup-container="getPopupContainer">
    <router-view v-slot="{ Component: RouteComponent }">
      <AppLayout v-if="!isStandaloneLayout">
        <component :is="RouteComponent" />
      </AppLayout>
      <component v-else :is="RouteComponent" />
    </router-view>
    <SkillFavoriteHost />
  </a-config-provider>
</template>
