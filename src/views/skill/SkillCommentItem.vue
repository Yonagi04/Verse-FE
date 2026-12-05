<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LikeOutlined, LikeFilled, DislikeOutlined, DislikeFilled, UserOutlined } from '@ant-design/icons-vue'
import type { CommentReaction, SkillComment } from '@/types/skillComment'
import { commentTime } from '@/utils/skillComment'

const props = defineProps<{ comment: SkillComment; busy?: boolean; now: number; timezone: string }>()
const emit = defineEmits<{
  reply: [comment: SkillComment]
  remove: [comment: SkillComment]
  react: [comment: SkillComment, reaction: CommentReaction]
}>()

const imageFailed = ref(false)
watch(() => props.comment.author?.avatarUrl, () => { imageFailed.value = false })
const initial = computed(() => Array.from(props.comment.author?.displayName || '用')[0])

function react(value: CommentReaction) {
  emit('react', props.comment, props.comment.myReaction === value ? 'NONE' : value)
}
</script>

<template>
  <article :id="'skill-comment-' + comment.commentId" class="comment-item" :class="{ 'deleted-comment': comment.deleted }">
    <template v-if="comment.deleted">
      <a-avatar :size="32" class="deleted-avatar" aria-label="已删除评论的默认头像">
        <template #icon><UserOutlined /></template>
      </a-avatar>
      <div class="comment-body">
        <div class="comment-header">
          <span class="comment-name">已删除评论</span>
        </div>
        <p class="comment-content">该评论已被作者删除</p>
      </div>
    </template>
    <template v-else>
      <a-avatar
        :size="32"
        :src="imageFailed ? undefined : comment.author?.avatarUrl || undefined"
        :alt="comment.author?.displayName"
        class="author-avatar"
        @error="imageFailed = true"
      >{{ initial }}</a-avatar>
      <div class="comment-body">
        <div class="comment-header">
          <span class="comment-name">{{ comment.author?.displayName }}</span>
          <time :datetime="comment.createdAt">{{ commentTime(comment.createdAt, now, timezone) }}</time>
        </div>
        <p v-if="comment.replyTo" class="reply-target">回复 {{ comment.replyTo.displayName }}</p>
        <p class="comment-content">{{ comment.content }}</p>
        <div class="comment-actions">
          <a-button
            type="text"
            size="small"
            :disabled="busy"
            :aria-pressed="comment.myReaction === 'LIKE'"
            :class="{ selected: comment.myReaction === 'LIKE' }"
            aria-label="点赞"
            @click="react('LIKE')"
          >
            <LikeFilled v-if="comment.myReaction === 'LIKE'" /><LikeOutlined v-else /> {{ comment.likeCount }}
          </a-button>
          <a-button
            type="text"
            size="small"
            :disabled="busy"
            :aria-pressed="comment.myReaction === 'DISLIKE'"
            :class="{ selected: comment.myReaction === 'DISLIKE' }"
            aria-label="点踩"
            @click="react('DISLIKE')"
          >
            <DislikeFilled v-if="comment.myReaction === 'DISLIKE'" /><DislikeOutlined v-else />
          </a-button>
          <a-button v-if="comment.canReply" type="text" size="small" :disabled="busy" @click="emit('reply', comment)">回复</a-button>
          <a-button v-if="comment.canDelete" type="text" danger size="small" :disabled="busy" @click="emit('remove', comment)">删除</a-button>
        </div>
        <slot />
      </div>
    </template>
  </article>
</template>

<style lang="scss" scoped>
.comment-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 0;
  min-width: 0;
}

.author-avatar {
  flex-shrink: 0;
  background: var(--verse-selected);
  color: $color-primary;
  font-weight: 600;
}

.comment-body {
  flex: 1;
  min-width: 0;
}

.comment-header {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}

.comment-name {
  color: $color-text-primary;
  font-size: 13.5px;
  font-weight: 600;
}

time {
  color: $color-text-tertiary;
  font-size: $font-size-caption;
}

.reply-target {
  color: $color-text-tertiary;
  font-size: $font-size-caption;
  margin: 4px 0 0;
}

.comment-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 6px 0 8px;
  font-size: 13.5px;
  line-height: 1.65;
  color: $color-text-primary;
}

.deleted-avatar {
  background: $color-bg-secondary;
  color: $color-text-tertiary;
  flex-shrink: 0;
}

.deleted-comment {
  .comment-name,
  .comment-content {
    color: $color-text-tertiary;
    font-style: italic;
  }
}

.comment-actions {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  align-items: center;
  margin-left: -6px;

  :deep(.ant-btn) {
    color: $color-text-secondary;
    font-size: $font-size-caption;
    padding-inline: 7px;
  }

  .selected {
    color: $color-primary;
    background: $color-primary-bg;
  }
}
</style>
