<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message, Modal } from 'ant-design-vue'
import {
  CheckOutlined,
  CrownOutlined,
  DownOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  LockOutlined,
  RocketOutlined,
  TeamOutlined,
  UpOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import {
  cancelBillingOrder,
  cancelBillingSubscription,
  createBillingOrder,
  createBillingPortalSession,
  getBillingProviders,
  getCurrentBillingSubscription,
  syncBillingOrder,
} from '@/api/billing'
import BillingProviderIcon from '@/components/billing/BillingProviderIcon.vue'
import BillingOrderListModal from '@/views/billing/BillingOrderListModal.vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import {
  BILLING_CANCEL_SOURCE_LABELS,
  BILLING_PENDING_ORDER_EXISTS_CODE,
  BILLING_PROVIDER_LABELS,
  BILLING_STATUS_META,
  BILLING_SUBSCRIPTION_STATUS_META,
  formatBillingDateTime,
  formatCancelOutcomeMessage,
  formatCurrencyAmount,
  type BillingOrderDetailRespDTO,
  type BillingOrderType,
  type BillingProviderItem,
  type BillingProviderType,
  type BillingProvidersRespDTO,
  type BillingSubscriptionCurrentRespDTO,
} from '@/types/billing'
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
const confirmingOrderType = ref<BillingOrderType>('UPGRADE')
const orderListOpen = ref(false)
const providersLoading = ref(false)
const billingProviders = ref<BillingProvidersRespDTO | null>(null)
const selectedProvider = ref<BillingProviderType | null>(null)
const creatingOrder = ref(false)
const activeOrder = ref<BillingOrderDetailRespDTO | null>(null)
const syncingActiveOrder = ref(false)
const cancelingActiveOrder = ref(false)
const currentSubscription = ref<BillingSubscriptionCurrentRespDTO | null>(null)
const cancelingSubscription = ref(false)
const openingPortal = ref(false)
const autoRenewChecked = ref(false)

watch(() => planStore.modalOpen, (open) => {
  if (!open) {
    confirmingTier.value = null
    activeOrder.value = null
    autoRenewChecked.value = false
    return
  }
  void loadBillingProvidersIfNeeded()
  void loadCurrentSubscriptionIfNeeded()
})

const plan = computed(() => planStore.plan)
const currentTier = computed<TenantPlanTier>(() => planStore.currentTier)
const currentRank = computed(() => PLAN_TIER_RANK[currentTier.value])
const billingCycle = computed({
  get: () => planStore.billingCycle,
  set: (value) => { planStore.billingCycle = value },
})

const isTeamAdmin = computed(() =>
  plan.value?.tenantType === 'TEAM' && (plan.value.role === 'ADMIN' || plan.value.role === 'SUPER_ADMIN'),
)
const usePaymentCheckout = computed(() => planStore.paymentCheckoutEnabled)
const availableProviders = computed<BillingProviderItem[]>(() => billingProviders.value?.providers ?? [])
const selectedProviderItem = computed<BillingProviderItem | null>(() =>
  availableProviders.value.find((p) => p.provider === selectedProvider.value) ?? null,
)
const formattedExpireAt = computed(() => {
  const raw = planStore.planExpireAt
  return raw ? raw.replace('T', ' ').slice(0, 16) : null
})
const formattedGraceUntil = computed(() => {
  const raw = planStore.planGraceUntil ?? currentSubscription.value?.graceUntil
  return raw ? formatBillingDateTime(raw).slice(0, 16) : null
})
const canToggleAutoRenew = computed(() =>
  usePaymentCheckout.value
  && billingCycle.value === 'MONTHLY'
  && selectedProviderItem.value?.autoRenewSupported === true
  && !activeOrder.value,
)
const firstMonthDiscountEligible = computed(() => {
  if (!confirmingTier.value) return false
  const map = currentSubscription.value?.firstMonthDiscountEligibility
  if (!map || !map[confirmingTier.value]) return true
  return map[confirmingTier.value].eligible === true
})

