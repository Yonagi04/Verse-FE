import type { TenantPlanBillingCycle, TenantPlanTier } from './tenantPlan'

export type BillingProviderType = 'ALIPAY' | 'STRIPE'
export type BillingOrderType = 'UPGRADE' | 'RENEW'
export type BillingOrderSource = 'MANUAL' | 'AUTO_RENEW_INITIAL' | 'AUTO_RENEW_CYCLE'
export type BillingAutoRenewSignMode = 'CHECKOUT_SUBSCRIPTION' | 'SIGN_THEN_PAY'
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

export type BillingSubscriptionStatus =
  | 'PENDING_SIGN'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELED_AT_PERIOD_END'
  | 'REPLACED'
  | 'EXPIRED'
  | 'SIGN_FAILED'

export interface BillingProviderItem {
  provider: BillingProviderType
  displayName: string
  currency: 'CNY' | 'USD' | string
  currencySymbol: string
  checkoutType: BillingCheckoutType
  autoRenewSupported?: boolean
  autoRenewSignMode?: BillingAutoRenewSignMode | null
}

export interface BillingTierPrice {
  tier: 'STANDARD' | 'PREMIUM'
  monthlyAmountMinor: number
  yearlyAmountMinor: number
  monthlyDisplayAmount: string
  yearlyDisplayAmount: string
  firstMonthAutoRenewAmountMinor?: number
  firstMonthAutoRenewDisplayAmount?: string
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
  autoRenew?: boolean
}

export interface BillingOrderDetailRespDTO {
  orderNo: string
  tenantId: string
  orderType: BillingOrderType
  orderSource?: BillingOrderSource
  subscriptionNo?: string | null
  cycleSeq?: number | null
  fromPlanTier: TenantPlanTier
  targetPlanTier: 'STANDARD' | 'PREMIUM'
  billingCycle: TenantPlanBillingCycle
  provider: BillingProviderType
  currency: string
  amountMinor: number
  displayAmount: string
  originalAmountMinor?: number | null
  originalDisplayAmount?: string | null
  discountCode?: string | null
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

export interface BillingTierDiscountEligibility {
  eligible: boolean
  cnyDiscountDisplayAmount: string
  usdDiscountDisplayAmount: string
}

export interface BillingSubscriptionCurrentRespDTO {
  hasSubscription: boolean
  subscriptionNo: string | null
  status: BillingSubscriptionStatus | null
  provider: BillingProviderType | null
  currency: string | null
  planTier: 'STANDARD' | 'PREMIUM' | null
  recurringAmountMinor: number | null
  recurringDisplayAmount: string | null
  firstMonthDiscounted: boolean | null
  billingAnchorDay: number | null
  cycleSeq: number | null
  nextBillingAt: string | null
  currentPeriodEnd: string | null
  graceUntil: string | null
  renewalAttemptCount: number | null
  cancelSource: string | null
  canceledAt: string | null
  subscriberDisplayName: string | null
  canCancel: boolean
  canOpenPortal: boolean
  firstMonthDiscountEligibility: Record<'STANDARD' | 'PREMIUM', BillingTierDiscountEligibility>
}

export interface BillingSubscriptionCancelReqDTO {
  subscriptionNo: string
}

export interface BillingPortalSessionRespDTO {
  portalUrl: string
}

export const BILLING_ORDER_NOT_FOUND_CODE = 'A002203'
export const BILLING_PENDING_ORDER_EXISTS_CODE = 'A002202'
export const BILLING_AUTO_RENEW_IN_PROGRESS_CODE = 'A002215'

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

export const BILLING_SUBSCRIPTION_STATUS_META: Record<
  BillingSubscriptionStatus,
  { label: string; color: string }
> = {
  PENDING_SIGN: { label: '待签约确认', color: 'processing' },
  ACTIVE: { label: '自动续费生效中', color: 'success' },
  PAST_DUE: { label: '扣款失败·3天宽限期', color: 'error' },
  CANCELED_AT_PERIOD_END: { label: '已关闭自动续费', color: 'warning' },
  REPLACED: { label: '已被新方案替换', color: 'default' },
  EXPIRED: { label: '已到期终止', color: 'default' },
  SIGN_FAILED: { label: '签约未完成', color: 'default' },
}

export const BILLING_CANCEL_SOURCE_LABELS: Record<string, string> = {
  PLATFORM_ADMIN: '管理员在平台主动关闭',
  PROVIDER_USER: '已在支付渠道侧自助解绑',
  SUBSCRIBER_LEFT: '原签约管理员退出租户自动解绑',
  SUBSCRIBER_REMOVED: '原签约管理员被移出租户自动解绑',
  SUBSCRIBER_DEMOTED: '原签约管理员降权自动解绑',
  SUBSCRIBER_ACCOUNT_CLOSED: '原签约管理员注销账号自动解绑',
  SUBSCRIBER_INELIGIBLE_AT_ACTIVATION: '原签约管理员资格变更自动解绑',
  TENANT_CLOSED: '租户停用自动解绑',
  PLAN_UPGRADED: '已升级至更高方案自动替换',
  MANUAL_RENEW_REPLACED: '已由手工续费替代',
  PAYMENT_RETRY_EXHAUSTED: '3 天宽限期扣款重试均失败自动终止',
  PLAN_EXPIRED_DOWNGRADED: '方案到期自动降级终止',
  INITIAL_SIGN_FAILED: '首月签约或扣款未完成',
}

export const BILLING_PROVIDER_LABELS: Record<string, string> = {
  ALIPAY: '支付宝',
  STRIPE: 'Stripe 国际卡',
}

export function formatOrderSourceLabel(
  orderSource?: BillingOrderSource | null,
  cycleSeq?: number | null,
): string {
  if (orderSource === 'AUTO_RENEW_INITIAL') return '自动续费·首月'
  if (orderSource === 'AUTO_RENEW_CYCLE') {
    return cycleSeq && cycleSeq > 1 ? `自动续费·第${cycleSeq}期` : '自动续费扣款'
  }
  return '单次支付'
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
