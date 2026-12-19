import { describe, expect, it } from 'vitest'
import {
  formatBillingDateTime,
  formatCancelOutcomeMessage,
  formatCurrencyAmount,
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
})