watch([billingCycle, selectedProviderItem], () => {
  if (!canToggleAutoRenew.value) {
    autoRenewChecked.value = false
  }
})

const catalog = computed<TenantPlanCatalogItem[]>(() => plan.value?.catalog ?? [])
const confirmingCatalogItem = computed<TenantPlanCatalogItem | null>(() =>
  confirmingTier.value ? catalog.value.find((item) => item.tier === confirmingTier.value) ?? null : null,
)
const confirmingTierPrice = computed(() => {
  if (!usePaymentCheckout.value || !confirmingTier.value || !selectedProviderItem.value || !billingProviders.value) {
    return null
  }
  const currencyPricing = billingProviders.value.pricingCatalog.find(
    (c) => c.currency === selectedProviderItem.value?.currency,
  )
  return currencyPricing?.tiers.find((t) => t.tier === confirmingTier.value) ?? null
})
const confirmRegularMonthlyPriceText = computed(() => {
  if (confirmingTierPrice.value && selectedProviderItem.value) {
    return formatCurrencyAmount(selectedProviderItem.value.currency, confirmingTierPrice.value.monthlyDisplayAmount)
  }
  const item = confirmingCatalogItem.value
  return item ? `¥${item.monthlyPriceYuan}` : ''
})
const confirmDiscountFirstMonthPriceText = computed(() => {
  if (confirmingTierPrice.value?.firstMonthAutoRenewDisplayAmount && selectedProviderItem.value) {
    return formatCurrencyAmount(
      selectedProviderItem.value.currency,
      confirmingTierPrice.value.firstMonthAutoRenewDisplayAmount,
    )
  }
  return ''
})
const confirmPriceText = computed(() => {
  if (usePaymentCheckout.value && confirmingTierPrice.value && selectedProviderItem.value) {
    if (billingCycle.value === 'MONTHLY' && autoRenewChecked.value && firstMonthDiscountEligible.value
      && confirmingTierPrice.value.firstMonthAutoRenewDisplayAmount) {
      return `${formatCurrencyAmount(
        selectedProviderItem.value.currency,
        confirmingTierPrice.value.firstMonthAutoRenewDisplayAmount,
      )}（首月 88 折）`
    }
    const display = billingCycle.value === 'YEARLY'
      ? confirmingTierPrice.value.yearlyDisplayAmount
      : confirmingTierPrice.value.monthlyDisplayAmount
    return `${formatCurrencyAmount(selectedProviderItem.value.currency, display)} / ${billingCycle.value === 'YEARLY' ? '年' : '月'}`
  }
  const item = confirmingCatalogItem.value
  if (!item) return ''
  return billingCycle.value === 'YEARLY'
    ? `¥${item.yearlyTotalPriceYuan}/年（折合 ¥${item.yearlyMonthlyPriceYuan}/月）`
    : `¥${item.monthlyPriceYuan}/月`
})

const subscriptionBannerVisible = computed(() => {
  const sub = currentSubscription.value
  if (!sub || !sub.hasSubscription || !sub.status) return false
  return sub.status === 'ACTIVE'
    || sub.status === 'PAST_DUE'
    || sub.status === 'CANCELED_AT_PERIOD_END'
    || sub.status === 'PENDING_SIGN'
})
const subscriptionStatusMeta = computed(() => {
  const status = currentSubscription.value?.status
  if (!status) return { label: '', color: 'default' }
  return BILLING_SUBSCRIPTION_STATUS_META[status] ?? { label: status, color: 'default' }
})

async function loadCurrentSubscriptionIfNeeded() {
  if (!isTeamAdmin.value) {
    currentSubscription.value = null
    return
  }
  try {
    currentSubscription.value = await getCurrentBillingSubscription({ silentError: true })
  } catch {
    currentSubscription.value = null
  }
}

async function performCancelSubscription() {
  const subNo = currentSubscription.value?.subscriptionNo
  if (!subNo || cancelingSubscription.value) return
  cancelingSubscription.value = true
  try {
    const updated = await cancelBillingSubscription({ subscriptionNo: subNo })
    currentSubscription.value = updated
    await planStore.fetchPlan(plan.value?.tenantId ?? undefined, { silent: true })
    message.success('已关闭月付自动续费，当前周期内付费权益不受影响')
  } catch {
    // handled by interceptor
  } finally {
    cancelingSubscription.value = false
  }
}

