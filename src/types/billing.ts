import type { TenantPlanBillingCycle, TenantPlanTier } from './tenantPlan'

export type BillingProviderType = 'ALIPAY' | 'STRIPE'
export type BillingOrderType = 'UPGRADE' | 'RENEW'
export type BillingCheckoutType = 'REDIRECT_URL' | 'QR_CODE'
export type BillingRefundStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'MANUAL_REQUIRED'
export type BillingOrderStatus =
  | 'INIT'
  | 'PENDING'
  | 'PAID'
  | 'FULFILLED'
  | 'CANCELED'
  | 'EXPIRED'
  | 'FAILED'
  | 'REFUND_REQUIRED'
  | 'REFUNDING'
  | 'REFUNDED'

export interface BillingProviderItem {
  provider: BillingProviderType
  displayName: string
  currency: 'CNY' | 'USD' | string
  currencySymbol: string
  checkoutType: BillingCheckoutType
}

export interface BillingTierPrice {
  tier: 'STANDARD' | 'PREMIUM'
  monthlyAmountMinor: number
  yearlyAmountMinor: number
  monthlyDisplayAmount: string
  yearlyDisplayAmount: string
}

export interface BillingCurrencyPricing {
  currency: 'CNY' | 'USD' | string
  currencySymbol: string
  tiers: BillingTierPrice[]
}

export interface BillingProvidersRespDTO {
  enabled: boolean
  providers: BillingProviderItem[]
  pricingCatalog: BillingCurrencyPricing[]
}

export interface BillingOrderCreateReqDTO {
  orderType: BillingOrderType
  targetPlan: 'STANDARD' | 'PREMIUM'
  billingCycle: TenantPlanBillingCycle
  provider: BillingProviderType
  expectedPlanVersion: string
  clientRequestId: string
}

export interface BillingOrderDetailRespDTO {
  orderNo: string
  tenantId: string
  orderType: BillingOrderType
  fromPlanTier: TenantPlanTier
  targetPlanTier: 'STANDARD' | 'PREMIUM'
  billingCycle: TenantPlanBillingCycle
  provider: BillingProviderType
  currency: string
  amountMinor: number
  displayAmount: string
  paidAmountMinor: number | null
  status: BillingOrderStatus
  checkoutType: BillingCheckoutType | null
  checkoutPayload: string | null
  expiresAt: string
  paidAt: string | null
  fulfilledAt: string | null
  closedAt: string | null
  failureCode: string | null
  refundNo: string | null
  refundStatus: BillingRefundStatus | null
  refundAmountMinor: number | null
  refundDisplayAmount: string | null
  refundedAt: string | null
  createTime: string
}

export interface BillingOrderPageRespDTO {
  page: number
  size: number
  total: number
  items: BillingOrderDetailRespDTO[]
}

export const BILLING_ORDER_NOT_FOUND_CODE = 'A002203'
export const BILLING_PENDING_ORDER_EXISTS_CODE = 'A002202'

export const BILLING_STATUS_META: Record<BillingOrderStatus, { label: string; color: string }> = {
  INIT: { label: '创建中', color: 'processing' },
  PENDING: { label: '待支付', color: 'warning' },
  PAID: { label: '已支付·开通中', color: 'processing' },
  FULFILLED: { label: '已生效', color: 'success' },
  CANCELED: { label: '已取消', color: 'default' },
  EXPIRED: { label: '已超时', color: 'default' },
  FAILED: { label: '支付失败', color: 'error' },
  REFUND_REQUIRED: { label: '异常待人工退款', color: 'error' },
  REFUNDING: { label: '自动退款中', color: 'processing' },
  REFUNDED: { label: '已原路退款', color: 'cyan' },
}

export const BILLING_PROVIDER_LABELS: Record<string, string> = {
  ALIPAY: '支付宝',
  STRIPE: 'Stripe 国际卡',
}

export function isBillingTerminalStatus(status?: string | null): boolean {
  return status === 'FULFILLED'
    || status === 'CANCELED'
    || status === 'EXPIRED'
    || status === 'FAILED'
    || status === 'REFUND_REQUIRED'
    || status === 'REFUNDED'
}

export function isBillingClosedWithoutPayment(status?: string | null): boolean {
  return status === 'CANCELED' || status === 'EXPIRED' || status === 'FAILED'
}

export function isWithinClosedCheckWindow(createTime?: string | null, nowMs: number = Date.now()): boolean {
  if (!createTime) return false
  const parsed = Date.parse(createTime)
  if (Number.isNaN(parsed)) return false
  return nowMs - parsed <= 24 * 60 * 60 * 1000
}

export function formatCancelOutcomeMessage(status: BillingOrderStatus): {
  kind: 'success' | 'info' | 'warning'
  text: string
} {
  if (status === 'FULFILLED') {
    return { kind: 'success', text: '检测到该订单已完成付款，新方案已自动为您生效' }
  }
  if (status === 'PAID') {
    return { kind: 'info', text: '检测到该订单已完成付款，正在为您开通方案权益' }
  }
  if (status === 'REFUNDED') {
    return { kind: 'info', text: '订单已取消，检测到的延迟扣款已自动原路退回' }
  }
  if (status === 'REFUNDING') {
    return { kind: 'info', text: '订单已取消，系统已触发自动原路退款处理中' }
  }
  if (status === 'REFUND_REQUIRED') {
    return { kind: 'warning', text: '检测到支付冲突，系统已登记退款单等待平台处理' }
  }
  return { kind: 'success', text: '订单已取消' }
}

export function formatCurrencyAmount(currency: string, displayAmount: string): string {
  const symbol = currency === 'USD' ? '$' : '¥'
  return `${symbol}${displayAmount} ${currency}`
}

export function formatBillingDateTime(raw?: string | null): string {
  if (!raw) return '-'
  const trimmed = raw.trim()
  if (!trimmed) return '-'
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/)
  if (match) {
    return `${match[1]} ${match[2]}:${match[3] ?? '00'}`
  }
  return trimmed.replace('T', ' ')
}
