<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AppstoreOutlined,
  BookOutlined,
  CalendarOutlined,
  CodeOutlined,
  FileZipOutlined,
  FolderOutlined,
  GithubOutlined,
  LockOutlined,
  PlusOutlined,
  StarOutlined,
} from '@ant-design/icons-vue'
import { favoritePage } from '@/api/skillFavorite'
import { skillOptions } from '@/api/skill'
import { useSkillFavoriteStore } from '@/stores/skillFavorite'
import { useUserStore } from '@/stores/user'
import { getToken } from '@/utils/auth'
import { apiErrorDetails } from '@/utils/apiError'
import { favoriteQueryFromUrl, favoriteQueryToUrl, skillReleaseDate } from '@/utils/skillFavorite'
import type { FavoritePage, FavoriteQuery } from '@/types/skillFavorite'
import type { SkillOptions } from '@/types/skill'
import SkillFavoriteFolders from './favorites/SkillFavoriteFolders.vue'
import SkillFavoriteButton from './favorites/SkillFavoriteButton.vue'

const route = useRoute(), router = useRouter(), store = useSkillFavoriteStore(), user = useUserStore()
const query = computed(() => favoriteQueryFromUrl(route.query))
const result = ref<FavoritePage>(), options = ref<SkillOptions>()
const search = ref(''), error = ref(''), loading = ref(false)
const heading = computed(() => query.value.folderId === undefined
  ? '全部收藏'
  : store.folders?.folders.find(item => item.folderId === query.value.folderId)?.name || '收藏夹')

let controller: AbortController | undefined, turn = 0

function filter(values: Partial<FavoriteQuery>, replace = false) {
  const location = { path: '/skills/favorites', query: favoriteQueryToUrl({ ...query.value, ...values, page: values.page ?? 1 }) }
  return replace ? router.replace(location) : router.push(location)
}

async function load() {
  controller?.abort(); controller = new AbortController()
  const generation = ++turn, token = getToken(), current = query.value
  const alive = () => generation === turn && !!token && token === getToken()
  loading.value = true; error.value = ''; search.value = current.keyword || ''
  if (!token) { result.value = undefined; loading.value = false; return }
  try {
    const [page, vocabulary] = await Promise.all([
      favoritePage(current, controller.signal),
      options.value ? Promise.resolve(options.value) : skillOptions(controller.signal),
    ])
    if (!alive()) return
    const last = Math.max(1, Math.ceil(page.total / 12))
    if (current.page > last) { await filter({ page: last }, true); return }
    result.value = page; options.value = vocabulary; store.observeItems(page.items)
  } catch (failure) {
    if (!alive()) return
    const parsed = apiErrorDetails(failure)
    if (parsed.cancelled) return
    if (parsed.code === 'A001702' && current.folderId && current.folderId !== '0') {
      result.value = undefined
      store.noticeType = 'info'
      store.notice = '此收藏夹已不存在，已返回全部收藏'
      await store.loadFolders()
      if (alive()) await filter({ folderId: undefined, keyword: undefined }, true)
    } else error.value = '收藏暂时无法加载，请重试'
  } finally { if (alive()) loading.value = false }
}

function retry() { void store.loadFolders(); void load() }

watch([() => route.fullPath, () => store.revision, () => user.token], () => {
  if (!user.token) result.value = undefined
  if (store.deletedFolder && store.deletedFolder === query.value.folderId) {
    void filter({ folderId: '0', keyword: undefined }, true)
    store.deletedFolder = undefined
  } else void load()
}, { immediate: true })
watch(() => user.token, () => { result.value = undefined; void store.loadFolders() }, { immediate: true })
onBeforeUnmount(() => { turn++; controller?.abort() })
</script>

