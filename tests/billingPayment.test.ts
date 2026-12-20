import { describe, expect, it } from 'vitest'
import {
  BILLING_CANCEL_SOURCE_LABELS,
  BILLING_SUBSCRIPTION_STATUS_META,
  formatBillingDateTime,
  formatCancelOutcomeMessage,
  formatCurrencyAmount,
  formatOrderSourceLabel,
  isBillingClosedWithoutPayment,
  isBillingTerminalStatus,
  isWithinClosedCheckWindow,
} from '@/types/billing'
import { formatTenantActivity } from '@/utils/tenantActivity'

describe('billing frontend helpers & activity formatting', () => {
  it('formats CNY and USD currency amounts and identifies terminal order statuses', () => {
    expect(formatCurrencyAmount('CNY', '299.00')).toBe('¥299.00 CNY')
    expect(formatCurrencyAmount('USD', '42.00')).toBe('$42.00 USD')

    expect(isBillingTerminalStatus('INIT')).toBe(false)
    expect(isBillingTerminalStatus('PENDING')).toBe(false)
    expect(isBillingTerminalStatus('PAID')).toBe(false)
    expect(isBillingTerminalStatus('REFUNDING')).toBe(false)
    expect(isBillingTerminalStatus('FULFILLED')).toBe(true)
    expect(isBillingTerminalStatus('CANCELED')).toBe(true)
    expect(isBillingTerminalStatus('EXPIRED')).toBe(true)
    expect(isBillingTerminalStatus('FAILED')).toBe(true)
    expect(isBillingTerminalStatus('REFUND_REQUIRED')).toBe(true)
    expect(isBillingTerminalStatus('REFUNDED')).toBe(true)

    expect(isBillingClosedWithoutPayment('CANCELED')).toBe(true)
    expect(isBillingClosedWithoutPayment('EXPIRED')).toBe(true)
    expect(isBillingClosedWithoutPayment('FAILED')).toBe(true)
    expect(isBillingClosedWithoutPayment('REFUNDED')).toBe(false)

    const now = Date.parse('2026-12-19T12:00:00Z')
    expect(isWithinClosedCheckWindow('2026-12-19T11:30:00Z', now)).toBe(true)
    expect(isWithinClosedCheckWindow('2026-12-17T11:30:00Z', now)).toBe(false)

    expect(formatCancelOutcomeMessage('FULFILLED').text).toContain('方案已自动为您生效')
    expect(formatCancelOutcomeMessage('PAID').text).toContain('已完成付款')
    expect(formatCancelOutcomeMessage('REFUNDED').text).toContain('原路退回')
    expect(formatCancelOutcomeMessage('REFUNDING').text).toContain('自动原路退款')
    expect(formatCancelOutcomeMessage('CANCELED').text).toBe('订单已取消')

    expect(formatBillingDateTime('2026-12-19T12:23:17')).toBe('2026-12-19 12:23:17')
    expect(formatBillingDateTime('2026-12-19T12:23:17.456789')).toBe('2026-12-19 12:23:17')
    expect(formatBillingDateTime('2026-12-19T12:23')).toBe('2026-12-19 12:23:00')
    expect(formatBillingDateTime(null)).toBe('-')
  })

  it('formats TENANT_PLAN_UPGRADED and TENANT_PLAN_RENEWED activities with billing details', () => {
    const upgraded = formatTenantActivity({
      eventId: 'e1',
      category: 'TENANT',
      activityType: 'TENANT_PLAN_UPGRADED',
      actorUserId: '1',
      actorUsername: 'admin',
      actorNickname: '管理员',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        oldPlan: 'FREE',
        newPlan: 'STANDARD',
        billingCycle: 'YEARLY',
        orderNo: 'BO20261219100000ABCDEF1234',
        planExpireAt: '2027-12-19T10:00:00',
      },
      occurredAt: '2026-12-19T10:00:00',
    })
    expect(upgraded.action).toBe('升级了租户方案')
    expect(upgraded.detailText).toContain('免费版 → 标准版')
    expect(upgraded.detailText).toContain('按年')
    expect(upgraded.detailText).toContain('BO20261219100000ABCDEF1234')

    const renewed = formatTenantActivity({
      eventId: 'e2',
      category: 'TENANT',
      activityType: 'TENANT_PLAN_RENEWED',
      actorUserId: '1',
      actorUsername: 'admin',
      actorNickname: '管理员',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        plan: 'PREMIUM',
        billingCycle: 'MONTHLY',
        orderNo: 'BO20261219100000XYZ9876543',
        planExpireAt: '2027-01-19T10:00:00',
      },
      occurredAt: '2026-12-19T10:00:00',
    })
    expect(renewed.action).toBe('续费了租户方案')
    expect(renewed.detailText).toContain('尊享版')
    expect(renewed.detailText).toContain('按月')
  })

  it('formats auto-renewal order sources, subscription status metadata, and subscription/downgrade activities', () => {
    expect(formatOrderSourceLabel('MANUAL', null)).toBe('单次支付')
    expect(formatOrderSourceLabel('AUTO_RENEW_INITIAL', 1)).toBe('自动续费·首月')
    expect(formatOrderSourceLabel('AUTO_RENEW_CYCLE', 3)).toBe('自动续费·第3期')
    expect(formatOrderSourceLabel('AUTO_RENEW_CYCLE', null)).toBe('自动续费扣款')

    expect(BILLING_SUBSCRIPTION_STATUS_META.ACTIVE.label).toBe('自动续费生效中')
    expect(BILLING_SUBSCRIPTION_STATUS_META.PAST_DUE.label).toBe('扣款失败·3天宽限期')
    expect(BILLING_SUBSCRIPTION_STATUS_META.CANCELED_AT_PERIOD_END.label).toBe('已关闭自动续费')
    expect(BILLING_CANCEL_SOURCE_LABELS.SUBSCRIBER_LEFT).toBe('原签约管理员退出租户自动解绑')
    expect(BILLING_CANCEL_SOURCE_LABELS.SUBSCRIBER_ACCOUNT_CLOSED).toBe('原签约管理员注销账号自动解绑')

    const downgraded = formatTenantActivity({
      eventId: 'e3',
      category: 'TENANT',
      activityType: 'TENANT_PLAN_DOWNGRADED',
      actorUserId: '0',
      actorUsername: 'system',
      actorNickname: '系统',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        oldPlan: 'STANDARD',
        newPlan: 'FREE',
        reason: 'PLAN_EXPIRED',
      },
      occurredAt: '2026-12-20T00:15:00',
    })
    expect(downgraded.action).toBe('到期降级了租户方案')
    expect(downgraded.detailText).toContain('标准版 → 免费版')

    const enabled = formatTenantActivity({
      eventId: 'e4',
      category: 'TENANT',
      activityType: 'TENANT_AUTO_RENEW_ENABLED',
      actorUserId: '1',
      actorUsername: 'admin',
      actorNickname: '管理员',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        plan: 'STANDARD',
        subscriptionNo: 'SUB202612200001',
      },
      occurredAt: '2026-12-20T10:00:00',
    })
    expect(enabled.action).toBe('开启了按月自动续费')
    expect(enabled.detailText).toContain('标准版')
    expect(enabled.detailText).toContain('SUB202612200001')

    const disabled = formatTenantActivity({
      eventId: 'e5',
      category: 'TENANT',
      activityType: 'TENANT_AUTO_RENEW_DISABLED',
      actorUserId: '1',
      actorUsername: 'admin',
      actorNickname: '管理员',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        plan: 'STANDARD',
        subscriptionNo: 'SUB202612200001',
        reason: 'PLATFORM_ADMIN',
      },
      occurredAt: '2026-12-20T11:00:00',
    })
    expect(disabled.action).toBe('关闭了按月自动续费')
    expect(disabled.detailText).toContain('SUB202612200001')

    const payFailed = formatTenantActivity({
      eventId: 'e6',
      category: 'TENANT',
      activityType: 'TENANT_AUTO_RENEW_PAYMENT_FAILED',
      actorUserId: '0',
      actorUsername: 'system',
      actorNickname: '系统',
      targetType: 'TENANT',
      targetId: '100',
      targetName: '研发团队',
      details: {
        plan: 'PREMIUM',
        subscriptionNo: 'SUB202612200002',
        reason: 'CARD_DECLINED',
      },
      occurredAt: '2026-12-20T12:00:00',
    })
    expect(payFailed.action).toBe('自动续费扣款失败')
    expect(payFailed.detailText).toContain('尊享版')
    expect(payFailed.detailText).toContain('CARD_DECLINED')
  })
})