function handleCancelSubscription() {
  const sub = currentSubscription.value
  if (!sub?.subscriptionNo || cancelingSubscription.value) return
  const periodTip = sub.currentPeriodEnd
    ? `关闭后不再触发下期自动扣款，当前付费权益仍可使用至 ${formatBillingDateTime(sub.currentPeriodEnd).slice(0, 16)}。`
    : '关闭后系统将自动向支付渠道解绑协议，不再触发后续自动扣款。'
  Modal.confirm({
    title: '确认关闭月付自动续费？',
    content: periodTip,
    okText: '确认关闭',
    cancelText: '暂不关闭',
    okButtonProps: { danger: true },
    zIndex: 1006,
    onOk: () => performCancelSubscription(),
  })
}

async function handleOpenCustomerPortal() {
  if (!currentSubscription.value?.canOpenPortal || openingPortal.value) return
  openingPortal.value = true
  try {
    const resp = await createBillingPortalSession()
    if (resp.portalUrl) {
      window.location.assign(resp.portalUrl)
    }
  } catch {
    // handled by interceptor
  } finally {
    openingPortal.value = false
  }
}

async function loadBillingProvidersIfNeeded() {
  providersLoading.value = true
  try {
    const resp = await getBillingProviders({ silentError: true })
    billingProviders.value = resp
    if (resp.providers.length > 0) {
      if (!selectedProvider.value || !resp.providers.some((p) => p.provider === selectedProvider.value)) {
        selectedProvider.value = resp.providers[0].provider
      }
    } else {
      selectedProvider.value = null
    }
  } catch {
    billingProviders.value = null
  } finally {
    providersLoading.value = false
  }
}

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
      `${e.maxApiKeys} 个活跃 API Key · ${e.maxRpm.toLocaleString('zh-CN')} RPM / ${(e.maxTpm / 1_000_000).toLocaleString('zh-CN')}M TPM · Fallback 与模型级限流 · 智能模型路由（model="auto"）与 ${e.maxCustomRouteGroups ?? 5} 个自定义路由组`,
      `租户月度成本预算拦截 · 站内信 + 邮件预警 · 每日自动对账（${e.reconciliationRetentionDays} 天）`,
      `近 ${e.usageMaxRangeDays} 天全粒度用量与汇总导出 · ${e.auditRetentionDays} 天 S3 审计 · ${e.activityRetentionDays} 天动态`,
      `PlayGround ${e.playgroundMaxLanes} 栏并行对比 · 每人 ${e.playgroundMaxPresetsPerMember} 个预设 · 版本恢复与 Fork`,
    ]
  }
  return [
    `团队扩展至 ${e.maxMembers} 名成员 · 不限管理员人数 · 自定义 Logo 与 Banner`,
    `${e.maxLlmServices} 个模型服务 · Azure OpenAI / AWS Bedrock · 全载荷媒体（${formatBytesMb(e.maxMediaBytes)} / ${formatBytesMb(e.maxImageJsonBytes)}）`,
    `${e.maxApiKeys} 个活跃 API Key · ${e.maxRpm.toLocaleString('zh-CN')} RPM / ${(e.maxTpm / 1_000_000).toLocaleString('zh-CN')}M TPM · 高峰/低谷分时段定价 · 智能模型路由（model="auto"）与 ${e.maxCustomRouteGroups ?? 20} 个自定义路由组`,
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
  orderType: BillingOrderType | null
} {
  const rank = PLAN_TIER_RANK[item.tier]
  if (rank === currentRank.value) {
    if (item.tier !== 'FREE' && planStore.autoRenewActive) {
      return {
        label: '自动续费生效中',
        disabled: true,
        primary: false,
        isCurrent: true,
        orderType: null,
      }
    }
    if (item.tier !== 'FREE' && planStore.canRenew) {
      const isPastDue = currentSubscription.value?.status === 'PAST_DUE'
      return {
        label: isPastDue ? `立即手工续费${item.displayName}` : `续费${item.displayName}`,
        disabled: planStore.upgrading || creatingOrder.value,
        primary: isPastDue,
        isCurrent: true,
        orderType: 'RENEW',
      }
    }
    return { label: '当前方案', disabled: true, primary: false, isCurrent: true, orderType: null }
  }
  if (rank < currentRank.value) {
    return { label: '已包含全部基础权益', disabled: true, primary: false, isCurrent: false, orderType: null }
  }
  const canDo = planStore.canUpgrade
  return {
    label: `升级至${item.displayName}`,
    disabled: !canDo || planStore.upgrading || creatingOrder.value,
    primary: item.tier === planStore.highlightTier || item.recommended,
    isCurrent: false,
    orderType: 'UPGRADE',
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
      { label: '智能模型路由（model="auto"）', render: (e) => (e.smartRoutingEnabled ? '开放（默认路由 / 画像覆写 / 模拟调试）' : '不支持') },
      { label: '自定义命名路由组（auto:<slug>）', render: (e) => ((e.maxCustomRouteGroups ?? 0) > 0 ? `最多 ${e.maxCustomRouteGroups} 个独立候选池` : '不支持') },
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

function startConfirm(item: TenantPlanCatalogItem) {
  const state = cardActionState(item)
  if (state.disabled || !state.orderType) return
  if (item.tier !== 'STANDARD' && item.tier !== 'PREMIUM') return
  confirmingTier.value = item.tier
  confirmingOrderType.value = state.orderType
  activeOrder.value = null
  autoRenewChecked.value = false
  if (usePaymentCheckout.value && !billingProviders.value) {
    void loadBillingProvidersIfNeeded()
  }
  if (isTeamAdmin.value && !currentSubscription.value) {
    void loadCurrentSubscriptionIfNeeded()
  }
}

function closeConfirmModal() {
  if (planStore.upgrading || creatingOrder.value) return
  confirmingTier.value = null
  activeOrder.value = null
}

function generateClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

async function confirmUpgrade() {
  if (!confirmingTier.value || !plan.value) return
  const target = confirmingTier.value
  if (usePaymentCheckout.value) {
    if (!selectedProvider.value) {
      message.warning('请先选择可用的支付方式')
      return
    }
    creatingOrder.value = true
    try {
      const order = await createBillingOrder({
        orderType: confirmingOrderType.value,
        targetPlan: target,
        billingCycle: billingCycle.value,
        provider: selectedProvider.value,
        expectedPlanVersion: plan.value.planVersion,
        clientRequestId: generateClientRequestId(),
        autoRenew: canToggleAutoRenew.value && autoRenewChecked.value,
      })
      activeOrder.value = order
      if (order.status === 'PENDING' && order.checkoutType === 'REDIRECT_URL' && order.checkoutPayload) {
        window.location.assign(order.checkoutPayload)
        return
      } else if (order.status === 'FULFILLED') {
        await planStore.refreshAfterPayment(order.tenantId)
        confirmingTier.value = null
        activeOrder.value = null
        message.success(`支付已完成，已生效${PLAN_TIER_LABELS[target]}`)
      }
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code === BILLING_PENDING_ORDER_EXISTS_CODE) {
        orderListOpen.value = true
      }
    } finally {
      creatingOrder.value = false
    }
    return
  }

  try {
    await planStore.upgradePlan(target, billingCycle.value)
    confirmingTier.value = null
    message.success(`已将「${plan.value?.tenantName ?? '当前租户'}」升级至${PLAN_TIER_LABELS[target]}，新权益已立即生效`)
  } catch {
    // handled by interceptor
  }
}

async function syncActiveOrderStatus() {
  if (!activeOrder.value || syncingActiveOrder.value) return
  syncingActiveOrder.value = true
  try {
    const latest = await syncBillingOrder(activeOrder.value.orderNo)
    activeOrder.value = latest
    if (latest.status === 'FULFILLED') {
      await planStore.refreshAfterPayment(latest.tenantId)
      const label = PLAN_TIER_LABELS[latest.targetPlanTier]
      confirmingTier.value = null
      activeOrder.value = null
      message.success(`支付已确认，${label}权益已立即生效`)
    } else if (latest.status === 'REFUNDED') {
      message.info('该订单已自动原路退款')
    } else if (latest.status === 'REFUNDING') {
      message.info('检测到异常扣款，系统正在自动原路退款')
    } else {
      message.info(`当前订单状态：${BILLING_STATUS_META[latest.status]?.label ?? latest.status}`)
    }
  } catch {
    // handled by interceptor
  } finally {
    syncingActiveOrder.value = false
  }
}

async function performCancelActivePendingOrder() {
  if (!activeOrder.value || cancelingActiveOrder.value) return
  cancelingActiveOrder.value = true
  try {
    const latest = await cancelBillingOrder(activeOrder.value.orderNo)
    activeOrder.value = latest
    const feedback = formatCancelOutcomeMessage(latest.status)
    if (latest.status === 'FULFILLED') {
      await planStore.refreshAfterPayment(latest.tenantId)
      confirmingTier.value = null
      activeOrder.value = null
      message.success(feedback.text)
    } else if (latest.status === 'CANCELED') {
      activeOrder.value = null
      message.success(feedback.text)
    } else {
      message[feedback.kind](feedback.text)
    }
  } catch {
    // handled by interceptor
  } finally {
    cancelingActiveOrder.value = false
  }
}

function cancelActivePendingOrder() {
  if (!activeOrder.value || cancelingActiveOrder.value) return
  Modal.confirm({
    title: '确认取消该待支付订单？',
    content: '若您已在其他浏览器标签页打开收银台，请先关闭该支付页面避免误付；若已发生扣款，系统将自动原路退回。',
    okText: '确认取消',
    cancelText: '暂不取消',
    okButtonProps: { danger: true },
    zIndex: 1006,
    onOk: () => performCancelActivePendingOrder(),
  })
}

function reopenActiveCheckout() {
  if (activeOrder.value?.checkoutType === 'REDIRECT_URL' && activeOrder.value.checkoutPayload) {
    window.location.assign(activeOrder.value.checkoutPayload)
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
              <CrownOutlined v-if="currentTier === 'PREMIUM'" class="head-icon" />
              <RocketOutlined v-else class="head-icon" />
              <h2>{{ currentTier === 'PREMIUM' ? '管理订阅方案' : '升级租户方案' }}</h2>
              <span v-if="plan" class="current-pill" :class="`tier-${currentTier.toLowerCase()}`">
                当前：{{ plan.planDisplayName }}
              </span>
            </div>
            <p class="head-subtitle">
              <template v-if="plan">
                当前租户「<strong>{{ plan.tenantName }}</strong>」（{{ plan.tenantType === 'TEAM' ? '团队租户' : '个人租户' }}）
                <template v-if="formattedExpireAt"> · 有效期至 <strong>{{ formattedExpireAt }}</strong></template>
                <template v-else> · 升级后新配额与功能即刻生效</template>
                <template v-if="formattedGraceUntil"> · 宽限期至 <strong>{{ formattedGraceUntil }}</strong></template>
              </template>
              <template v-else>
                选择最适合当前团队规模与 AI 网关吞吐需求的方案
              </template>
            </p>
          </div>
          <div class="head-right-controls">
            <a-button
              v-if="isTeamAdmin"
              size="small"
              @click="orderListOpen = true"
            >
              <FileTextOutlined /> 支付订单
            </a-button>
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
          </div>
        </header>

        <div
          v-if="subscriptionBannerVisible && currentSubscription"
          class="subscription-banner"
          :class="`status-${currentSubscription.status?.toLowerCase()}`"
        >
          <div class="subscription-banner-main">
            <div class="subscription-banner-title">
              <a-tag :color="subscriptionStatusMeta.color">
                {{ subscriptionStatusMeta.label }}
              </a-tag>
              <strong>
                {{ currentSubscription.planTier ? PLAN_TIER_LABELS[currentSubscription.planTier] : '' }} · 月付自动续费
              </strong>
              <span v-if="currentSubscription.provider" class="subscription-provider-chip">
                <BillingProviderIcon :provider="currentSubscription.provider" :size="14" />
                {{ BILLING_PROVIDER_LABELS[currentSubscription.provider] ?? currentSubscription.provider }}
              </span>
              <span
                v-if="currentSubscription.currency && currentSubscription.recurringDisplayAmount"
                class="subscription-price-chip"
              >
                {{ formatCurrencyAmount(currentSubscription.currency, currentSubscription.recurringDisplayAmount) }} / 月
              </span>
            </div>
            <p class="subscription-banner-desc">
              <template v-if="currentSubscription.status === 'ACTIVE'">
                <template v-if="currentSubscription.nextBillingAt">
                  下次自动扣款：<strong>{{ formatBillingDateTime(currentSubscription.nextBillingAt).slice(0, 16) }}</strong>
                </template>
                <template v-if="currentSubscription.currentPeriodEnd">
                  · 当前周期至 {{ formatBillingDateTime(currentSubscription.currentPeriodEnd).slice(0, 16) }}
                </template>
                <template v-if="currentSubscription.subscriberDisplayName">
                  · 签约人：{{ currentSubscription.subscriberDisplayName }}
                </template>
              </template>
              <template v-else-if="currentSubscription.status === 'PAST_DUE'">
                最近一次自动扣款未成功（已重试 {{ currentSubscription.renewalAttemptCount ?? 0 }} 次，系统每 12 小时自动重试）。
                <template v-if="formattedGraceUntil">
                  宽限期截止 <strong>{{ formattedGraceUntil }}</strong>，逾期将自动降级为免费版。
                </template>
                您可更新支付方式或立即发起手工续费。
              </template>
              <template v-else-if="currentSubscription.status === 'CANCELED_AT_PERIOD_END'">
                已关闭自动续费<template v-if="currentSubscription.cancelSource">（{{ BILLING_CANCEL_SOURCE_LABELS[currentSubscription.cancelSource] ?? currentSubscription.cancelSource }}）</template>，
                <template v-if="currentSubscription.currentPeriodEnd">
                  当前付费权益仍有效至 <strong>{{ formatBillingDateTime(currentSubscription.currentPeriodEnd).slice(0, 16) }}</strong>。
                </template>
                <template v-else>
                  当前周期结束后将自动降级为免费版。
                </template>
              </template>
              <template v-else-if="currentSubscription.status === 'PENDING_SIGN'">
                正在等待支付渠道完成自动续费签约与首月扣款确认，可在「支付订单」中查看或同步进度。
              </template>
            </p>
          </div>
          <div
            v-if="currentSubscription.canOpenPortal || currentSubscription.canCancel"
            class="subscription-banner-actions"
          >
            <a-button
              v-if="currentSubscription.canOpenPortal"
              size="small"
              :loading="openingPortal"
              @click="handleOpenCustomerPortal"
            >
              Stripe 订阅与卡片管理
            </a-button>
            <a-button
              v-if="currentSubscription.canCancel"
              size="small"
              danger
              :loading="cancelingSubscription"
              @click="handleCancelSubscription"
            >
              关闭自动续费
            </a-button>
          </div>
        </div>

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
              @click="startConfirm(item)"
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
    :title="confirmingOrderType === 'RENEW' ? '确认续费方案' : '确认升级方案'"
    :width="480"
    :z-index="1002"
    :footer="activeOrder ? null : undefined"
    :confirm-loading="planStore.upgrading || creatingOrder"
    :mask-closable="!(planStore.upgrading || creatingOrder)"
    :closable="!(planStore.upgrading || creatingOrder)"
    :cancel-button-props="{ disabled: planStore.upgrading || creatingOrder }"
    :ok-button-props="{ disabled: usePaymentCheckout && (!selectedProvider || availableProviders.length === 0) }"
    :ok-text="usePaymentCheckout ? (canToggleAutoRenew && autoRenewChecked && selectedProviderItem?.autoRenewSignMode === 'SIGN_THEN_PAY' ? '前往签约并支付' : '前往支付') : '确认升级'"
    cancel-text="取消"
    centered
    @ok="confirmUpgrade"
    @cancel="closeConfirmModal"
  >
    <div v-if="confirmingTier" class="upgrade-confirm-body">
      <p class="confirm-lead">
        <template v-if="confirmingOrderType === 'RENEW'">
          确认为「<strong>{{ plan?.tenantName }}</strong>」续费<strong>{{ PLAN_TIER_LABELS[confirmingTier] }}</strong>？
        </template>
        <template v-else>
          确认将「<strong>{{ plan?.tenantName }}</strong>」升级至<strong>{{ PLAN_TIER_LABELS[confirmingTier] }}</strong>？
        </template>
      </p>
      <div class="confirm-summary">
        <div class="summary-row">
          <span>{{ confirmingOrderType === 'RENEW' ? '续费方案' : '方案变更' }}</span>
          <strong v-if="confirmingOrderType === 'RENEW'">{{ PLAN_TIER_LABELS[confirmingTier] }}（同档顺延）</strong>
          <strong v-else>{{ plan?.planDisplayName }} → {{ PLAN_TIER_LABELS[confirmingTier] }}</strong>
        </div>
        <div class="summary-row">
          <span>计费周期</span>
          <strong>{{ billingCycle === 'YEARLY' ? '按年' : '按月' }}<template v-if="confirmPriceText"> · {{ confirmPriceText }}</template></strong>
        </div>
      </div>

      <div v-if="usePaymentCheckout && !activeOrder" class="provider-picker">
        <div class="picker-label">选择支付方式</div>
        <a-spin :spinning="providersLoading">
          <div v-if="availableProviders.length > 0" class="provider-grid">
            <button
              v-for="item in availableProviders"
              :key="item.provider"
              type="button"
              class="provider-option"
              :class="{ active: selectedProvider === item.provider }"
              @click="selectedProvider = item.provider"
            >
              <BillingProviderIcon :provider="item.provider" :size="26" />
              <div class="provider-option-meta">
                <strong>{{ item.displayName }}</strong>
                <span>{{ item.currency }} 结算</span>
              </div>
            </button>
          </div>
          <a-alert
            v-else-if="!providersLoading"
            type="warning"
            show-icon
            message="当前暂无已启用的支付渠道，请联系管理员检查支付配置"
          />
        </a-spin>
      </div>

      <div v-if="canToggleAutoRenew" class="auto-renew-box" :class="{ enabled: autoRenewChecked }">
        <div class="auto-renew-row">
          <div class="auto-renew-label">
            <strong>开启按月自动续费</strong>
            <span v-if="firstMonthDiscountEligible" class="discount-pill">首月 88 折</span>
          </div>
          <a-switch v-model:checked="autoRenewChecked" size="small" />
        </div>
        <p class="auto-renew-desc">
          <template v-if="autoRenewChecked">
            <template v-if="firstMonthDiscountEligible && confirmDiscountFirstMonthPriceText">
              本次首月实付 <strong>{{ confirmDiscountFirstMonthPriceText }}</strong>
              <span class="price-strike">{{ confirmRegularMonthlyPriceText }}</span>，次月起按原价
              <strong>{{ confirmRegularMonthlyPriceText }} / 月</strong> 自动扣款，随时可在平台或支付端解绑。
            </template>
            <template v-else>
              当前团队租户已享过该档位首月 88 折，本次将按原价
              <strong>{{ confirmRegularMonthlyPriceText }} / 月</strong> 开通自动续费，随时可在平台或支付端解绑。
            </template>
            <template v-if="selectedProviderItem?.autoRenewSignMode === 'SIGN_THEN_PAY'">
              支付宝将先跳转完成周期扣款签约，签约成功后自动完成首月扣款。
            </template>
          </template>
          <template v-else>
            <template v-if="firstMonthDiscountEligible">
              开启后首月立享 88 折（每团队每档位限享 1 次），续费前 7 天站内信、前 3 天邮件/短信提醒，随时可解绑。
            </template>
            <template v-else>
              开启后每月到期自动扣款续期，续费前 7 天站内信、前 3 天邮件/短信提醒，随时可解绑。
            </template>
          </template>
        </p>
      </div>

      <div v-if="activeOrder" class="active-order-panel">
        <div class="summary-row">
          <span>订单号</span>
          <strong class="mono">{{ activeOrder.orderNo }}</strong>
        </div>
        <div class="summary-row">
          <span>当前状态</span>
          <a-tag :color="BILLING_STATUS_META[activeOrder.status]?.color ?? 'processing'">
            {{ BILLING_STATUS_META[activeOrder.status]?.label ?? activeOrder.status }}
          </a-tag>
        </div>
        <p class="confirm-note">
          请在新打开的收银台页面完成支付；支付完成后系统会自动通过异步通知生效，您也可以点击下方按钮立即同步状态。
        </p>
        <div class="active-order-actions">
          <a-button
            v-if="activeOrder.status === 'PENDING' && activeOrder.checkoutPayload"
            type="primary"
            @click="reopenActiveCheckout"
          >
            再次打开收银台
          </a-button>
          <a-button :loading="syncingActiveOrder" @click="syncActiveOrderStatus">
            同步支付状态
          </a-button>
          <a-button
            v-if="activeOrder.status === 'PENDING'"
            danger
            :loading="cancelingActiveOrder"
            @click="cancelActivePendingOrder"
          >
            取消订单
          </a-button>
        </div>
      </div>

      <p v-else class="confirm-note">
        <template v-if="usePaymentCheckout">
          点击「前往支付」后将创建支付订单并跳转至支付商收银台，付款确认后新配额与权益自动生效。
        </template>
        <template v-else>
          确认后即刻生效并解锁全部对应配额与能力。
        </template>
      </p>
    </div>
  </a-modal>

  <BillingOrderListModal v-if="orderListOpen" v-model:open="orderListOpen" />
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

.head-right-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.provider-picker {
  margin-top: 14px;
}

.picker-label {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-primary;
  margin-bottom: 8px;
}

.provider-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.provider-option {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  background: $color-bg;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &.active {
    border-color: $color-primary;
    background: $color-primary-bg;
  }
}

.provider-option-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    font-size: 13px;
    color: $color-text-primary;
    line-height: 1.35;
  }

  span {
    font-size: 12px;
    color: $color-text-secondary;
    line-height: 1.35;
  }
}

.active-order-panel {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
  }
}

