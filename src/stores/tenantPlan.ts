import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getTenantPlan, upgradeTenantPlan } from '@/api/tenantPlan'
import { useTenantStore } from '@/stores/tenant'
import {
  PLAN_TIER_LABELS,
  PLAN_VERSION_CONFLICT_CODE,
  normalizePlanTier,
  type TenantPlanBillingCycle,
  type TenantPlanRespDTO,
  type TenantPlanTier,
} from '@/types/tenantPlan'

export const useTenantPlanStore = defineStore('tenantPlan', () => {
  const plan = ref<TenantPlanRespDTO | null>(null)
  const loading = ref(false)
  const upgrading = ref(false)
  const modalOpen = ref(false)
  const highlightTier = ref<'STANDARD' | 'PREMIUM' | null>(null)
  const billingCycle = ref<TenantPlanBillingCycle>('YEARLY')
  const planRevision = ref(0)
  let requestSequence = 0

  const currentTier = computed<TenantPlanTier>(() => normalizePlanTier(plan.value?.planTier))
  const planDisplayName = computed(() => plan.value?.planDisplayName ?? PLAN_TIER_LABELS[currentTier.value])
  const entitlement = computed(() => plan.value?.entitlement ?? null)
  const usage = computed(() => plan.value?.usage ?? null)
  const softLockedItems = computed(() => plan.value?.softLockedItems ?? [])
  const hasSoftLocks = computed(() => softLockedItems.value.length > 0)
  const canUpgrade = computed(() => plan.value?.canUpgrade === true)
  const canRenew = computed(() => plan.value?.canRenew === true)
  const paymentCheckoutEnabled = computed(() => plan.value?.paymentCheckoutEnabled === true)
  const directUpgradeEnabled = computed(() => plan.value?.directUpgradeEnabled === true)
  const planExpireAt = computed(() => plan.value?.planExpireAt ?? null)
  const planGraceUntil = computed(() => plan.value?.planGraceUntil ?? null)
  const autoRenewActive = computed(() => plan.value?.autoRenewActive === true)
  const isPersonal = computed(() => plan.value?.tenantType === 'PERSONAL')
  const isHighestTier = computed(() => currentTier.value === 'PREMIUM')

  /** 免费版或标准版团队/个人租户展示升级入口（个人租户点击弹窗可见原因与创建团队引导） */
  const showUpgradeEntry = computed(() => {
    if (!plan.value) return false
    return currentTier.value !== 'PREMIUM'
  })

  /** 含尊享版订阅管理入口在内的完整方案管理入口 */
  const showPlanManagementEntry = computed(() =>
    showUpgradeEntry.value || canRenew.value || autoRenewActive.value || Boolean(planGraceUntil.value),
  )

  function reset() {
    requestSequence++
    plan.value = null
    loading.value = false
    upgrading.value = false
    modalOpen.value = false
    highlightTier.value = null
  }

  async function fetchPlan(tenantId?: string | null, options?: { silent?: boolean }): Promise<TenantPlanRespDTO | null> {
    const tenantStore = useTenantStore()
    const targetId = tenantId ?? tenantStore.currentTenantId
    if (!targetId) {
      plan.value = null
      return null
    }
    const sequence = ++requestSequence
    loading.value = true
    try {
      const result = await getTenantPlan(targetId, { silentError: options?.silent ?? true })
      if (sequence !== requestSequence) return null
      plan.value = result
      return result
    } catch {
      if (sequence === requestSequence && plan.value?.tenantId !== targetId) {
        plan.value = null
      }
      return null
    } finally {
      if (sequence === requestSequence) {
        loading.value = false
      }
    }
  }

  function openUpgradeModal(targetHighlight?: 'STANDARD' | 'PREMIUM') {
    highlightTier.value = targetHighlight ?? (currentTier.value === 'STANDARD' ? 'PREMIUM' : 'STANDARD')
    modalOpen.value = true
    const tenantStore = useTenantStore()
    if (tenantStore.currentTenantId) {
      void fetchPlan(tenantStore.currentTenantId, { silent: false })
    }
  }

  function closeUpgradeModal() {
    if (upgrading.value) return
    modalOpen.value = false
  }

  async function upgradePlan(
    targetPlan: 'STANDARD' | 'PREMIUM',
    cycle: TenantPlanBillingCycle = billingCycle.value,
  ): Promise<TenantPlanRespDTO> {
    const tenantStore = useTenantStore()
    const targetId = plan.value?.tenantId ?? tenantStore.currentTenantId
    if (!targetId || !plan.value) {
      throw new Error('当前租户方案尚未加载，请稍后重试')
    }
    upgrading.value = true
    try {
      const updated = await upgradeTenantPlan(targetId, {
        targetPlan,
        billingCycle: cycle,
        expectedPlanVersion: plan.value.planVersion,
      })
      requestSequence++
      plan.value = updated
      planRevision.value++
      // 同步刷新租户列表与当前租户缓存中的 planTier
      void tenantStore.fetchTenants().catch(() => {})
      return updated
    } catch (error) {
      const code = (error as { code?: string })?.code
      if (code === PLAN_VERSION_CONFLICT_CODE) {
        // 方案版本冲突时自动拉取最新方案快照
        void fetchPlan(targetId, { silent: true })
      }
      throw error
    } finally {
      upgrading.value = false
    }
  }

  async function refreshAfterPayment(tenantId?: string | null) {
    const tenantStore = useTenantStore()
    await Promise.allSettled([
      fetchPlan(tenantId ?? undefined, { silent: true }),
      tenantStore.fetchTenants(),
    ])
    planRevision.value++
  }

  return {
    plan,
    loading,
    upgrading,
    modalOpen,
    highlightTier,
    billingCycle,
    planRevision,
    currentTier,
    planDisplayName,
    entitlement,
    usage,
    softLockedItems,
    hasSoftLocks,
    canUpgrade,
    canRenew,
    paymentCheckoutEnabled,
    directUpgradeEnabled,
    planExpireAt,
    planGraceUntil,
    autoRenewActive,
    isPersonal,
    isHighestTier,
    showUpgradeEntry,
    showPlanManagementEntry,
    reset,
    fetchPlan,
    openUpgradeModal,
    closeUpgradeModal,
    upgradePlan,
    refreshAfterPayment,
  }
})
