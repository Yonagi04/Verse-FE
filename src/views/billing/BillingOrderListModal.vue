<script setup lang="ts">
import { ref, watch } from 'vue'
import { message, Modal } from 'ant-design-vue'
import { ReloadOutlined } from '@ant-design/icons-vue'
import {
  cancelBillingOrder,
  getBillingOrderInfo,
  listBillingOrders,
  syncBillingOrder,
} from '@/api/billing'
import BillingProviderIcon from '@/components/billing/BillingProviderIcon.vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import {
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

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const planStore = useTenantPlanStore()

const loading = ref(false)
const actionOrderNo = ref<string | null>(null)
const items = ref<BillingOrderDetailRespDTO[]>([])
const page = ref(1)
const size = ref(10)
const total = ref(0)

const columns = [
  { title: '订单号', dataIndex: 'orderNo', key: 'orderNo', width: 210 },
  { title: '方案与周期', key: 'plan', width: 170 },
  { title: '渠道与金额', key: 'amount', width: 165 },
  { title: '状态', key: 'status', width: 120 },
  { title: '创建时间', dataIndex: 'createTime', key: 'createTime', width: 168 },
  { title: '操作', key: 'actions', width: 185 },
]

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    page.value = 1
    void fetchOrders()
  }
}, { immediate: true })

async function fetchOrders() {
  loading.value = true
  try {
    const resp = await listBillingOrders({ page: page.value, size: size.value })
    items.value = resp.items
    total.value = resp.total
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false
  }
}

function handlePageChange(nextPage: number, nextSize: number) {
  page.value = nextPage
  size.value = nextSize
  void fetchOrders()
}

async function handleContinuePay(orderNo: string) {
  actionOrderNo.value = orderNo
  try {
    const detail = await getBillingOrderInfo(orderNo)
    if (detail.status === 'PENDING' && detail.checkoutPayload && detail.checkoutType === 'REDIRECT_URL') {
      window.location.assign(detail.checkoutPayload)
      return
    } else {
      message.info(`当前订单状态已变更为「${BILLING_STATUS_META[detail.status]?.label ?? detail.status}」`)
      await fetchOrders()
    }
  } catch {
    // handled by interceptor
  } finally {
    actionOrderNo.value = null
  }
}

async function handleSync(orderNo: string) {
  actionOrderNo.value = orderNo
  try {
    const detail = await syncBillingOrder(orderNo)
    if (detail.status === 'FULFILLED') {
      message.success('支付已确认，租户方案已生效')
      await planStore.refreshAfterPayment(detail.tenantId)
    } else if (detail.status === 'REFUNDED') {
      message.success('检测到延迟/异常扣款，系统已自动原路退款')
    } else if (detail.status === 'REFUNDING') {
      message.info('检测到异常扣款，系统已发起自动原路退款处理中')
    } else {
      message.info(`当前订单状态：${BILLING_STATUS_META[detail.status]?.label ?? detail.status}`)
    }
    await fetchOrders()
  } catch {
    // handled by interceptor
  } finally {
    actionOrderNo.value = null
  }
}

async function performCancel(orderNo: string) {
  actionOrderNo.value = orderNo
  try {
    const detail = await cancelBillingOrder(orderNo)
    if (detail.status === 'FULFILLED') {
      await planStore.refreshAfterPayment(detail.tenantId)
    }
    const feedback = formatCancelOutcomeMessage(detail.status)
    message[feedback.kind](feedback.text)
    await fetchOrders()
  } catch {
    // handled by interceptor
  } finally {
    actionOrderNo.value = null
  }
}

function handleCancel(orderNo: string) {
  Modal.confirm({
    title: '确认取消该待支付订单？',
    content: '若您已在其他浏览器标签页打开收银台，请先关闭该支付页面避免误付；若已发生扣款，系统将自动原路退回。',
    okText: '确认取消',
    cancelText: '暂不取消',
    okButtonProps: { danger: true },
    zIndex: 1007,
    onOk: () => performCancel(orderNo),
  })
}

function canCheckOrder(record: BillingOrderDetailRespDTO): boolean {
  if (!isBillingTerminalStatus(record.status)) return true
  if (record.status === 'REFUND_REQUIRED') return true
  return isBillingClosedWithoutPayment(record.status) && isWithinClosedCheckWindow(record.createTime)
}
</script>