.active-order-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.subscription-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 16px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;

  &.status-active {
    background: theme-alpha('success', 0.06);
    border-color: theme-alpha('success', 0.28);
  }

  &.status-past_due {
    background: theme-alpha('danger', 0.06);
    border-color: theme-alpha('danger', 0.3);
  }

  &.status-canceled_at_period_end,
  &.status-pending_sign {
    background: theme-alpha('warning', 0.06);
    border-color: theme-alpha('warning', 0.28);
  }
}

.subscription-banner-main {
  flex: 1;
  min-width: 0;
}

.subscription-banner-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: $color-text-primary;
}

.subscription-provider-chip,
.subscription-price-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: $color-text-secondary;
}

.subscription-banner-desc {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }
}

.subscription-banner-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.auto-renew-box {
  padding: 12px 14px;
  border-radius: $radius-input;
  border: 1px solid $color-border;
  background: $color-bg-secondary;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &.enabled {
    border-color: theme-alpha('link', 0.45);
    background: theme-alpha('link', 0.05);
  }
}

.auto-renew-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.auto-renew-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: $color-text-primary;
}

.discount-pill {
  padding: 1px 7px;
  border-radius: 999px;
  background: theme-alpha('success', 0.14);
  color: $color-success;
  font-size: 11px;
  font-weight: 600;
}

.auto-renew-desc {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }
}

.price-strike {
  margin-left: 4px;
  text-decoration: line-through;
  color: $color-text-secondary;
}
</style>
