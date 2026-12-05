<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AppstoreOutlined,
  BookOutlined,
  CalendarOutlined,
  CodeOutlined,
  FileZipOutlined,
  GithubOutlined,
  PlusOutlined,
  SearchOutlined,
  StarOutlined,
} from '@ant-design/icons-vue'
import { searchSkills, skillOptions } from '@/api/skill'
import type { SkillCard, SkillOptions, SkillPage } from '@/types/skill'
import { skillSearchFromUrl, skillSearchToUrl } from '@/utils/skill'
import { skillReleaseDate } from '@/utils/skillFavorite'
import { apiErrorDetails } from '@/utils/apiError'
import { useSkillFavoriteStore } from '@/stores/skillFavorite'
import { useUserStore } from '@/stores/user'
import { getToken } from '@/utils/auth'
import SkillFavoriteButton from './favorites/SkillFavoriteButton.vue'

const favorites = useSkillFavoriteStore()
const user = useUserStore()
const route = useRoute()
const router = useRouter()
const options = ref<SkillOptions>()
const page = ref<SkillPage<SkillCard>>()
const loading = ref(false)
const error = ref('')
const search = ref('')
const showAllCategories = ref(false)
const query = computed(() => skillSearchFromUrl(route.query))

const hasActiveFilters = computed(() => Boolean(
  query.value.keyword
  || query.value.source
  || query.value.category
  || (query.value.tags && query.value.tags.length > 0)
  || query.value.publisherId,
))

const CATEGORY_PREVIEW_LIMIT = 8
const visibleCategories = computed(() => {
  const list = options.value?.categories || []
  if (showAllCategories.value || list.length <= CATEGORY_PREVIEW_LIMIT) return list
  const slice = list.slice(0, CATEGORY_PREVIEW_LIMIT)
  if (query.value.category && !slice.some(item => item.id === query.value.category)) {
    const active = list.find(item => item.id === query.value.category)
    if (active) return [...slice, active]
  }
  return slice
})

let current: AbortController | undefined
let sequence = 0

async function load() {
  current?.abort()
  current = new AbortController()
  const turn = ++sequence
  const token = getToken()
  page.value = undefined
  loading.value = true
  error.value = ''
  search.value = query.value.keyword || ''
  try {
    const [result, taxonomy] = await Promise.all([
      searchSkills(query.value, current.signal),
      options.value ? Promise.resolve(options.value) : skillOptions(current.signal),
    ])
    if (turn === sequence && token === getToken()) {
      page.value = result
      options.value = taxonomy
      void favorites.loadStatuses(result.items.map(item => item.skillId))
    }
  } catch (failure) {
    const detail = apiErrorDetails(failure)
    if (turn === sequence && !detail.cancelled) {
      error.value = detail.uncertain || !/^[AB]\d{6}$/.test(detail.code || '')
        ? 'Skill 广场暂时无法加载，请稍后重试' : detail.message
    }
  } finally { if (turn === sequence) loading.value = false }
}

function filter(values: Partial<ReturnType<typeof skillSearchFromUrl>>) {
  void router.push({ path: '/skills', query: skillSearchToUrl({ ...query.value, ...values, page: values.page || 1 }) })
}

function resetFilters() {
  search.value = ''
  void router.push({ path: '/skills', query: skillSearchToUrl({ sort: query.value.sort, page: 1, size: query.value.size }) })
}

const nameFor = (id: string) => options.value?.categories.find(item => item.id === id)?.name || id
const initialFor = (name?: string) => Array.from((name || 'U').trim())[0]?.toUpperCase() || 'U'

watch([() => route.fullPath, () => user.token, () => favorites.revision], load, { immediate: true })
onBeforeUnmount(() => { sequence++; current?.abort() })
</script>

