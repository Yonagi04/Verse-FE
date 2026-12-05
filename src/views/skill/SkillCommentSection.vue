<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef } from 'vue'
import PaginationBar from '@/components/PaginationBar.vue'
import { useSettingsStore } from '@/stores/settings'
import { useSkillComments } from '@/composables/useSkillComments'
import SkillCommentItem from './SkillCommentItem.vue'
import SkillCommentComposer from './SkillCommentComposer.vue'
import SkillReplyPagination from './SkillReplyPagination.vue'

const props = defineProps<{ skillId: string }>()
const settings = useSettingsStore()
const {
  sort, page, size, result, loading, error, actionError, rootDraft, replyDraft, target, posting, replies, busy,
  load, loadReplies, reply, cancelReply, send, react, remove, changePage, changeSize, changeSort, replyPage, collapseReplies,
} = useSkillComments(toRef(props, 'skillId'))

const totalPages = computed(() => Math.max(1, Math.ceil((result.value?.total ?? 0) / size.value)))
const now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 60000)
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section class="skill-comments" aria-label="Skill评论">
    <SkillCommentComposer v-model="rootDraft" :loading="posting" @send="send()" />

    <div class="comment-toolbar">
      <span class="discussion-count">共 <strong>{{ result?.total ?? 0 }}</strong> 个讨论</span>
      <a-radio-group
        :value="sort"
        button-style="solid"
        size="small"
        :disabled="posting"
        @change="changeSort($event.target.value)"
      >
        <a-radio-button value="hot">最热</a-radio-button>
        <a-radio-button value="new">最新</a-radio-button>
      </a-radio-group>
    </div>

    <a-alert v-if="actionError" type="error" show-icon :message="actionError" class="comment-alert" />
    <a-alert v-if="error" type="error" show-icon :message="error" class="comment-alert">
      <template #action><a-button size="small" @click="load">重试</a-button></template>
    </a-alert>

    <a-spin :spinning="loading">
      <a-empty v-if="!error && result && result.total === 0" description="还没有评论，来分享你的体验吧" class="comment-empty" />
      <div v-for="root in result?.items" :key="root.commentId" class="comment-thread">
        <SkillCommentItem
          :comment="root"
          :now="now"
          :timezone="settings.timezone"
          :busy="busy.has(root.commentId)"
          @reply="reply"
          @react="react"
          @remove="remove"
        >
          <div v-if="target?.commentId === root.commentId" class="reply-composer">
            <SkillCommentComposer v-model="replyDraft" :loading="posting" :label="'回复 ' + target.author?.displayName" @send="send(true)" />
            <a-button type="link" size="small" class="cancel-reply-btn" :disabled="posting" @click="cancelReply">取消回复</a-button>
          </div>
        </SkillCommentItem>

        <div v-if="root.replyCount > 0 || replies[root.commentId]" class="thread-replies">
          <a-button v-if="!replies[root.commentId]" type="link" size="small" class="expand-replies-btn" @click="loadReplies(root.commentId)">
            查看 {{ root.replyCount }} 条回复
          </a-button>
          <template v-else>
            <a-alert v-if="replies[root.commentId]!.error" type="error" :message="replies[root.commentId]!.error">
              <template #action><a-button size="small" @click="loadReplies(root.commentId)">重试</a-button></template>
            </a-alert>
            <a-spin :spinning="replies[root.commentId]!.loading">
              <SkillCommentItem
                v-for="item in replies[root.commentId]!.result?.items"
                :key="item.commentId"
                :comment="item"
                :now="now"
                :timezone="settings.timezone"
                :busy="busy.has(item.commentId)"
                @reply="reply"
                @react="react"
                @remove="remove"
              >
                <div v-if="target?.commentId === item.commentId" class="reply-composer">
                  <SkillCommentComposer v-model="replyDraft" :loading="posting" :label="'回复 ' + target.author?.displayName" @send="send(true)" />
                  <a-button type="link" size="small" class="cancel-reply-btn" :disabled="posting" @click="cancelReply">取消回复</a-button>
                </div>
              </SkillCommentItem>
              <SkillReplyPagination
                v-if="replies[root.commentId]!.result"
                :current-page="replies[root.commentId]!.page"
                :total-pages="Math.max(1, Math.ceil(replies[root.commentId]!.result!.total / replies[root.commentId]!.size))"
                :disabled="posting || replies[root.commentId]!.loading"
                @change="replyPage(root.commentId, $event)"
                @collapse="collapseReplies(root.commentId)"
              />
            </a-spin>
          </template>
        </div>
      </div>

      <PaginationBar
        v-if="result?.total"
        :current-page="page"
        :page-size="size"
        :total="result.total"
        :total-pages="totalPages"
        :page-jump-id="'comment-roots-' + skillId"
        @update:current-page="changePage"
        @update:page-size="changeSize"
      />
    </a-spin>
  </section>
</template>

<style lang="scss" scoped>
.skill-comments {
  border: 1px solid $color-border;
  background: $color-bg;
  border-radius: $radius-card;
  padding: 22px 24px;
  margin-top: 20px;
  min-width: 0;
}

.comment-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 18px 0 4px;
  padding-bottom: 12px;
  border-bottom: 1px solid $color-border;
  font-size: 13px;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }
}

.comment-alert {
  margin: 12px 0;
}

.comment-empty {
  padding: 40px 0;
}

.comment-thread {
  border-bottom: 1px solid $color-border;
  padding: 4px 0;

  &:last-of-type {
    border-bottom: 0;
  }
}

.thread-replies {
  margin: 0 0 12px 44px;
  padding-left: 16px;
  border-left: 2px solid $color-border;
}

.expand-replies-btn {
  padding-inline: 0;
}

.reply-composer {
  margin-top: 10px;
}

.cancel-reply-btn {
  margin-top: 4px;
  padding-inline: 0;
  color: $color-text-tertiary;
}

:deep(.pagination-bar) {
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
}

@media (max-width: 600px) {
  .skill-comments {
    padding: 16px;
  }

  .thread-replies {
    margin-left: 14px;
    padding-left: 12px;
  }
}
</style>
