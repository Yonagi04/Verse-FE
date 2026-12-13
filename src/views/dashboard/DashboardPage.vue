<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUserStore } from '@/stores/user'
import { useTenantStore } from '@/stores/tenant'
import { usePlaygroundStore } from '@/stores/playground'
import { formatTenantActivity } from '@/utils/tenantActivity'
import {
  formatBigIntCount,
  formatCompactTokens,
  formatRoleLabel,
  formatTenantTypeLabel,
  formatWorkbenchYuan,
  getTimeGreeting,
} from '@/utils/workbench'
import { useWorkbenchData } from './useWorkbenchData'
import WorkbenchTrendCard from './components/WorkbenchTrendCard.vue'
import WorkbenchBreakdownCard from './components/WorkbenchBreakdownCard.vue'
import WorkbenchRecentLogsCard from './components/WorkbenchRecentLogsCard.vue'
import WorkbenchBudgetCard from './components/WorkbenchBudgetCard.vue'
import WorkbenchQuickstartModal from './components/WorkbenchQuickstartModal.vue'
import {
  ApiOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CheckCircleFilled,
  CodeOutlined,
  DashboardOutlined,
  ExperimentOutlined,
  KeyOutlined,
  PlusOutlined,
  ThunderboltOutlined,
  WalletOutlined,
} from '@ant-design/icons-vue'

const userStore = useUserStore()
const tenantStore = useTenantStore()
const playgroundStore = usePlaygroundStore()

const {
  activeTenantId,
  currentTenant,
  isAuditPlanAllowed,
  isActivityPlanAllowed,
  is30dTrendAllowed,
  canManageLlm,
  canReadAllUsage,
  llmCount,
  llmServices,
  apiKeyCount,
  usage,
  usageLoading,
  trendRange,
  activeTrendPoints,
  activeTrendLoading,
  breakdownDim,
  breakdown,
  breakdownLoading,
  recentLogs,
  logsLoading,
  costLoading,
  budgetView,
  visibleAnnouncements,
  unreviewedJoinCount,
  activities,
  activitiesLoading,
  activitiesDisabled,
  featuredSkills,
  skillsLoading,
  onboardingSteps,
  showOnboarding,
  dismissAnnouncement,
  dismissOnboarding,
  loadAll,
  loadFeaturedSkills,
} = useWorkbenchData()

const quickstartOpen = ref(false)
const greeting = computed(() => getTimeGreeting())
const displayName = computed(() => userStore.user?.nickname || userStore.user?.username || '开发者')
const playgroundEnabled = computed(() => Boolean(playgroundStore.status?.enabled))
const completedStepsCount = computed(() => onboardingSteps.value.filter((s) => s.done).length)
const onboardingPercent = computed(() => {
  if (!onboardingSteps.value.length) return 0
  return Math.round((completedStepsCount.value / onboardingSteps.value.length) * 100)
})

const showBudgetAlert = computed(
  () => budgetView.value.status === 'warning' || budgetView.value.status === 'limited',
)

const formattedActivities = computed(() =>
  activities.value.map((item) => ({
    raw: item,
    formatted: formatTenantActivity(item),
  })),
)

onMounted(() => {
  void loadAll()
  void loadFeaturedSkills()
})
</script>