<template>
  <section class="skill-shell favorites-page">
    <div class="skill-module-bar">
      <nav class="module-nav" aria-label="SkillHub">
        <router-link to="/skills"><AppstoreOutlined /> Skill 广场</router-link>
        <router-link to="/skills/favorites" aria-current="page"><StarOutlined /> 我的收藏</router-link>
        <router-link to="/skills/mine"><BookOutlined /> 我的发布</router-link>
      </nav>
      <div class="skill-module-actions">
        <span class="skill-pill private-label"><LockOutlined /> 仅自己可见</span>
        <router-link to="/skills/publish" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布 Skill</a-button>
        </router-link>
      </div>
    </div>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><StarOutlined /></span>
        <div>
          <h1 class="skill-page-title">我的收藏</h1>
          <p class="skill-page-desc">用私人收藏夹整理常用 Skill，随时从这里回访最新版本。</p>
        </div>
      </div>
    </header>

    <div class="collection-layout">
      <SkillFavoriteFolders :query="query" />
      <div class="collection-content">
        <div class="list-heading">
          <h2>{{ heading }}</h2>
          <span class="list-count" aria-live="polite">{{ loading ? '正在加载…' : result && !error ? `${result.total} 个 Skill` : '—' }}</span>
        </div>

        <div class="skill-surface toolbar">
          <a-input-search
            :value="search"
            placeholder="搜索当前范围内的 Skill 名称"
            aria-label="搜索收藏名称"
            allow-clear
            @update:value="(value: string) => search = Array.from(value).slice(0, 80).join('')"
            @search="filter({ keyword: Array.from(search.trim()).slice(0, 80).join('') })"
          />
          <a-select
            :value="query.sort"
            aria-label="收藏排序"
            :options="[{ value: 'saved', label: '最近收藏' }, { value: 'updated', label: '最近更新' }]"
            @change="(value: unknown) => filter({ sort: value === 'updated' ? 'updated' : 'saved' })"
          />
        </div>

        <a-alert v-if="store.readError" type="error" :message="store.readError" show-icon class="content-alert">
          <template #action><a-button size="small" @click="retry">重试</a-button></template>
        </a-alert>
        <a-alert v-if="error" type="error" :message="error" show-icon class="content-alert">
          <template #action><a-button size="small" @click="retry">重试</a-button></template>
        </a-alert>

        <div v-if="loading && !result" class="grid" role="status" aria-label="收藏加载中">
          <a-card v-for="index in 4" :key="index" loading />
        </div>
        <a-spin v-else :spinning="loading">
          <div v-if="!error && result?.items.length" class="grid">
            <article
              v-for="item in result.items"
              :key="item.favoriteId"
              class="skill-item-card"
              :class="{ 'is-unavailable': item.availability !== 'AVAILABLE' }"
            >
              <div class="skill-card-head">
                <div class="skill-card-head-left">
                  <span class="skill-card-icon"><CodeOutlined /></span>
                  <div v-if="item.availability === 'AVAILABLE' && item.skill" class="skill-card-badges">
                    <span class="skill-pill">{{ options?.categories.find(option => option.id === item.skill?.categoryId)?.name || item.skill.categoryId }}</span>
                    <span v-if="item.skill.sourceType" class="skill-pill source-pill">
                      <GithubOutlined v-if="item.skill.sourceType === 'GITHUB'" />
                      <FileZipOutlined v-else />
                      {{ item.skill.sourceType === 'GITHUB' ? 'GitHub' : 'ZIP' }}
                    </span>
                  </div>
                  <span v-else class="skill-pill skill-pill--warning">暂不可用</span>
                </div>
                <SkillFavoriteButton
                  :skill-id="item.skillId"
                  :name="item.availability === 'AVAILABLE' ? item.skill?.name : undefined"
                  :available="item.availability === 'AVAILABLE'"
                  compact
                />
              </div>

              <template v-if="item.availability === 'AVAILABLE' && item.skill">
                <div class="skill-card-title-row">
                  <h3>
                    <router-link :to="{ path: `/skills/${item.skillId}`, query: { returnTo: route.fullPath } }">{{ item.skill.name }}</router-link>
                  </h3>
                  <span class="skill-pill skill-pill--mono">{{ item.skill.version }}</span>
                </div>
                <div v-if="item.skill.slug" class="skill-card-slug">{{ item.skill.slug }}</div>
                <p class="skill-card-summary">{{ item.skill.summary }}</p>
                <div class="skill-card-tags">
                  <a-tag v-for="tag in item.skill.tags" :key="tag">{{ options?.tags.find(option => option.id === tag)?.name || tag }}</a-tag>
                </div>
                <div class="card-meta">
                  <span class="meta-author">{{ item.skill.publisher.publicName }}</span>
                  <span class="meta-date"><CalendarOutlined /> 最近更新 {{ skillReleaseDate(item.skill.publishedAt) }}</span>
                </div>
              </template>
              <template v-else>
                <div class="skill-card-title-row">
                  <h3 class="unavailable-title">Skill 暂不可用</h3>
                </div>
                <p class="skill-card-summary">内容已下架或暂停分发</p>
                <div class="unavailable-note">收藏仍保留，你可以移动或取消收藏。</div>
              </template>

              <footer class="skill-card-footer">
                <span class="folder-badge"><FolderOutlined /><span>{{ item.folderName }}</span></span>
              </footer>
            </article>
          </div>
          <div v-else-if="!loading && !error && result" class="skill-surface empty-card">
            <a-empty :description="query.keyword ? `没有找到与“${query.keyword}”匹配的 Skill` : store.folders?.total === 0 ? '还没有收藏 Skill' : '这个收藏夹还是空的'">
              <a-button v-if="query.keyword" @click="filter({ keyword: undefined })">清空搜索</a-button>
              <router-link v-else to="/skills" custom v-slot="{ href, navigate }">
                <a-button type="primary" :href="href" @click="navigate">去 Skill 广场</a-button>
              </router-link>
            </a-empty>
          </div>
        </a-spin>

        <div v-if="!error && result && result.total > 0" class="pagination-wrap">
          <a-pagination
            :current="query.page"
            :page-size="12"
            :total="result.total"
            :show-size-changer="false"
            @change="(page: number) => filter({ page })"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style lang="scss" scoped>
@use 'views/skill/skill-hub';

.collection-layout {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.collection-content {
  min-width: 0;
}

.list-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;

  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 650;
    color: $color-text-primary;
    overflow-wrap: anywhere;
  }
}

.list-count {
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  font-variant-numeric: tabular-nums;
  flex: none;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 16px;

  > .ant-select {
    width: 122px;
    flex: none;
  }
}

.content-alert {
  margin-bottom: 14px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0 0 20px;
}

.source-pill {
  color: $color-text-tertiary;
}

.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.meta-author {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-date {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  color: $color-text-tertiary;
  font-variant-numeric: tabular-nums;
}

.unavailable-title {
  color: $color-text-secondary;
}

.unavailable-note {
  margin: auto 0 12px;
  color: $color-text-tertiary;
  font-size: $font-size-caption;
}

.folder-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.empty-card {
  padding: 56px 20px;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
}

@media (min-width: 1600px) {
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1050px) {
  .collection-layout {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}

@media (max-width: 600px) {
  .grid {
    grid-template-columns: 1fr;
  }

  .toolbar {
    flex-wrap: wrap;
    padding: 12px;

    > .ant-input-search {
      flex-basis: 100%;
    }

    > .ant-select {
      margin-left: auto;
    }
  }

  .pagination-wrap {
    justify-content: center;
  }
}
</style>
