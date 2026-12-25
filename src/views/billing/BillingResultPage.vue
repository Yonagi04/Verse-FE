<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import { cancelBillingOrder, getBillingOrderInfo, syncBillingOrder } from '@/api/billing'
import BillingProviderIcon from '@/components/billing/BillingProviderIcon.vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { useTenantStore } from '@/stores/tenant'
import {
  BILLING_ORDER_NOT_FOUND_CODE,
  BILLING_PROVIDER_LABELS,
  BILLING_STATUS_META,
  formatBillingDateTime,
  formatCancelOutcomeMessage,
  formatCurrencyAmount,
  formatOrderSourceLabel,
  isBillingClosedWithoutPayment,
  isBillingTerminalStatus,
  isWithinClosedCheckWindow,
  type BillingOrderDetailRespDTO,
} from '@/types/billing'
import { PLAN_TIER_LABELS } from '@/types/tenantPlan'

const route = useRoute()
const planStore = useTenantPlanStore()
const tenantStore = useTenantStore()

const order = ref<BillingOrderDetailRespDTO | null>(null)
const loading = ref(false)
const syncing = ref(false)
const canceling = ref(false)
const notFoundInWorkspace = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | null = null
let pollAttempts = 0
const MAX_POLL_ATTEMPTS = 5

const orderNo = computed(() => {
  const raw = route.query.orderNo
  return typeof raw === 'string' ? raw.trim() : ''
})

const canceledHint = computed(() => route.query.canceled === '1')
const isAutoRenewOrder = computed(() =>
  route.query.autoRenew === '1'
  || order.value?.orderSource === 'AUTO_RENEW_INITIAL'
  || order.value?.orderSource === 'AUTO_RENEW_CYCLE',
)

const statusMeta = computed(() => {
  if (!order.value) return { label: '查询中', color: 'processing' }
  return BILLING_STATUS_META[order.value.status] ?? { label: order.value.status, color: 'default' }
})

const resultIconType = computed<'success' | 'error' | 'warning' | 'pending'>(() => {
  const status = order.value?.status
  if (status === 'FULFILLED' || status === 'REFUNDED') return 'success'
  if (status === 'FAILED' || status === 'REFUND_REQUIRED') return 'error'
  if (status === 'CANCELED' || status === 'EXPIRED') return 'warning'
  return 'pending'
})

const canManualSync = computed(() => {
  const current = order.value
  if (!current) return false
  if (!isBillingTerminalStatus(current.status)) return true
  if (current.status === 'REFUND_REQUIRED') return true
  return isBillingClosedWithoutPayment(current.status) && isWithinClosedCheckWindow(current.createTime)
})

const headline = computed(() => {
  if (notFoundInWorkspace.value) return '未在当前工作空间找到该支付订单'
  const status = order.value?.status
  if (status === 'FULFILLED') {
    const tierLabel = order.value ? PLAN_TIER_LABELS[order.value.targetPlanTier] : ''
    if (isAutoRenewOrder.value) {
      return `签约并支付成功，已开通${tierLabel}按月自动续费`
    }
    const action = order.value?.orderType === 'RENEW' ? '续费' : '升级'
    return `支付成功，已${action}至${tierLabel}`
  }
  if (status === 'PAID') return '已确认付款，正在为您开通套餐权益…'
  if (status === 'REFUNDED') return '订单已关闭，延迟扣款已自动原路退款'
  if (status === 'REFUNDING') return '检测到延迟/异常扣款，正在为您自动原路退款…'
  if (status === 'CANCELED') return '支付订单已取消'
  if (status === 'EXPIRED') return '支付订单已超时关闭'
  if (status === 'FAILED') return '支付未完成'
  if (status === 'REFUND_REQUIRED') return '检测到异常支付冲突，已登记退款待人工处理'
  if (isAutoRenewOrder.value) {
    return canceledHint.value ? '您已返回系统，自动续费签约与首月付款尚未完成' : '正在确认签约与首月扣款结果…'
  }
  return canceledHint.value ? '您已返回系统，当前订单仍待支付' : '正在确认支付结果…'
})