<template>
  <div class="workbench">
    <!-- ① 可行动页头 -->
    <header class="wb-header">
      <div class="wb-header-left">
        <div class="title-row">
          <h2 class="page-title">{{ greeting }}，{{ displayName }}</h2>
          <a-tag v-if="currentTenant" color="processing">{{ formatRoleLabel(currentTenant.role) }}</a-tag>
          <a-tag v-if="currentTenant">{{ formatTenantTypeLabel(currentTenant.type) }}</a-tag>
        </div>
        <p class="page-desc">
          <template v-if="currentTenant">
            当前工作空间：<strong>{{ currentTenant.name }}</strong>
            <template v-if="usage?.updatedAt"> · 用量更新于 {{ usage.updatedAt.replace('T', ' ').slice(0, 16) }}</template>
          </template>
          <template v-else>请选择或创建一个租户工作空间以开始使用 Verse LLM 网关</template>
        </p>
      </div>

      <div v-if="activeTenantId" class="wb-header-actions">
        <a-button @click="quickstartOpen = true">
          <CodeOutlined /> API 快速接入
        </a-button>
        <router-link v-if="canManageLlm" to="/llm-services" custom v-slot="{ href, navigate }">
          <a-button :href="href" @click="navigate">
            <PlusOutlined /> 添加模型服务
          </a-button>
        </router-link>
        <router-link to="/api-keys" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">
            <KeyOutlined /> 管理 API Key
          </a-button>
        </router-link>
      </div>
    </header>

    <!-- 租户初始化降级提示 -->
    <a-alert
      v-if="!tenantStore.initialized"
      type="warning"
      message="租户资料暂时未完成加载，你的登录已成功。"
      show-icon
    >
      <template #action>
        <a-button size="small" :loading="tenantStore.isLoading" @click="tenantStore.initialize(true).catch(() => {})">
          重新加载
        </a-button>
      </template>
    </a-alert>

    <!-- 无有效租户空态 -->
    <a-card v-if="!activeTenantId" class="wb-card">
      <a-empty description="暂无有效当前租户，请先进入租户管理选择或创建租户">
        <router-link to="/tenants" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">前往租户管理</a-button>
        </router-link>
      </a-empty>
    </a-card>

    <template v-else>
      <!-- ② 条件横幅区：预算告警 + 租户最新公告 -->
      <section v-if="showBudgetAlert || visibleAnnouncements.length" class="banner-stack">
        <a-alert
          v-if="showBudgetAlert"
          :type="budgetView.status === 'limited' ? 'error' : 'warning'"
          :message="`预算提醒：${budgetView.message}`"
          show-icon
        >
          <template v-if="canManageLlm" #action>
            <router-link :to="`/tenants/${activeTenantId}`" custom v-slot="{ href, navigate }">
              <a-button size="small" :href="href" @click="navigate">查看预算</a-button>
            </router-link>
          </template>
        </a-alert>

        <a-alert
          v-for="item in visibleAnnouncements.slice(0, 1)"
          :key="item.notificationId"
          :type="item.severity === 'CRITICAL' ? 'error' : item.severity === 'WARNING' ? 'warning' : 'info'"
          :message="`租户公告 · ${item.title}`"
          :description="item.content"
          show-icon
          closable
          @close="dismissAnnouncement(item.notificationId)"
        />
      </section>

      <!-- ③ 新手快速上手引导条 -->
      <a-card v-if="showOnboarding" class="wb-card onboarding-card">
        <template #title>
          <div class="onboarding-head">
            <span class="card-title-text">快速上手 Verse LLM 网关</span>
            <div class="onboarding-progress">
              <span class="progress-text">已完成 {{ completedStepsCount }} / {{ onboardingSteps.length }} 步</span>
              <a-progress :percent="onboardingPercent" :show-info="false" size="small" style="width: 110px" />
              <a-button type="text" size="small" @click="dismissOnboarding">暂不需要</a-button>
            </div>
          </div>
        </template>
        <div class="steps-grid">
          <div v-for="(step, idx) in onboardingSteps" :key="step.id" class="step-item" :class="{ done: step.done }">
            <div>
              <div class="step-top">
                <CheckCircleFilled v-if="step.done" class="step-done-icon" />
                <span v-else class="step-num">{{ idx + 1 }}</span>
                <a-tag :color="step.done ? 'success' : 'default'">{{ step.done ? '已完成' : '待完成' }}</a-tag>
              </div>
              <div class="step-title">{{ step.title }}</div>
              <div class="step-desc">{{ step.description }}</div>
            </div>
            <div class="step-action">
              <a-button
                v-if="step.actionType === 'quickstart'"
                size="small"
                :type="step.done ? 'default' : 'primary'"
                @click="quickstartOpen = true"
              >
                {{ step.actionLabel }}
              </a-button>
              <router-link v-else-if="step.route" :to="step.route" custom v-slot="{ href, navigate }">
                <a-button size="small" :type="step.done ? 'default' : 'primary'" :href="href" @click="navigate">
                  {{ step.actionLabel }}
                </a-button>
              </router-link>
            </div>
          </div>
        </div>
      </a-card>

      <!-- ④ 16 + 8 非对称双栏工作台 -->
      <a-row :gutter="[16, 16]" class="main-grid">
        <!-- 左侧 16 栅格：核心监控与业务流 -->
        <a-col :xs="24" :xl="16" class="col-stack">
          <!-- A. 4 大可点击下钻 KPI 卡片 -->
          <a-row :gutter="[14, 14]">
            <a-col :xs="24" :sm="12" :lg="6">
              <router-link to="/usage" class="kpi-link">
                <a-card class="wb-card kpi-card" :loading="usageLoading" hoverable>
                  <div class="kpi-top">
                    <span class="kpi-label">今日预估费用</span>
                    <WalletOutlined class="kpi-icon primary" />
                  </div>
                  <div class="kpi-value">{{ formatWorkbenchYuan(usage?.today.estimatedCostFen, '--') }}</div>
                  <div class="kpi-sub">
                    {{ budgetView.status === 'normal' || budgetView.status === 'warning' || budgetView.status === 'limited'
                      ? `${budgetView.periodLabel}已用 ${budgetView.percent}%`
                      : '点击查看费用明细' }}
                  </div>
                </a-card>
              </router-link>
            </a-col>

            <a-col :xs="24" :sm="12" :lg="6">
              <router-link to="/usage" class="kpi-link">
                <a-card class="wb-card kpi-card" :loading="usageLoading" hoverable>
                  <div class="kpi-top">
                    <span class="kpi-label">今日 Token 消耗</span>
                    <BarChartOutlined class="kpi-icon purple" />
                  </div>
                  <div class="kpi-value">{{ formatBigIntCount(usage?.today.totalTokens) }}</div>
                  <div class="kpi-sub">
                    入 {{ formatCompactTokens(usage?.today.inputTokens) }} · 出 {{ formatCompactTokens(usage?.today.outputTokens) }}
                  </div>
                </a-card>
              </router-link>
            </a-col>

            <a-col :xs="24" :sm="12" :lg="6">
              <router-link :to="isAuditPlanAllowed ? '/logs' : '/usage'" class="kpi-link">
                <a-card class="wb-card kpi-card" :loading="usageLoading" hoverable>
                  <div class="kpi-top">
                    <span class="kpi-label">今日 API 调用</span>
                    <DashboardOutlined class="kpi-icon success" />
                  </div>
                  <div class="kpi-value">{{ formatBigIntCount(usage?.today.requestCount) }}</div>
                  <div class="kpi-sub">
                    近 7 天累计 {{ formatBigIntCount(usage?.recent7Days.total.requestCount) }} 次
                  </div>
                </a-card>
              </router-link>
            </a-col>

            <a-col :xs="24" :sm="12" :lg="6">
              <router-link to="/llm-services" class="kpi-link">
                <a-card class="wb-card kpi-card" hoverable>
                  <div class="kpi-top">
                    <span class="kpi-label">可用网关资产</span>
                    <ApiOutlined class="kpi-icon warning" />
                  </div>
                  <div class="kpi-value">
                    {{ llmCount ?? '--' }} <span class="kpi-unit">模型</span> · {{ apiKeyCount ?? '--' }} <span class="kpi-unit">Key</span>
                  </div>
                  <div class="kpi-sub">点击管理模型与凭据</div>
                </a-card>
              </router-link>
            </a-col>
          </a-row>

          <!-- B. 交互式用量与成本趋势主图 -->
          <WorkbenchTrendCard
            v-model:range="trendRange"
            :points="activeTrendPoints"
            :loading="activeTrendLoading"
            :data-delay-minutes="usage?.dataDelayMinutes"
            :allow-30d="is30dTrendAllowed"
          />

          <!-- C. Top 消耗排行 -->
          <WorkbenchBreakdownCard
            v-model:dimension="breakdownDim"
            :breakdown="breakdown"
            :can-read-all="canReadAllUsage"
            :loading="breakdownLoading"
          />

          <!-- D. 最近调用记录（标准版及以上开放） -->
          <WorkbenchRecentLogsCard
            v-if="isAuditPlanAllowed"
            :tenant-id="activeTenantId"
            :logs="recentLogs"
            :loading="logsLoading"
          />
        </a-col>

        <!-- 右侧 8 栅格：快捷行动、预算、待办动态与生态发现 -->
        <a-col :xs="24" :xl="8" class="col-stack">
          <!-- E. 快捷入口面板 -->
          <a-card class="wb-card">
            <template #title>
              <span class="card-title-text"><ThunderboltOutlined class="title-icon" /> 快捷入口</span>
            </template>
            <div class="quick-grid">
              <button type="button" class="quick-tile" @click="quickstartOpen = true">
                <CodeOutlined class="tile-icon primary" />
                <div class="tile-title">API 快速接入</div>
                <div class="tile-desc">复制 cURL / SDK 示例</div>
              </button>

              <router-link v-if="playgroundEnabled" to="/playground" custom v-slot="{ href, navigate }">
                <a :href="href" class="quick-tile" @click="navigate">
                  <ExperimentOutlined class="tile-icon purple" />
                  <div class="tile-title">PlayGround</div>
                  <div class="tile-desc">多模型实时对比调试</div>
                </a>
              </router-link>
              <router-link v-else to="/llm-services" custom v-slot="{ href, navigate }">
                <a :href="href" class="quick-tile" @click="navigate">
                  <ApiOutlined class="tile-icon purple" />
                  <div class="tile-title">模型服务</div>
                  <div class="tile-desc">配置与管理模型渠道</div>
                </a>
              </router-link>

              <router-link to="/api-keys" custom v-slot="{ href, navigate }">
                <a :href="href" class="quick-tile" @click="navigate">
                  <KeyOutlined class="tile-icon warning" />
                  <div class="tile-title">API Key 管理</div>
                  <div class="tile-desc">创建凭据与单 Key 限额</div>
                </a>
              </router-link>

              <router-link to="/usage" custom v-slot="{ href, navigate }">
                <a :href="href" class="quick-tile" @click="navigate">
                  <BarChartOutlined class="tile-icon success" />
                  <div class="tile-title">用量与对账</div>
                  <div class="tile-desc">多维统计与报表导出</div>
                </a>
              </router-link>
            </div>
          </a-card>

          <!-- F. 预算与风控卡片 -->
          <WorkbenchBudgetCard
            :tenant-id="activeTenantId"
            :budget="budgetView"
            :can-manage="canManageLlm"
            :loading="costLoading"
          />

          <!-- G. 待办与租户动态（免费版仅在存在待审批申请时展示待办，不展示动态模块） -->
          <a-card v-if="isActivityPlanAllowed || unreviewedJoinCount > 0" class="wb-card" :loading="activitiesLoading">
            <template #title>
              <span class="card-title-text">{{ isActivityPlanAllowed ? '待办与租户动态' : '成员加入待办' }}</span>
            </template>
            <template v-if="isActivityPlanAllowed" #extra>
              <router-link :to="`/tenants/${activeTenantId}/activities`" class="inline-link">全部动态 →</router-link>
            </template>

            <div v-if="unreviewedJoinCount > 0" class="approval-box">
              <span>有 <strong>{{ unreviewedJoinCount }}</strong> 条成员加入申请待审批</span>
              <router-link :to="{ path: `/tenants/${activeTenantId}`, query: { tab: 'invites' } }" custom v-slot="{ href, navigate }">
                <a-button type="primary" size="small" :href="href" @click="navigate">去处理</a-button>
              </router-link>
            </div>

            <template v-if="isActivityPlanAllowed">
              <div v-if="activitiesDisabled" class="card-empty">
                <a-empty :image="false" description="当前租户未开启操作动态记录">
                  <router-link
                    v-if="canManageLlm"
                    :to="{ path: `/tenants/${activeTenantId}`, query: { tab: 'settings' } }"
                    class="inline-link"
                  >
                    前往租户设置开启 →
                  </router-link>
                </a-empty>
              </div>
              <div v-else-if="!activitiesLoading && !formattedActivities.length" class="card-empty">
                <a-empty :image="false" description="暂无最近租户动态" />
              </div>
              <div v-else class="activity-list">
                <div v-for="entry in formattedActivities" :key="entry.raw.eventId" class="activity-item">
                  <span class="activity-dot"></span>
                  <div class="activity-content">
                    <div class="activity-text">
                      <strong>{{ entry.formatted.actorName }}</strong>
                      {{ entry.formatted.action }}
                      <strong v-if="entry.formatted.targetName">{{ entry.formatted.targetName }}</strong>
                    </div>
                    <div v-if="entry.formatted.detailText" class="activity-detail">{{ entry.formatted.detailText }}</div>
                    <div class="activity-time">{{ entry.raw.occurredAt.replace('T', ' ').slice(0, 16) }}</div>
                  </div>
                </div>
              </div>
            </template>
          </a-card>

          <!-- H. Skill 广场精选 -->
          <a-card class="wb-card" :loading="skillsLoading">
            <template #title>
              <span class="card-title-text"><AppstoreOutlined class="title-icon" /> Skill 广场精选</span>
            </template>
            <template #extra>
              <router-link to="/skills" class="inline-link">逛逛广场 →</router-link>
            </template>

            <div v-if="!skillsLoading && !featuredSkills.length" class="card-empty">
              <a-empty :image="false" description="暂无精选 Skill" />
            </div>
            <div v-else class="skill-list">
              <router-link
                v-for="skill in featuredSkills"
                :key="skill.skillId"
                :to="`/skills/${skill.skillId}`"
                class="skill-item"
              >
                <div class="skill-head">
                  <span class="skill-name">{{ skill.name }}</span>
                  <a-tag v-if="skill.version" color="blue">{{ skill.version }}</a-tag>
                </div>
                <div class="skill-summary">{{ skill.summary || '点击查看该 Skill 的使用说明与版本包' }}</div>
                <div class="skill-meta">发布者：{{ skill.publisher.publicName || skill.publisher.handle }}</div>
              </router-link>
            </div>
          </a-card>
        </a-col>
      </a-row>
    </template>

    <!-- API 快速接入弹窗 -->
    <WorkbenchQuickstartModal v-model:open="quickstartOpen" :services="llmServices" />
  </div>