<template>
  <section class="skill-shell plaza">
    <div class="skill-module-bar">
      <nav class="module-nav" aria-label="SkillHub">
        <router-link to="/skills" aria-current="page"><AppstoreOutlined /> Skill 广场</router-link>
        <router-link to="/skills/favorites"><StarOutlined /> 我的收藏</router-link>
        <router-link to="/skills/mine"><BookOutlined /> 我的发布</router-link>
      </nav>
      <div class="skill-module-actions">
        <router-link to="/skills/publish" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate"><PlusOutlined /> 发布 Skill</a-button>
        </router-link>
      </div>
    </div>

    <header class="skill-page-header">
      <div class="skill-page-identity">
        <span class="skill-page-icon"><AppstoreOutlined /></span>
        <div>
          <h1 class="skill-page-title">Skill 广场</h1>
          <p class="skill-page-desc">发现、阅读并下载社区分享的 Skill，按场景快速筛选并安全获取包体。</p>
        </div>
      </div>
    </header>

    <section class="skill-surface catalog-controls" aria-label="搜索与筛选">
      <div class="catalog-top-row">
        <a-input-search
          v-model:value="search"
          class="search-input"
          :maxlength="80"
          placeholder="搜索 Skill 名称或作者"
          allow-clear
          @search="filter({ keyword: search })"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input-search>

        <div class="source-segment" role="group" aria-label="来源筛选">
          <button
            type="button"
            :class="{ active: !query.source }"
            :aria-pressed="!query.source"
            @click="filter({ source: undefined })"
          >全部来源</button>
          <button
            type="button"
            :class="{ active: query.source === 'GITHUB' }"
            :aria-pressed="query.source === 'GITHUB'"
            @click="filter({ source: 'GITHUB' })"
          ><GithubOutlined /> GitHub</button>
          <button
            type="button"
            :class="{ active: query.source === 'ZIP' }"
            :aria-pressed="query.source === 'ZIP'"
            @click="filter({ source: 'ZIP' })"
          ><FileZipOutlined /> ZIP</button>
        </div>

        <a-select
          class="sort-select"
          :value="query.sort || 'relevance'"
          aria-label="排序"
          :options="[{ value: 'relevance', label: '相关优先' }, { value: 'updated', label: '最新发布' }]"
          @change="(value: unknown) => filter({ sort: String(value) })"
        />

        <a-button v-if="hasActiveFilters" type="link" size="small" class="reset-btn" @click="resetFilters">重置筛选</a-button>

        <span class="count" aria-live="polite">
          {{ loading ? '正在查找…' : error ? '' : `共 ${page?.total || 0} 个 Skill` }}
        </span>
      </div>

      <div class="catalog-bottom-row">
        <span class="filter-label">分类</span>
        <div class="chip-strip" role="group" aria-label="分类筛选">
          <button
            type="button"
            class="filter-chip"
            :class="{ active: !query.category }"
            :aria-pressed="!query.category"
            @click="filter({ category: undefined })"
          >全部</button>
          <button
            v-for="cat in visibleCategories"
            :key="cat.id"
            type="button"
            class="filter-chip"
            :class="{ active: query.category === cat.id }"
            :aria-pressed="query.category === cat.id"
            @click="filter({ category: query.category === cat.id ? undefined : cat.id })"
          >{{ cat.name }}</button>
          <button
            v-if="(options?.categories.length || 0) > CATEGORY_PREVIEW_LIMIT"
            type="button"
            class="filter-chip chip-toggle"
            @click="showAllCategories = !showAllCategories"
          >{{ showAllCategories ? '收起' : `展开全部 (${options?.categories.length})` }}</button>
        </div>

        <div class="secondary-filters">
          <a-tag v-if="query.publisherId" color="blue" closable @close="filter({ publisherId: undefined })">指定作者</a-tag>
          <a-select
            class="tag-filter"
            mode="multiple"
            :value="query.tags || []"
            :max-tag-count="2"
            allow-clear
            placeholder="筛选标签（任一匹配）"
            aria-label="标签"
            :options="options?.tags.map(item => ({ value: item.id, label: item.name, disabled: (query.tags?.length || 0) >= 5 && !(query.tags || []).includes(item.id) }))"
            @change="(value: unknown) => filter({ tags: (value as string[]).slice(0, 5) })"
          />
        </div>
      </div>
    </section>

    <a-alert v-if="error" type="error" show-icon :message="error" class="page-alert">
      <template #action><a-button size="small" @click="load">重试</a-button></template>
    </a-alert>
    <a-alert v-if="favorites.readError" type="error" :message="favorites.readError" class="page-alert">
      <template #action><a-button size="small" @click="favorites.loadStatuses(page?.items.map(item => item.skillId) || [])">重试收藏状态</a-button></template>
    </a-alert>

    <a-spin :spinning="loading">
      <div v-if="!error && page?.items.length" class="grid">
        <article v-for="skill in page.items" :key="skill.skillId" class="skill-item-card">
          <div class="skill-card-head">
            <div class="skill-card-head-left">
              <span class="skill-card-icon"><CodeOutlined /></span>
              <div class="skill-card-badges">
                <span class="skill-pill">{{ nameFor(skill.categoryId) }}</span>
                <span v-if="skill.sourceType" class="skill-pill source-pill">
                  <GithubOutlined v-if="skill.sourceType === 'GITHUB'" />
                  <FileZipOutlined v-else />
                  {{ skill.sourceType === 'GITHUB' ? 'GitHub' : 'ZIP' }}
                </span>
              </div>
            </div>
            <SkillFavoriteButton :skill-id="skill.skillId" :name="skill.name" compact />
          </div>

          <div class="skill-card-title-row">
            <h2>
              <router-link :to="{ path: `/skills/${skill.skillId}`, query: { returnTo: route.fullPath } }">{{ skill.name }}</router-link>
            </h2>
            <span class="skill-pill skill-pill--mono">{{ skill.version }}</span>
          </div>
          <div class="skill-card-slug">{{ skill.slug }}</div>
          <p class="skill-card-summary">{{ skill.summary }}</p>

          <div class="skill-card-tags">
            <a-tag v-for="tag in skill.tags" :key="tag">{{ options?.tags.find(item => item.id === tag)?.name || tag }}</a-tag>
          </div>

          <footer class="skill-card-footer">
            <span class="publisher-wrap">
              <span class="publisher-avatar" aria-hidden="true">{{ initialFor(skill.publisher.publicName) }}</span>
              <span class="publisher">{{ skill.publisher.publicName }}</span>
            </span>
            <span v-if="skill.publishedAt" class="published-date">
              <CalendarOutlined /> {{ skillReleaseDate(skill.publishedAt) }}
            </span>
          </footer>
        </article>
      </div>
      <div v-else-if="!loading && !error" class="skill-surface empty-card">
        <a-empty description="暂无匹配的 Skill，试试其他关键词或分类">
          <a-button v-if="hasActiveFilters" @click="resetFilters">清空全部筛选</a-button>
        </a-empty>
      </div>
      <div v-else class="empty-space" />
    </a-spin>

    <div v-if="!error && page && page.total > 0" class="pagination-wrap">
      <a-pagination
        :current="query.page"
        :page-size="query.size"
        :total="page.total"
        :show-size-changer="false"
        @change="(value: number) => filter({ page: value })"
      />
    </div>
  </section>
