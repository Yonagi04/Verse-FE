<script setup lang="ts">
import { FolderOutlined, AppstoreOutlined, MoreOutlined, PlusOutlined, LockOutlined } from '@ant-design/icons-vue'
import { useSkillFavoriteStore } from '@/stores/skillFavorite'
import { favoriteQueryToUrl } from '@/utils/skillFavorite'
import type { FavoriteQuery } from '@/types/skillFavorite'

defineProps<{ query: FavoriteQuery }>()
const store = useSkillFavoriteStore()
const destination = (query: FavoriteQuery, folderId?: string) => ({
  path: '/skills/favorites',
  query: favoriteQueryToUrl({ ...query, folderId, keyword: undefined, page: 1 }),
})
</script>

<template>
  <nav class="folder-panel" aria-label="私人收藏夹">
    <div class="caption">
      <span>收藏夹</span>
      <small title="仅自己可见"><LockOutlined /> 仅自己可见</small>
    </div>

    <div class="folder-row" :class="{ selected: query.folderId === undefined }">
      <router-link :to="destination(query)" :aria-current="query.folderId === undefined ? 'page' : undefined">
        <AppstoreOutlined />
        <span>全部收藏</span>
        <small>{{ store.folders?.total ?? '—' }}</small>
      </router-link>
    </div>

    <div class="folder-divider" aria-hidden="true" />

    <div
      v-for="folder in store.folders?.folders"
      :key="folder.folderId"
      class="folder-row"
      :class="{ selected: query.folderId === folder.folderId }"
    >
      <router-link
        :to="destination(query, folder.folderId)"
        :aria-current="query.folderId === folder.folderId ? 'page' : undefined"
        :title="folder.name"
      >
        <FolderOutlined />
        <span>{{ folder.name }}</span>
        <small>{{ folder.count }}</small>
      </router-link>
      <a-dropdown v-if="!folder.defaultFolder" :trigger="['click']" :disabled="store.locked">
        <a-button
          type="text"
          class="more"
          :data-favorite-folder="folder.folderId"
          :disabled="store.locked"
          :aria-label="`管理收藏夹 ${folder.name}`"
        >
          <MoreOutlined />
        </a-button>
        <template #overlay>
          <a-menu>
            <a-menu-item key="rename" @click="store.manage('renameFolder', folder)">重命名</a-menu-item>
            <a-menu-item key="delete" danger @click="store.manage('deleteFolder', folder)">删除</a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>

    <a-button
      type="dashed"
      block
      class="new-folder"
      data-favorite-new
      :disabled="store.locked || !store.folders"
      @click="store.manage('createFolder')"
    >
      <PlusOutlined /> 新建收藏夹
    </a-button>
  </nav>
</template>

<style lang="scss" scoped>
.folder-panel {
  position: sticky;
  top: 20px;
  padding: 12px 8px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  min-width: 0;
}

.caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px 10px;
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  font-weight: 600;

  small {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11.5px;
    font-weight: 400;
  }
}

.folder-divider {
  height: 1px;
  background: $color-border;
  margin: 8px 6px;
}

.folder-row {
  display: flex;
  align-items: center;
  min-width: 0;
  border-radius: 7px;
  margin-bottom: 2px;
  transition: background 0.14s, color 0.14s;

  &:hover {
    background: $color-bg-hover;
  }

  &.selected {
    background: var(--verse-selected);
    color: $color-primary;

    a {
      font-weight: 600;
    }

    small {
      color: $color-primary;
    }
  }

  a {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    min-height: 36px;
    min-width: 0;
    flex: 1;
    color: $color-text-secondary;
    font-size: 13.5px;

    &:hover {
      color: inherit;
    }

    span:not(.anticon) {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }
  }

  &.selected a {
    color: $color-primary;
  }

  small {
    color: $color-text-tertiary;
    font-size: $font-size-caption;
    font-variant-numeric: tabular-nums;
  }
}

.more {
  padding: 0;
  min-width: 28px;
  width: 28px;
  height: 28px;
  margin-right: 4px;
  color: $color-text-tertiary;
  display: inline-grid;
  place-items: center;
}

.new-folder {
  color: $color-primary;
  margin-top: 8px;
  height: 34px;
  font-size: 13px;
}

@media (max-width: 1050px) {
  .folder-panel {
    position: static;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 10px;
  }

  .caption,
  .folder-divider {
    display: none;
  }

  .folder-row {
    max-width: 100%;
    border: 1px solid $color-border;
    margin: 0;

    a {
      padding: 6px 10px;
      min-height: 34px;

      span:not(.anticon) {
        max-width: 140px;
      }
    }
  }

  .new-folder {
    width: auto;
    margin: 0;
  }
}
</style>