<template>
  <a-modal
    :open="open"
    title="租户支付订单记录"
    :width="980"
    :z-index="1005"
    :footer="null"
    centered
    @cancel="emit('update:open', false)"
  >
    <div class="orders-toolbar">
      <span class="orders-hint">展示当前团队租户的全部套餐升级与续费订单</span>
      <a-button size="small" :loading="loading" @click="fetchOrders">
        <ReloadOutlined /> 刷新
      </a-button>
    </div>

    <a-table
      :columns="columns"
      :data-source="items"
      :loading="loading"
      row-key="orderNo"
      size="small"
      :pagination="{
        current: page,
        pageSize: size,
        total,
        showSizeChanger: false,
        onChange: handlePageChange,
      }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'orderNo'">
          <span class="mono">{{ record.orderNo }}</span>
        </template>
        <template v-else-if="column.key === 'plan'">
          <div>
            {{ PLAN_TIER_LABELS[record.targetPlanTier as 'STANDARD' | 'PREMIUM'] }} ·
            {{ record.orderType === 'RENEW' ? '续费' : '升级' }}（{{ record.billingCycle === 'YEARLY' ? '年付' : '月付' }}）
          </div>
          <div v-if="record.orderSource && record.orderSource !== 'MANUAL'" class="order-source-sub">
            <a-tag color="blue">{{ formatOrderSourceLabel(record.orderSource, record.cycleSeq) }}</a-tag>
          </div>
        </template>
        <template v-else-if="column.key === 'amount'">
          <div class="provider-cell">
            <BillingProviderIcon :provider="record.provider" :size="16" />
            <span>{{ BILLING_PROVIDER_LABELS[record.provider] ?? record.provider }}</span>
          </div>
          <div class="amount-sub">
            {{ formatCurrencyAmount(record.currency, record.displayAmount) }}
            <template v-if="record.discountCode && record.originalDisplayAmount && record.originalDisplayAmount !== record.displayAmount">
              <span class="amount-strike">{{ formatCurrencyAmount(record.currency, record.originalDisplayAmount) }}</span>
              <span class="discount-tag">首月88折</span>
            </template>
          </div>
        </template>
        <template v-else-if="column.key === 'status'">
          <a-tag :color="BILLING_STATUS_META[record.status as keyof typeof BILLING_STATUS_META]?.color ?? 'default'">
            {{ BILLING_STATUS_META[record.status as keyof typeof BILLING_STATUS_META]?.label ?? record.status }}
          </a-tag>
          <div v-if="record.refundNo" class="amount-sub mono">{{ record.refundNo }}</div>
        </template>
        <template v-else-if="column.key === 'createTime'">
          <span>{{ formatBillingDateTime(record.createTime) }}</span>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="row-actions">
            <a-button
              v-if="record.status === 'PENDING'"
              type="link"
              size="small"
              :loading="actionOrderNo === record.orderNo"
              @click="handleContinuePay(record.orderNo)"
            >
              继续支付
            </a-button>
            <a-button
              v-if="canCheckOrder(record)"
              type="link"
              size="small"
              :loading="actionOrderNo === record.orderNo"
              @click="handleSync(record.orderNo)"
            >
              {{ record.status === 'REFUNDING' || record.status === 'REFUND_REQUIRED'
                ? '同步退款'
                : isBillingClosedWithoutPayment(record.status)
                  ? '核查扣款'
                  : '同步状态' }}
            </a-button>
            <a-button
              v-if="record.status === 'PENDING'"
              type="link"
              danger
              size="small"
              :loading="actionOrderNo === record.orderNo"
              @click="handleCancel(record.orderNo)"
            >
              取消
            </a-button>
            <span v-if="!canCheckOrder(record) && record.status !== 'PENDING'" class="muted">-</span>
          </div>
        </template>
      </template>
    </a-table>
  </a-modal>
</template>

<style lang="scss" scoped>
.orders-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.orders-hint {
  color: $color-text-secondary;
  font-size: 13px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.provider-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.amount-sub {
  font-size: 12px;
  color: $color-text-secondary;
}

.order-source-sub {
  margin-top: 4px;
}

.amount-strike {
  margin-left: 4px;
  text-decoration: line-through;
  color: $color-text-secondary;
}

.discount-tag {
  margin-left: 4px;
  color: $color-success;
  font-weight: 500;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 2px;

  :deep(.ant-btn-link) {
    padding: 0 4px;
  }
}

.muted {
  color: $color-text-secondary;
}
</style>
