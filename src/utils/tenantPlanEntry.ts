import type { TenantPlanTier } from '@/types/tenantPlan'

/** 尊享版进入临期提醒的剩余自然日阈值，参考主流订阅产品到期前一周集中提醒 */
export const PLAN_RENEW_REMIND_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

/** Header 方案入口展示文案 */
export interface HeaderPlanEntryCopy {
  /** 按钮主文案 */
  label: string
  /** 按钮内附加提示徽标；null 表示不展示 */
  badge: string | null
  /** 悬浮提示与无障碍描述 */
  hint: string
  /** 是否处于临期或已到期状态 */
  expiring: boolean
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function parseExpireAt(raw?: string | null): Date | null {
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * 解析 Header 方案入口文案。
 * 尊享版没有更高档位可升级，入口从“升级”转为“续订”引导；
 * 临期时用徽标强调剩余天数，避免平时用到期信息制造焦虑。
 */
export function resolveHeaderPlanEntry(
  tier: TenantPlanTier,
  planExpireAt?: string | null,
  now: Date = new Date(),
): HeaderPlanEntryCopy {
  if (tier === 'FREE') {
    return { label: '升级方案', badge: null, hint: '升级方案，解锁更多团队能力', expiring: false }
  }
  if (tier === 'STANDARD') {
    return { label: '升级尊享版', badge: null, hint: '升级尊享版，解锁全部高级能力', expiring: false }
  }

  const expireAt = parseExpireAt(planExpireAt)
  if (!expireAt) {
    return { label: '续订尊享版', badge: null, hint: '续订尊享版或查看订阅详情', expiring: false }
  }

  const expireDateText = formatDate(expireAt)
  if (expireAt.getTime() <= now.getTime()) {
    return { label: '续订尊享版', badge: '已到期', hint: `尊享版已于 ${expireDateText} 到期，续订后立即恢复全部权益`, expiring: true }
  }

  const remainingDays = Math.round((startOfDay(expireAt) - startOfDay(now)) / DAY_MS)
  if (remainingDays <= PLAN_RENEW_REMIND_DAYS) {
    const badge = remainingDays === 0 ? '今日到期' : remainingDays === 1 ? '明日到期' : `${remainingDays} 天后到期`
    return { label: '续订尊享版', badge, hint: `尊享版将于 ${expireDateText} 到期，提前续订权益无缝顺延`, expiring: true }
  }
  return { label: '续订尊享版', badge: null, hint: `尊享版有效期至 ${expireDateText}，可提前续订顺延`, expiring: false }
}