</template>

<style lang="scss" scoped>
@use 'views/skill/skill-hub';

.catalog-controls {
  margin-bottom: 18px;
  overflow: hidden;
}

.catalog-top-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
}

.search-input {
  flex: 1 1 260px;
  min-width: 200px;
  max-width: 440px;
}

.source-segment {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  flex: none;

  button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: $color-text-secondary;
    font-size: $font-size-caption;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.14s, color 0.14s;

    &:hover { color: $color-text-primary; }

    &.active {
      background: $color-bg;
      color: $color-primary;
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
    }

    &:focus-visible {
      outline: 2px solid $color-focus;
      outline-offset: 1px;
    }
  }
}

.sort-select {
  width: 118px;
  flex: none;
}

.reset-btn {
  padding-inline: 6px;
}

.count {
  margin-left: auto;
  font-size: $font-size-caption;
  color: $color-text-tertiary;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.catalog-bottom-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid $color-border;
  background: $color-bg-secondary;
}

.filter-label {
  flex: none;
  font-size: $font-size-caption;
  font-weight: 550;
  color: $color-text-tertiary;
}

.chip-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1 1 320px;
  min-width: 0;
}

.filter-chip {
  height: 28px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid $color-border;
  background: $color-bg;
  color: $color-text-secondary;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s, color 0.14s, background 0.14s;

  &:hover {
    border-color: $color-primary;
    color: $color-primary;
  }

  &.active {
    background: var(--verse-selected);
    border-color: theme-alpha('link', 0.35);
    color: $color-primary;
    font-weight: 600;
  }

  &.chip-toggle {
    border-style: dashed;
    color: $color-text-tertiary;
  }

  &:focus-visible {
    outline: 2px solid $color-focus;
    outline-offset: 1px;
  }
}

.secondary-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}

.tag-filter {
  width: 240px;
  max-width: 100%;
}

.page-alert {
  margin-bottom: 16px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 20px;
}

.source-pill {
  color: $color-text-tertiary;
}

.publisher-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.publisher-avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  color: $color-text-secondary;
  font-size: 10.5px;
  font-weight: 600;
}

.publisher {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.published-date {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  color: $color-text-tertiary;
  font-variant-numeric: tabular-nums;
}

.empty-card {
  padding: 56px 20px;
}

.empty-space {
  min-height: 240px;
}

.pagination-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

@media (max-width: 1100px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .grid {
    grid-template-columns: 1fr;
  }

  .search-input {
    max-width: none;
    flex-basis: 100%;
  }

  .secondary-filters {
    width: 100%;
    margin-left: 0;
  }

  .tag-filter {
    width: 100%;
  }

  .count {
    width: 100%;
    margin-left: 0;
  }

  .pagination-wrap {
    justify-content: center;
  }
}
</style>