</template>

<style lang="scss" scoped>
.workbench {
  max-width: 1440px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.wb-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.page-title {
  margin: 0;
  font-size: $font-size-title;
  font-weight: 600;
  color: $color-text-primary;
}

.page-desc {
  margin: 6px 0 0;
  font-size: $font-size-body;
  color: $color-text-secondary;
}

.wb-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.banner-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-card {
  border-radius: $radius-card;
}

.card-title-text {
  font-size: $font-size-h3;
  font-weight: 600;
  color: $color-text-primary;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.title-icon {
  color: $color-primary;
}

.inline-link {
  font-size: $font-size-caption;
  color: $color-primary;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.onboarding-card {
  border-color: theme-alpha('link', 0.3);
}

.onboarding-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.onboarding-progress {
  display: flex;
  align-items: center;
  gap: 10px;
}

.progress-text {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-weight: 400;
}

.steps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.step-item {
  padding: 14px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;

  &.done {
    background: $color-bg-secondary;
    opacity: 0.85;
  }
}

.step-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.step-num {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: theme-alpha('link', 0.12);
  color: $color-primary;
  font-size: $font-size-caption;
  font-weight: 600;
  display: grid;
  place-items: center;
}

.step-done-icon {
  font-size: 20px;
  color: $color-success;
}

.step-title {
  font-size: $font-size-body;
  font-weight: 600;
  color: $color-text-primary;
  margin-bottom: 4px;
}

.step-desc {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.5;
}

.col-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kpi-link {
  display: block;
  text-decoration: none;
  height: 100%;
}

.kpi-card {
  height: 100%;

  :deep(.ant-card-body) {
    padding: 16px;
  }
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.kpi-label {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  font-weight: 500;
}

.kpi-icon {
  font-size: 18px;

  &.primary { color: $color-primary; }
  &.purple { color: #722ed1; }
  &.success { color: $color-success; }
  &.warning { color: $color-warning; }
}

.kpi-value {
  font-size: 22px;
  font-weight: 700;
  color: $color-text-primary;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.kpi-unit {
  font-size: $font-size-caption;
  font-weight: 400;
  color: $color-text-secondary;
}

.kpi-sub {
  margin-top: 8px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.quick-tile {
  padding: 12px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  text-align: left;
  text-decoration: none;
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.15s, background 0.15s;

  &:hover {
    border-color: $color-primary;
    background: $color-bg;
  }
}

.tile-icon {
  font-size: 18px;
  margin-bottom: 2px;

  &.primary { color: $color-primary; }
  &.purple { color: #722ed1; }
  &.success { color: $color-success; }
  &.warning { color: $color-warning; }
}

.tile-title {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.tile-desc {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.approval-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: $radius-input;
  background: rgba(250, 140, 22, 0.1);
  border: 1px solid rgba(250, 140, 22, 0.3);
  font-size: $font-size-caption;
  color: $color-text-primary;
}

.activity-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.activity-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.activity-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: $color-primary;
  margin-top: 6px;
  flex-shrink: 0;
}

.activity-content {
  min-width: 0;
  flex: 1;
}

.activity-text {
  font-size: 13px;
  color: $color-text-primary;
  line-height: 1.45;
}

.activity-detail {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  margin-top: 2px;
}

.activity-time {
  font-size: 11px;
  color: $color-text-tertiary;
  margin-top: 2px;
}

.skill-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skill-item {
  display: block;
  padding: 12px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  text-decoration: none;
  color: inherit;
  transition: border-color 0.15s, background 0.15s;

  &:hover {
    border-color: $color-primary;
    background: $color-bg;
  }
}

.skill-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.skill-name {
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skill-summary {
  font-size: $font-size-caption;
  color: $color-text-secondary;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.skill-meta {
  margin-top: 6px;
  font-size: 11px;
  color: $color-text-tertiary;
}

.card-empty {
  min-height: 112px;
  display: flex;
  align-items: center;
  justify-content: center;

  :deep(.ant-empty) {
    margin: 0;
  }

  :deep(.ant-empty-image) {
    display: none;
  }

  :deep(.ant-empty-description) {
    margin: 0;
    color: $color-text-tertiary;
  }
}
</style>