function clearPollTimer() {
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

async function refreshTenantPlanIfFulfilled(detail: BillingOrderDetailRespDTO) {
  if (detail.status === 'FULFILLED') {
    await Promise.allSettled([
      planStore.fetchPlan(detail.tenantId, { silent: true }),
      tenantStore.fetchTenants(),
    ])
  }
}

async function loadOrder(triggerAutoSync: boolean) {
  if (!orderNo.value) {
    notFoundInWorkspace.value = true
    return
  }
  loading.value = true
  notFoundInWorkspace.value = false
  try {
    let detail = await getBillingOrderInfo(orderNo.value, { silentError: true })
    order.value = detail
    // 非主动取消回跳时，即使本地已 CANCELED/EXPIRED/FAILED/REFUNDING 也自动触发一次查单，
    // 以便在无公网 Webhook 的测试环境下秒级发现旧页迟到付款并完成自动原路退款。
    const shouldAutoSync = triggerAutoSync
      && detail.status !== 'FULFILLED'
      && detail.status !== 'REFUNDED'
      && (!canceledHint.value || !isBillingTerminalStatus(detail.status))
    if (shouldAutoSync) {
      try {
        detail = await syncBillingOrder(orderNo.value, { silentError: true })
        order.value = detail
      } catch {
        // 主动同步受频控或渠道短暂抖动时继续轮询状态
      }
    }
    await refreshTenantPlanIfFulfilled(detail)
    scheduleNextPoll(detail)
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code === BILLING_ORDER_NOT_FOUND_CODE) {
      notFoundInWorkspace.value = true
    } else {
      message.error('查询支付结果失败，请稍后点击刷新重试')
    }
  } finally {
    loading.value = false
  }
}

function scheduleNextPoll(detail: BillingOrderDetailRespDTO) {
  clearPollTimer()
  if (isBillingTerminalStatus(detail.status) || pollAttempts >= MAX_POLL_ATTEMPTS) {
    return
  }
  pollAttempts += 1
  pollTimer = setTimeout(async () => {
    try {
      const latest = await getBillingOrderInfo(orderNo.value, { silentError: true })
      order.value = latest
      await refreshTenantPlanIfFulfilled(latest)
      scheduleNextPoll(latest)
    } catch {
      // 轮询遇瞬时网络异常时停止自动轮询，等待手动刷新
    }
  }, 3000)
}

async function handleManualSync() {
  if (!orderNo.value || syncing.value) return
  syncing.value = true
  try {
    const latest = await syncBillingOrder(orderNo.value)
    order.value = latest
    await refreshTenantPlanIfFulfilled(latest)
    if (latest.status === 'FULFILLED') {
      message.success('支付已确认，租户方案已生效')
    } else if (latest.status === 'REFUNDED') {
      message.success('检测到延迟/异常扣款，系统已自动原路退款')
    } else if (latest.status === 'REFUNDING') {
      message.info('系统已触发自动原路退款，正在等待渠道确认')
      scheduleNextPoll(latest)
    } else {
      message.info(`当前订单状态：${BILLING_STATUS_META[latest.status]?.label ?? latest.status}`)
    }
  } catch {
    // handled by interceptor
  } finally {
    syncing.value = false
  }
}

async function performCancelOrder() {
  if (!orderNo.value || canceling.value) return
  canceling.value = true
  try {
    const latest = await cancelBillingOrder(orderNo.value)
    order.value = latest
    clearPollTimer()
    await refreshTenantPlanIfFulfilled(latest)
    const feedback = formatCancelOutcomeMessage(latest.status)
    message[feedback.kind](feedback.text)
    if (!isBillingTerminalStatus(latest.status)) {
      scheduleNextPoll(latest)
    }
  } catch {
    // handled by interceptor
  } finally {
    canceling.value = false
  }
}

