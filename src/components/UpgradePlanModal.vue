<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import {
  CheckOutlined,
  CrownOutlined,
  DownOutlined,
  InfoCircleOutlined,
  LockOutlined,
  RocketOutlined,
  TeamOutlined,
  UpOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import {
  PLAN_TIER_LABELS,
  PLAN_TIER_RANK,
  type TenantPlanCatalogItem,
  type TenantPlanEntitlement,
  type TenantPlanTier,
} from '@/types/tenantPlan'

const planStore = useTenantPlanStore()

const matrixExpanded = ref(false)
const confirmingTier = ref<'STANDARD' | 'PREMIUM' | null>(null)

watch(() => planStore.modalOpen, (open) => {
  if (!open) {
    confirmingTier.value = null
  }
})

const plan = computed(() => planStore.plan)
const currentTier = computed<TenantPlanTier>(() => planStore.currentTier)
const currentRank = computed(() => PLAN_TIER_RANK[currentTier.value])
const billingCycle = computed({
  get: () => planStore.billingCycle,
  set: (value) => { planStore.billingCycle = value },
})

const catalog = computed<TenantPlanCatalogItem[]>(() => plan.value?.catalog ?? [])
const confirmingCatalogItem = computed<TenantPlanCatalogItem | null>(() =>
  confirmingTier.value ? catalog.value.find((item) => item.tier === confirmingTier.value) ?? null : null,
)
const confirmPriceText = computed(() => {
  const item = confirmingCatalogItem.value
  if (!item) return ''
  return billingCycle.value === 'YEARLY'
    ? `¥${item.yearlyTotalPriceYuan}/年（折合 ¥${item.yearlyMonthlyPriceYuan}/月）`
    : `¥${item.monthlyPriceYuan}/月`
})

const disabledReasonBanner = computed<{ type: 'info' | 'warning'; title: string; desc: string; showCreateTeam?: boolean } | null>(() => {
  const reason = plan.value?.upgradeDisabledReason
  if (!reason || reason === 'ALREADY_HIGHEST') return null
  if (reason === 'PERSONAL_TENANT') {
    return {
      type: 'info',
      title: '个人租户固定为免费版',
      desc: '个人租户仅限本人使用且不可升级方案。如需团队协作、多模态调用、调用审计或租户级成本管控，请新建团队租户后升级。',
      showCreateTeam: true,
    }
  }
  if (reason === 'ROLE_NOT_ADMIN') {
    return {
      type: 'info',
      title: '仅租户管理员可执行方案升级',
      desc: '你当前角色为普通成员，可浏览各档位权益对比；如需升级，请联系本租户超级管理员或管理员操作。',
    }
  }
  if (reason === 'DIRECT_UPGRADE_DISABLED') {
    return {
      type: 'warning',
      title: '当前环境暂未开放自助直接升级',
      desc: '当前环境已关闭免支付直接升级开关，请联系平台管理员协助开通或等待支付能力接入。',
    }
  }
  return null
})

function displayPrice(item: TenantPlanCatalogItem): string {
  if (item.tier === 'FREE') return '0'
  return String(billingCycle.value === 'YEARLY' ? item.yearlyMonthlyPriceYuan : item.monthlyPriceYuan)
}

function priceSubtext(item: TenantPlanCatalogItem): string {
  if (item.tier === 'FREE') return '永久免费 · 个人租户与初创团队起步'
  if (billingCycle.value === 'YEARLY') {
    return `按年计费 ¥${item.yearlyTotalPriceYuan}/年（立省 20%）`
  }
  return `按月计费 · 切换年付享 ¥${item.yearlyMonthlyPriceYuan}/月`
}

function formatBytesMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))}MB`
}

function tierHighlights(item: TenantPlanCatalogItem): string[] {
  const e = item.entitlement
  if (item.tier === 'FREE') {
    return [
      `团队最多 ${e.maxMembers} 名成员（个人租户固定 1 人 · 单账号限 1 个免费团队）`,
      `接入 ${e.maxLlmServices} 个文本/Embedding 模型服务 · ${e.maxApiKeys} 个活跃 API Key`,
      `租户吞吐上限 ${e.maxRpm} RPM / ${(e.maxTpm / 1000).toLocaleString('zh-CN')}K TPM`,
      'API Key 与模型级成本硬拦截（站内信提醒）',
      `近 ${e.usageMaxRangeDays} 天按天用量趋势 · PlayGround 单模型调试与 ${e.playgroundMaxPresetsPerMember} 个预设（${e.playgroundRpm} RPM）`,
    ]
  }
  if (item.tier === 'STANDARD') {
    return [
      `团队扩展至 ${e.maxMembers} 名成员 · 额外 ${e.maxAdmins} 位管理员 · 加入审批与自定义 Logo`,
      `${e.maxLlmServices} 个模型服务 · 多模态与重排（媒体 ${formatBytesMb(e.maxMediaBytes)} / 图片 ${formatBytesMb(e.maxImageJsonBytes)}）`,
      `${e.maxApiKeys} 个活跃 API Key · ${e.maxRpm.toLocaleString('zh-CN')} RPM / ${(e.maxTpm / 1_000_000).toLocaleString('zh-CN')}M TPM · Fallback 与模型级限流`,
      `租户月度成本预算拦截 · 站内信 + 邮件预警 · 每日自动对账（${e.reconciliationRetentionDays} 天）`,
      `近 ${e.usageMaxRangeDays} 天全粒度用量与汇总导出 · ${e.auditRetentionDays} 天 S3 审计 · ${e.activityRetentionDays} 天动态`,
      `PlayGround ${e.playgroundMaxLanes} 栏并行对比 · 每人 ${e.playgroundMaxPresetsPerMember} 个预设 · 版本恢复与 Fork`,
    ]
  }
  return [
    `团队扩展至 ${e.maxMembers} 名成员 · 不限管理员人数 · 自定义 Logo 与 Banner`,
    `${e.maxLlmServices} 个模型服务 · Azure OpenAI / AWS Bedrock · 全载荷媒体（${formatBytesMb(e.maxMediaBytes)} / ${formatBytesMb(e.maxImageJsonBytes)}）`,
    `${e.maxApiKeys} 个活跃 API Key · ${e.maxRpm.toLocaleString('zh-CN')} RPM / ${(e.maxTpm / 1_000_000).toLocaleString('zh-CN')}M TPM · 高峰/低谷分时段定价`,
    `租户日/周/月全周期预算拦截 · 站内信 + 邮件 + 短信预警与自动对账（${e.reconciliationRetentionDays} 天）`,
    `近 ${e.usageMaxRangeDays} 天用量回溯与 RAW 逐请求导出 · ${e.auditRetentionDays} 天 S3 审计 · ${e.activityRetentionDays} 天动态`,
    `PlayGround ${e.playgroundMaxLanes} 栏并行对比 · 每人 ${e.playgroundMaxPresetsPerMember} 个预设（${e.playgroundRpm} RPM / ${e.playgroundRph} RPH）`,
  ]
}

function cardActionState(item: TenantPlanCatalogItem): {
  label: string
  disabled: boolean
  primary: boolean
  isCurrent: boolean
} {
  const rank = PLAN_TIER_RANK[item.tier]
  if (rank === currentRank.value) {
    return { label: '当前方案', disabled: true, primary: false, isCurrent: true }
  }
  if (rank < currentRank.value) {
    return { label: '已包含全部基础权益', disabled: true, primary: false, isCurrent: false }
  }
  const canDo = planStore.canUpgrade
  return {
    label: `升级至${item.displayName}`,
    disabled: !canDo || planStore.upgrading,
    primary: item.tier === planStore.highlightTier || item.recommended,
    isCurrent: false,
  }
}

interface ComparisonRow {
  label: string
  render: (e: TenantPlanEntitlement) => string
}

interface ComparisonDomain {
  title: string
  rows: ComparisonRow[]
}

const comparisonDomains: ComparisonDomain[] = [
  {
    title: '一、团队与协作',
    rows: [
      { label: '最大成员数', render: (e) => `${e.maxMembers} 人` },
      { label: '额外管理员人数', render: (e) => (e.maxAdmins === null ? '不限' : e.maxAdmins === 0 ? '不支持' : `${e.maxAdmins} 人`) },
      { label: '加入审批模式', render: (e) => (e.joinApprovalEnabled ? '支持管理员审批' : '仅免审批') },
      { label: '每日邀请码 / 群发通知', render: (e) => `${e.maxInviteCodesPerDay} 次 / ${e.maxNotificationsPerDay} 次` },
      { label: '租户动态记录与查询', render: (e) => (e.activityRecordingEnabled ? `支持（${e.activityRetentionDays} 天）` : '不支持') },
      { label: '品牌定制（Logo / Banner）', render: (e) => (e.customBannerEnabled ? '自定义 Logo + Banner' : e.customLogoEnabled ? '自定义 Logo + 预设头图' : '默认与预设头图') },
    ],
  },
  {
    title: '二、模型服务与多模态',
    rows: [
      { label: '接入 LLM 服务上限', render: (e) => `${e.maxLlmServices} 个` },
      { label: '多模态（图片/语音/转写）与 Rerank', render: (e) => (e.multimodalEnabled ? `开放（媒体 ${formatBytesMb(e.maxMediaBytes)} / 图片 ${formatBytesMb(e.maxImageJsonBytes)}）` : '不支持') },
      { label: '企业云协议（Azure / Bedrock）', render: (e) => (e.enterpriseCloudProtocolEnabled ? '支持' : '不支持') },
      { label: 'Fallback 备用模型切换', render: (e) => (e.fallbackEnabled ? '支持' : '不支持') },
      { label: '高峰 / 低谷分时段定价', render: (e) => (e.peakPricingEnabled ? '支持' : '仅基础价') },
    ],
  },
  {
    title: '三、API Key 与限流吞吐',
    rows: [
      { label: '活跃 API Key 上限', render: (e) => `${e.maxApiKeys} 个` },
      { label: '租户吞吐硬顶（RPM / TPM）', render: (e) => `${e.maxRpm.toLocaleString('zh-CN')} / ${e.maxTpm.toLocaleString('zh-CN')}` },
      { label: '模型级独立限流', render: (e) => (e.modelRateLimitEnabled ? '支持' : '不支持') },
    ],
  },
  {
    title: '四、预算风控与自动对账',
    rows: [
      { label: 'API Key / 模型级成本硬拦截', render: () => '支持（日/周/月）' },
      { label: '租户级总成本硬拦截', render: (e) => (e.tenantCostLimitEnabled ? `支持（${e.allowedTenantCostPeriods.map((p) => ({ DAY: '日', WEEK: '周', MONTH: '月' }[p])).join('/')}）` : '不支持') },
      { label: '成本预警与达限通知渠道', render: (e) => e.allowedAlertChannels.map((c) => ({ IN_APP: '站内信', EMAIL: '邮件', SMS: '短信' }[c])).join(' + ') },
      { label: '每日自动成本对账', render: (e) => (e.reconciliationEnabled ? `${e.reconciliationSmsEnabled ? '邮件 + 短信' : '邮件'}（${e.reconciliationRetentionDays} 天）` : '不支持') },
    ],
  },
  {
    title: '五、用量分析与调用审计',
    rows: [
      { label: '用量查询跨度与历史回溯', render: (e) => `${e.usageMaxRangeDays} 天` },
      { label: '统计粒度（小时/天/周/月）', render: (e) => (e.usageAllGranularitiesEnabled ? '全粒度支持' : '仅按天') },
      { label: '报表导出（XLSX）', render: (e) => (e.usageRawExportEnabled ? '汇总 + 逐请求 RAW 明细' : e.usageSummaryExportEnabled ? '汇总报表' : '不支持') },
      { label: '模型调用审计（S3 全量体）', render: (e) => (e.auditEnabled ? `支持（${e.auditRetentionDays} 天）` : '不支持') },
    ],
  },
  {
    title: '六、PlayGround 实验工作台',
    rows: [
      { label: '并行对比最大栏位数', render: (e) => `${e.playgroundMaxLanes} 栏` },
      { label: '每人可保存预设上限', render: (e) => `${e.playgroundMaxPresetsPerMember} 个` },
      { label: '预设版本历史恢复与分支 Fork', render: (e) => (e.playgroundVersionRestoreEnabled ? '支持' : '不支持') },
      { label: '单模型调试速率（RPM / RPH）', render: (e) => `${e.playgroundRpm} RPM / ${e.playgroundRph} RPH` },
    ],
  },
]

function startConfirm(tier: TenantPlanTier) {
  if (tier !== 'STANDARD' && tier !== 'PREMIUM') return
  if (!planStore.canUpgrade || planStore.upgrading) return
  confirmingTier.value = tier
}

function closeConfirmModal() {
  if (planStore.upgrading) return
  confirmingTier.value = null
}

async function confirmUpgrade() {
  if (!confirmingTier.value) return
  const target = confirmingTier.value
  try {
    await planStore.upgradePlan(target, billingCycle.value)
    confirmingTier.value = null
    message.success(`已将「${plan.value?.tenantName ?? '当前租户'}」升级至${PLAN_TIER_LABELS[target]}，新权益已立即生效`)
  } catch {
    // handled by interceptor
  }
}

function handleCreateTeamNavigation(event: MouseEvent, navigate: (e?: MouseEvent) => Promise<void | unknown>) {
  planStore.closeUpgradeModal()
  void navigate(event)
}
</script>

<template>
  <a-modal
    :open="planStore.modalOpen"
    :footer="null"
    :width="1020"
    :mask-closable="!planStore.upgrading"
    :closable="!planStore.upgrading"
    centered
    wrap-class-name="upgrade-plan-modal-wrap"
    @cancel="planStore.closeUpgradeModal()"
  >
    <a-spin :spinning="planStore.loading && !plan">
      <div class="plan-modal">
        <header class="modal-head">
          <div class="head-left">
            <div class="head-title-row">
              <RocketOutlined class="head-icon" />
              <h2>升级租户方案</h2>
              <span v-if="plan" class="current-pill" :class="`tier-${currentTier.toLowerCase()}`">
                当前：{{ plan.planDisplayName }}
              </span>
            </div>
            <p class="head-subtitle">
              <template v-if="plan">
                当前租户「<strong>{{ plan.tenantName }}</strong>」（{{ plan.tenantType === 'TEAM' ? '团队租户' : '个人租户' }}）· 升级后新配额与功能即刻生效
              </template>
              <template v-else>
                选择最适合当前团队规模与 AI 网关吞吐需求的方案
              </template>
            </p>
          </div>
          <div class="cycle-switch" role="radiogroup" aria-label="计费周期">
            <button
              type="button"
              class="cycle-btn"
              :class="{ active: billingCycle === 'MONTHLY' }"
              @click="billingCycle = 'MONTHLY'"
            >
              按月
            </button>
            <button
              type="button"
              class="cycle-btn"
              :class="{ active: billingCycle === 'YEARLY' }"
              @click="billingCycle = 'YEARLY'"
            >
              按年 <span class="save-badge">省 20%</span>
            </button>
          </div>
        </header>

        <div v-if="disabledReasonBanner" class="context-banner" :class="disabledReasonBanner.type">
          <InfoCircleOutlined class="banner-icon" />
          <div class="banner-copy">
            <strong>{{ disabledReasonBanner.title }}</strong>
            <p>{{ disabledReasonBanner.desc }}</p>
          </div>
          <router-link
            v-if="disabledReasonBanner.showCreateTeam"
            to="/tenants?action=create"
            custom
            v-slot="{ href, navigate }"
          >
            <a-button
              type="primary"
              size="small"
              :href="href"
              @click="handleCreateTeamNavigation($event, navigate)"
            >
              <TeamOutlined /> 创建团队租户
            </a-button>
          </router-link>
        </div>

        <div v-if="planStore.hasSoftLocks" class="context-banner warning">
          <WarningOutlined class="banner-icon" />
          <div class="banner-copy">
            <strong>当前租户存在 {{ planStore.softLockedItems.length }} 项资源超出方案上限（已软锁定）</strong>
            <p>
              存量资源仍可正常查看与运行，但暂停新增以下资源直至升级方案或缩减至上限内：
              <span v-for="(item, idx) in planStore.softLockedItems" :key="item.resource">
                {{ idx > 0 ? '、' : '' }}<strong>{{ item.label }}（{{ item.used }}/{{ item.limit }}）</strong>
              </span>
            </p>
          </div>
        </div>

        <section class="tier-grid" aria-label="租户方案列表">
          <article
            v-for="item in catalog"
            :key="item.tier"
            class="tier-card"
            :class="[
              `tier-${item.tier.toLowerCase()}`,
              {
                recommended: item.recommended,
                highlighted: planStore.highlightTier === item.tier && item.tier !== currentTier,
                current: item.tier === currentTier,
              },
            ]"
          >
            <div class="card-top">
              <div class="tier-name-row">
                <h3>
                  <CrownOutlined v-if="item.tier === 'PREMIUM'" class="crown-icon" />
                  {{ item.displayName }}
                </h3>
                <span v-if="item.tier === currentTier" class="card-tag current-tag">当前方案</span>
                <span v-else-if="item.recommended" class="card-tag rec-tag">推荐</span>
              </div>
              <p class="tier-tagline">{{ item.tagline }}</p>
            </div>

            <div class="price-block">
              <div class="price-line">
                <span class="currency">¥</span>
                <span class="amount">{{ displayPrice(item) }}</span>
                <span class="unit">/ 月</span>
              </div>
              <div class="price-sub">{{ priceSubtext(item) }}</div>
            </div>

            <a-button
              block
              size="large"
              :type="cardActionState(item).primary && !cardActionState(item).disabled ? 'primary' : 'default'"
              :disabled="cardActionState(item).disabled"
              class="tier-cta"
              @click="startConfirm(item.tier)"
            >
              <LockOutlined v-if="cardActionState(item).disabled && !cardActionState(item).isCurrent && PLAN_TIER_RANK[item.tier] > currentRank" />
              {{ cardActionState(item).label }}
            </a-button>

            <ul class="highlight-list">
              <li v-for="bullet in tierHighlights(item)" :key="bullet">
                <CheckOutlined class="check-icon" />
                <span>{{ bullet }}</span>
              </li>
            </ul>
          </article>
        </section>

        <div class="matrix-toggle-wrap">
          <button type="button" class="matrix-toggle" @click="matrixExpanded = !matrixExpanded">
            <span>{{ matrixExpanded ? '收起完整权益对比矩阵' : '展开 6 大领域完整权益对比矩阵' }}</span>
            <UpOutlined v-if="matrixExpanded" />
            <DownOutlined v-else />
          </button>
        </div>

        <section v-if="matrixExpanded && catalog.length === 3" class="matrix-section" aria-label="完整权益对比">
          <table class="matrix-table">
            <thead>
              <tr>
                <th>能力项</th>
                <th v-for="item in catalog" :key="item.tier" :class="{ current: item.tier === currentTier }">
                  {{ item.displayName }}
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-for="domain in comparisonDomains" :key="domain.title">
                <tr class="domain-row">
                  <td colspan="4">{{ domain.title }}</td>
                </tr>
                <tr v-for="row in domain.rows" :key="row.label">
                  <td class="feature-label">{{ row.label }}</td>
                  <td v-for="item in catalog" :key="item.tier" :class="{ current: item.tier === currentTier }">
                    {{ row.render(item.entitlement) }}
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </section>
      </div>
    </a-spin>
  </a-modal>

  <a-modal
    :open="Boolean(confirmingTier)"
    title="确认升级方案"
    :width="440"
    :z-index="1100"
    :confirm-loading="planStore.upgrading"
    :mask-closable="!planStore.upgrading"
    :closable="!planStore.upgrading"
    :cancel-button-props="{ disabled: planStore.upgrading }"
    ok-text="确认升级"
    cancel-text="取消"
    centered
    @ok="confirmUpgrade"
    @cancel="closeConfirmModal"
  >
    <div v-if="confirmingTier" class="upgrade-confirm-body">
      <p class="confirm-lead">
        确认将「<strong>{{ plan?.tenantName }}</strong>」升级至<strong>{{ PLAN_TIER_LABELS[confirmingTier] }}</strong>？
      </p>
      <div class="confirm-summary">
        <div class="summary-row">
          <span>方案变更</span>
          <strong>{{ plan?.planDisplayName }} → {{ PLAN_TIER_LABELS[confirmingTier] }}</strong>
        </div>
        <div class="summary-row">
          <span>计费周期</span>
          <strong>{{ billingCycle === 'YEARLY' ? '按年' : '按月' }}<template v-if="confirmPriceText"> · {{ confirmPriceText }}</template></strong>
        </div>
      </div>
      <p class="confirm-note">确认后即刻生效并解锁全部对应配额与能力。</p>
    </div>
  </a-modal>
</template>

<style lang="scss" scoped>
.plan-modal {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-right: 28px;
}

.head-title-row {
  display: flex;
  align-items: center;
  gap: 10px;

  h2 {
    margin: 0;
    color: $color-text-primary;
    font-size: $font-size-h2;
    font-weight: 600;
  }
}

.head-icon {
  color: $color-primary;
  font-size: 20px;
}

.head-subtitle {
  margin: 6px 0 0;
  color: $color-text-secondary;
  font-size: 13px;

  strong {
    color: $color-text-primary;
  }
}

.current-pill {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;

  &.tier-free {
    color: $color-text-secondary;
    background: $color-bg-secondary;
    border: 1px solid $color-border;
  }

  &.tier-standard {
    color: $color-primary;
    background: theme-alpha('link', 0.12);
    border: 1px solid theme-alpha('link', 0.25);
  }

  &.tier-premium {
    color: $color-warning;
    background: theme-alpha('warning', 0.14);
    border: 1px solid theme-alpha('warning', 0.3);
  }
}

.cycle-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  flex-shrink: 0;
}

.cycle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: $color-text-secondary;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &.active {
    background: $color-bg;
    color: $color-text-primary;
    box-shadow: $shadow-light;
  }
}

.save-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: theme-alpha('success', 0.14);
  color: $color-success;
  font-size: 11px;
  font-weight: 600;
}

.context-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: $radius-input;
  border: 1px solid $color-border;

  &.info {
    background: theme-alpha('link', 0.06);
    border-color: theme-alpha('link', 0.22);

    .banner-icon { color: $color-primary; }
  }

  &.warning {
    background: theme-alpha('warning', 0.08);
    border-color: theme-alpha('warning', 0.3);

    .banner-icon { color: $color-warning; }
  }
}

.banner-icon {
  font-size: 18px;
  flex-shrink: 0;
}

.banner-copy {
  flex: 1;
  min-width: 0;

  strong {
    display: block;
    color: $color-text-primary;
    font-size: 13px;
  }

  p {
    margin: 3px 0 0;
    color: $color-text-secondary;
    font-size: 12px;
    line-height: 1.55;
  }
}

.upgrade-confirm-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 4px;
}

.confirm-lead {
  margin: 0;
  color: $color-text-primary;
  font-size: 14px;
  line-height: 1.6;
}

.confirm-summary {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;

  span {
    color: $color-text-secondary;
  }

  strong {
    color: $color-text-primary;
    font-weight: 600;
  }
}

.confirm-note {
  margin: 0;
  color: $color-text-secondary;
  font-size: 12px;
  line-height: 1.55;
}

.tier-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}

.tier-card {
  display: flex;
  flex-direction: column;
  padding: 20px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &.recommended {
    border-color: theme-alpha('link', 0.45);
    box-shadow: 0 4px 20px theme-alpha('link', 0.08);
  }

  &.highlighted {
    border-color: $color-primary;
    box-shadow: 0 0 0 2px theme-alpha('link', 0.15);
  }

  &.tier-premium.highlighted {
    border-color: $color-warning;
    box-shadow: 0 0 0 2px theme-alpha('warning', 0.16);
  }
}

.tier-name-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;

  h3 {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: $color-text-primary;
    font-size: 18px;
    font-weight: 600;
  }
}

.crown-icon {
  color: $color-warning;
}

.card-tag {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.rec-tag {
  background: theme-alpha('link', 0.12);
  color: $color-primary;
}

.current-tag {
  background: $color-bg-secondary;
  color: $color-text-secondary;
  border: 1px solid $color-border;
}

.tier-tagline {
  margin: 6px 0 0;
  color: $color-text-secondary;
  font-size: 12px;
  min-height: 36px;
  line-height: 1.5;
}

.price-block {
  margin: 14px 0 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid $color-border;
}

.price-line {
  display: flex;
  align-items: baseline;
  gap: 3px;
  color: $color-text-primary;
}

.currency {
  font-size: 16px;
  font-weight: 600;
}

.amount {
  font-size: 32px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.unit {
  color: $color-text-secondary;
  font-size: 13px;
}

.price-sub {
  margin-top: 6px;
  color: $color-text-secondary;
  font-size: 12px;
}

.tier-cta {
  margin-bottom: 16px;
  font-weight: 500;
}

.highlight-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;

  li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    color: $color-text-primary;
    font-size: 13px;
    line-height: 1.45;
  }
}

.check-icon {
  margin-top: 3px;
  color: $color-primary;
  font-size: 12px;
  flex-shrink: 0;
}

.tier-premium .check-icon {
  color: $color-warning;
}

.matrix-toggle-wrap {
  display: flex;
  justify-content: center;
}

.matrix-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid $color-border;
  border-radius: 999px;
  background: $color-bg-secondary;
  color: $color-text-secondary;
  font-size: 12px;
  cursor: pointer;
  transition: color 0.15s ease, border-color 0.15s ease;

  &:hover {
    color: $color-primary;
    border-color: theme-alpha('link', 0.4);
  }
}

.matrix-section {
  max-height: 360px;
  overflow: auto;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
}

.matrix-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12px;

  th,
  td {
    padding: 10px 14px;
    border-bottom: 1px solid $color-border;
    text-align: left;
    color: $color-text-primary;
  }

  tbody td {
    background-color: $color-bg;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background-color: $color-bg-secondary;
    font-weight: 600;
  }

  thead th.current {
    background-color: $color-bg-secondary;
    background-image: linear-gradient(theme-alpha('link', 0.08), theme-alpha('link', 0.08));
    color: $color-primary;
  }

  tbody td.current {
    background-color: $color-bg;
    background-image: linear-gradient(theme-alpha('link', 0.04), theme-alpha('link', 0.04));
  }

  .domain-row td {
    background-color: $color-bg-secondary;
    background-image: none;
    color: $color-text-secondary;
    font-weight: 600;
    padding: 8px 14px;
  }

  .feature-label {
    color: $color-text-secondary;
    width: 34%;
  }
}

@media (max-width: 860px) {
  .modal-head {
    flex-direction: column;
    padding-right: 0;
  }

  .tier-grid {
    grid-template-columns: 1fr;
  }
}
</style>