function handleCancelOrder() {
  if (!orderNo.value || canceling.value) return
  Modal.confirm({
    title: '确认取消该待支付订单？',
    content: '若您已在其他浏览器标签页打开收银台，请先关闭该支付页面避免误付；若已发生扣款，系统将自动原路退回。',
    okText: '确认取消',
    cancelText: '暂不取消',
    okButtonProps: { danger: true },
    onOk: () => performCancelOrder(),
  })
}

function openCheckoutPayload() {
  const payload = order.value?.checkoutPayload
  if (payload && order.value?.checkoutType === 'REDIRECT_URL') {
    window.location.href = payload
  }
}

onMounted(() => {
  void loadOrder(true)
})

onBeforeUnmount(() => {
  clearPollTimer()
})
</script>

<template>
  <div class="billing-result-page">
    <a-spin :spinning="loading && !order">
      <div class="result-card">
        <div class="status-icon" :class="resultIconType">
          <CheckCircleOutlined v-if="resultIconType === 'success'" />
          <CloseCircleOutlined v-else-if="resultIconType === 'error'" />
          <WarningOutlined v-else-if="resultIconType === 'warning'" />
          <ClockCircleOutlined v-else />
        </div>

        <h2 class="result-title">{{ headline }}</h2>

        <p v-if="notFoundInWorkspace" class="result-desc">
          请确认页面顶部当前选中的工作空间与下单团队租户一致；切换回下单租户后点击刷新即可查看支付结果。
        </p>

        <template v-else-if="order">
          <p class="result-desc">
            <template v-if="order.status === 'FULFILLED'">
              <template v-if="isAutoRenewOrder">
                按月自动续费已生效，新配额与权益可立即使用；您随时可在方案管理弹窗或支付端解绑自动续费。
              </template>
              <template v-else>
                新配额与权益已立即生效，您可以直接返回工作台继续使用。
              </template>
            </template>
            <template v-else-if="order.status === 'REFUNDED'">
              由于原订单已关闭或无法履约，系统已将您的实付款项原路退回原支付账户（具体到账时间以支付渠道为准）。
            </template>
            <template v-else-if="order.status === 'REFUNDING'">
              系统检测到已关闭订单发生扣款并已发起自动原路退款，请稍候或点击「同步退款状态」刷新结果。
            </template>
            <template v-else-if="order.status === 'REFUND_REQUIRED'">
              系统已安全记录您的实付流水与退款单并通知运营核查处理（原因码：{{ order.failureCode || 'CONFLICT' }}），请联系平台支持跟进原路退款。
            </template>
            <template v-else-if="order.status === 'PENDING' || order.status === 'INIT' || order.status === 'PAID'">
              <template v-if="isAutoRenewOrder">
                支付渠道签约与首月扣款通知可能存在数秒延迟，您可点击「同步支付状态」立即向渠道核实结果。
              </template>
              <template v-else>
                支付渠道异步通知可能存在数秒延迟，您可点击「同步支付状态」立即向渠道核实结果。
              </template>
            </template>
            <template v-else>
              如需继续升级或续费，可返回方案弹窗重新发起订单；若您此前在旧支付页面误操作完成了付款，可点击「核查扣款」立即触发自动退款。
            </template>
          </p>

          <div class="order-summary">
            <div class="summary-row">
              <span>订单号</span>
              <strong class="mono">{{ order.orderNo }}</strong>
            </div>
            <div class="summary-row">
              <span>订单状态</span>
              <a-tag :color="statusMeta.color">{{ statusMeta.label }}</a-tag>
            </div>
            <div class="summary-row">
              <span>购买方案</span>
              <strong>
                {{ PLAN_TIER_LABELS[order.targetPlanTier] }} ·
                {{ order.orderType === 'RENEW' ? '同档续费' : '方案升级' }} ·
                {{ order.billingCycle === 'YEARLY' ? '按年' : '按月' }}
              </strong>
            </div>
            <div v-if="order.orderSource && order.orderSource !== 'MANUAL'" class="summary-row">
              <span>订单类型</span>
              <a-tag color="blue">{{ formatOrderSourceLabel(order.orderSource, order.cycleSeq) }}</a-tag>
            </div>
            <div class="summary-row">
              <span>支付渠道</span>
              <strong class="provider-value">
                <BillingProviderIcon :provider="order.provider" :size="16" />
                <span>{{ BILLING_PROVIDER_LABELS[order.provider] ?? order.provider }}</span>
              </strong>
            </div>
            <div class="summary-row">
              <span>订单金额</span>
              <strong class="amount-value">
                <span>{{ formatCurrencyAmount(order.currency, order.displayAmount) }}</span>
                <template v-if="order.discountCode && order.originalDisplayAmount && order.originalDisplayAmount !== order.displayAmount">
                  <span class="amount-strike">{{ formatCurrencyAmount(order.currency, order.originalDisplayAmount) }}</span>
                  <span class="discount-badge">首月 88 折</span>
                </template>
              </strong>
            </div>
            <div v-if="order.refundNo" class="summary-row">
              <span>退款单号</span>
              <strong class="mono">{{ order.refundNo }}</strong>
            </div>
            <div v-if="order.refundDisplayAmount" class="summary-row">
              <span>退款金额</span>
              <strong>{{ formatCurrencyAmount(order.currency, order.refundDisplayAmount) }}</strong>
            </div>
            <div v-if="order.refundedAt" class="summary-row">
              <span>退款完成时间</span>
              <strong>{{ formatBillingDateTime(order.refundedAt) }}</strong>
            </div>
          </div>
        </template>

        <div class="result-actions">
          <a-button
            v-if="order && order.status === 'PENDING' && order.checkoutPayload && order.checkoutType === 'REDIRECT_URL'"
            type="primary"
            @click="openCheckoutPayload"
          >
            继续前往支付
          </a-button>

          <a-button
            v-if="canManualSync"
            :type="order?.status === 'PENDING' && order?.checkoutPayload ? 'default' : 'primary'"
            :loading="syncing"
            @click="handleManualSync"
          >
            <ReloadOutlined />
            {{ order?.status === 'REFUNDING' || order?.status === 'REFUND_REQUIRED'
              ? '同步退款状态'
              : isBillingClosedWithoutPayment(order?.status)
                ? '核查扣款'
                : '同步支付状态' }}
          </a-button>

          <a-button
            v-if="order && order.status === 'PENDING'"
            danger
            :loading="canceling"
            @click="handleCancelOrder"
          >
            取消订单
          </a-button>

          <a-button v-if="notFoundInWorkspace && orderNo" type="primary" @click="loadOrder(false)">
            <ReloadOutlined /> 重新查询
          </a-button>

          <router-link to="/dashboard" custom v-slot="{ href, navigate }">
            <a-button :type="order?.status === 'FULFILLED' ? 'primary' : 'default'" :href="href" @click="navigate">
              返回工作台
            </a-button>
          </router-link>
        </div>
      </div>
    </a-spin>
  </div>
</template>

<style lang="scss" scoped>
.billing-result-page {
  max-width: 640px;
  margin: 36px auto;
  padding: 0 16px;
}

.result-card {
  background: $color-bg;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  box-shadow: $shadow-light;
  padding: 36px 32px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
}

.status-icon {
  font-size: 48px;
  line-height: 1;

  &.success {
    color: $color-success;
  }

  &.error {
    color: $color-danger;
  }

  &.warning {
    color: $color-warning;
  }

  &.pending {
    color: $color-primary;
  }
}

.result-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: $color-text-primary;
}

.result-desc {
  margin: 0;
  color: $color-text-secondary;
  font-size: 14px;
  line-height: 1.6;
}

.order-summary {
  width: 100%;
  background: $color-bg-secondary;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: left;
}

.summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
  }
}

.provider-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.amount-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.amount-strike {
  font-weight: 400;
  text-decoration: line-through;
  color: $color-text-secondary;
}

.discount-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: theme-alpha('success', 0.14);
  color: $color-success;
  font-size: 11px;
  font-weight: 600;
}

.result-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 8px;
}
</style>
