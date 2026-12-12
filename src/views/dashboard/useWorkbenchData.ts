import { computed, ref, watch } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { usePermissionStore } from '@/stores/permission'
import { usePlaygroundStore } from '@/stores/playground'
import { PERMISSIONS } from '@/utils/constants'
import { getLlmCount, listLlmServices } from '@/api/llmService'
import { listApiKeys } from '@/api/apikey'
import { getUsageBreakdown, getUsageDashboard, getUsageTimeseries } from '@/api/usage'
import { listAuditLogs } from '@/api/audit'
import { workbenchList } from '@/api/playgroundWorkbench'
import {
  getTenantCostStatus,
  getUnreviewedJoinRequestCount,
  listRecentTenantAnnouncements,
  listTenantActivities,
} from '@/api/tenant'
import { searchSkills } from '@/api/skill'
import { isTenantActivityDisabledError } from '@/utils/tenantActivity'
import {
  buildDateRangeIso,
  buildOnboardingSteps,
  deriveBudgetCardView,
  dismissOnboardingStorage,
  isOnboardingDismissed,
  type WorkbenchTrendRange,
} from '@/utils/workbench'
import type { UsageBreakdown, UsageBreakdownDimension, UsageDashboard, UsagePoint } from '@/types/usage'
import type { LlmAuditInfo } from '@/types/audit'
import type { TenantAnnouncement, TenantActivityItemRespDTO } from '@/types/tenant'
import type { TenantCostStatus } from '@/types/tenantCostBudget'
import type { SkillCard } from '@/types/skill'
import type { LlmServiceInfo } from '@/types/llmService'

export function useWorkbenchData() {
  const tenantStore = useTenantStore()
  const permissionStore = usePermissionStore()
  const playgroundStore = usePlaygroundStore()

  const activeTenantId = computed(() => tenantStore.currentTenantId)
  const currentTenant = computed(() => tenantStore.currentTenant)
  const canManageLlm = computed(() => permissionStore.hasPermission(PERMISSIONS.TENANT_LLM_REGISTER))
  const canReadAllUsage = computed(() => permissionStore.hasPermission(PERMISSIONS.TENANT_TOKENS_READ_ALL))
  const canReviewJoinRequests = computed(
    () =>
      currentTenant.value?.type === 'TEAM' &&
      permissionStore.hasPermission(PERMISSIONS.TENANT_MEMBER_INVITE),
  )

  // Core KPI & Usage
  const llmCount = ref<number | null>(null)
  const llmServices = ref<LlmServiceInfo[]>([])
  const apiKeyCount = ref<number | null>(null)
  const usage = ref<UsageDashboard | null>(null)
  const usageLoading = ref(false)

  // Trend 30d lazy cache
  const trendRange = ref<WorkbenchTrendRange>('7d')
  const trend30dPoints = ref<UsagePoint[]>([])
  const trend30dLoading = ref(false)

  // Breakdown
  const breakdownDim = ref<UsageBreakdownDimension>('model')
  const breakdown = ref<UsageBreakdown | null>(null)
  const breakdownLoading = ref(false)

  // Recent Logs & Playground History
  const recentLogs = ref<LlmAuditInfo[]>([])
  const auditLogTotal = ref<number | null>(null)
  const hasPlaygroundHistory = ref(false)
  const logsLoading = ref(false)

  // Budget & Workspace Pulse
  const costStatus = ref<TenantCostStatus | null>(null)
  const costLoading = ref(false)
  const announcements = ref<TenantAnnouncement[]>([])
  const dismissedAnnouncementIds = ref<string[]>([])
  const unreviewedJoinCount = ref(0)
  const activities = ref<TenantActivityItemRespDTO[]>([])
  const activitiesLoading = ref(false)
  const activitiesDisabled = ref(false)

  // Skills
  const featuredSkills = ref<SkillCard[]>([])
  const skillsLoading = ref(false)

  // Onboarding
  const onboardingDismissed = ref(false)

  let loadSequence = 0
  let breakdownSequence = 0
  let trend30dSequence = 0

  const visibleAnnouncements = computed(() =>
    announcements.value.filter((a) => !dismissedAnnouncementIds.value.includes(a.notificationId)),
  )

  const budgetView = computed(() => deriveBudgetCardView(costStatus.value))

  const onboardingSteps = computed(() =>
    buildOnboardingSteps({
      llmCount: llmCount.value,
      apiKeyCount: apiKeyCount.value,
      todayRequestCount: usage.value?.today.requestCount,
      recent7dRequestCount: usage.value?.recent7Days.total.requestCount,
      auditLogTotal: auditLogTotal.value,
      hasPlaygroundHistory: hasPlaygroundHistory.value,
      budgetConfigured: budgetView.value.status !== 'unconfigured' && budgetView.value.status !== 'unknown',
      canManageLlm: canManageLlm.value,
    }),
  )

  const showOnboarding = computed(() => {
    if (!activeTenantId.value || onboardingDismissed.value || usageLoading.value || logsLoading.value) return false
    return onboardingSteps.value.some((step) => !step.done)
  })

  const activeTrendPoints = computed<UsagePoint[]>(() => {
    if (trendRange.value === '24h') return usage.value?.recent24Hours.points ?? []
    if (trendRange.value === '7d') return usage.value?.recent7Days.points ?? []
    return trend30dPoints.value
  })

  const activeTrendLoading = computed(() =>
    trendRange.value === '30d' ? trend30dLoading.value : usageLoading.value,
  )

  function dismissAnnouncement(id: string) {
    if (!dismissedAnnouncementIds.value.includes(id)) {
      dismissedAnnouncementIds.value = [...dismissedAnnouncementIds.value, id]
    }
  }

  function dismissOnboarding() {
    onboardingDismissed.value = true
    if (activeTenantId.value) dismissOnboardingStorage(activeTenantId.value)
  }

  async function fetchBreakdown(tenantId: string, dim: UsageBreakdownDimension) {
    const seq = ++breakdownSequence
    breakdownLoading.value = true
    try {
      const { from, to } = buildDateRangeIso(7)
      const res = await getUsageBreakdown(tenantId, {
        granularity: 'day',
        from,
        to,
        dimension: dim,
        orderBy: 'totalTokens',
        limit: 5,
      })
      if (seq === breakdownSequence && activeTenantId.value === tenantId) {
        breakdown.value = res
      }
    } catch {
      if (seq === breakdownSequence) breakdown.value = null
    } finally {
      if (seq === breakdownSequence) breakdownLoading.value = false
    }
  }

  async function fetchTrend30d(tenantId: string) {
    const seq = ++trend30dSequence
    trend30dLoading.value = true
    try {
      const { from, to } = buildDateRangeIso(30)
      const res = await getUsageTimeseries(tenantId, { granularity: 'day', from, to })
      if (seq === trend30dSequence && activeTenantId.value === tenantId) {
        trend30dPoints.value = res.points
      }
    } catch {
      if (seq === trend30dSequence) trend30dPoints.value = []
    } finally {
      if (seq === trend30dSequence) trend30dLoading.value = false
    }
  }

  async function loadAll() {
    const tenantId = activeTenantId.value
    const seq = ++loadSequence
    dismissedAnnouncementIds.value = []
    trend30dPoints.value = []

    if (!tenantId) {
      llmCount.value = null
      llmServices.value = []
      apiKeyCount.value = null
      usage.value = null
      breakdown.value = null
      recentLogs.value = []
      auditLogTotal.value = null
      hasPlaygroundHistory.value = false
      costStatus.value = null
      announcements.value = []
      unreviewedJoinCount.value = 0
      activities.value = []
      return
    }

    onboardingDismissed.value = isOnboardingDismissed(tenantId)
    if (!canReadAllUsage.value && breakdownDim.value === 'member') {
      breakdownDim.value = 'model'
    }

    usageLoading.value = true
    logsLoading.value = true
    costLoading.value = true
    activitiesLoading.value = true
    activitiesDisabled.value = false

    const isStale = () => seq !== loadSequence || activeTenantId.value !== tenantId

    // 卡片级独立容错并发加载，任何单项失败不阻塞整体渲染
    const tasks: Promise<unknown>[] = [
      getUsageDashboard(tenantId)
        .then((val) => { if (!isStale()) usage.value = val })
        .catch(() => { if (!isStale()) usage.value = null })
        .finally(() => { if (!isStale()) usageLoading.value = false }),

      getLlmCount(tenantId)
        .then((val) => { if (!isStale()) llmCount.value = val })
        .catch(() => { if (!isStale()) llmCount.value = null }),

      listLlmServices(tenantId, 1, 10)
        .then((val) => { if (!isStale()) llmServices.value = val.serviceInfoList ?? [] })
        .catch(() => { if (!isStale()) llmServices.value = [] }),

      listApiKeys(tenantId, 1, 1)
        .then((val) => { if (!isStale()) apiKeyCount.value = val.total ?? 0 })
        .catch(() => { if (!isStale()) apiKeyCount.value = null }),

      getTenantCostStatus(tenantId)
        .then((val) => { if (!isStale()) costStatus.value = val })
        .catch(() => { if (!isStale()) costStatus.value = null })
        .finally(() => { if (!isStale()) costLoading.value = false }),

      listRecentTenantAnnouncements(tenantId)
        .then((val) => { if (!isStale()) announcements.value = val.records ?? [] })
        .catch(() => { if (!isStale()) announcements.value = [] }),

      listAuditLogs(tenantId, 1, 5)
        .then((val) => {
          if (!isStale()) {
            recentLogs.value = val.auditList ?? []
            auditLogTotal.value = val.total ?? 0
          }
        })
        .catch(() => {
          if (!isStale()) {
            recentLogs.value = []
            auditLogTotal.value = null
          }
        })
        .finally(() => { if (!isStale()) logsLoading.value = false }),

      listTenantActivities(tenantId, { limit: 5 })
        .then((val) => { if (!isStale()) activities.value = val.items ?? [] })
        .catch((err) => {
          if (!isStale()) {
            activities.value = []
            activitiesDisabled.value = isTenantActivityDisabledError(err)
          }
        })
        .finally(() => { if (!isStale()) activitiesLoading.value = false }),

      fetchBreakdown(tenantId, breakdownDim.value),
    ]

    if (canReviewJoinRequests.value) {
      tasks.push(
        getUnreviewedJoinRequestCount(tenantId)
          .then((val) => { if (!isStale()) unreviewedJoinCount.value = val ?? 0 })
          .catch(() => { if (!isStale()) unreviewedJoinCount.value = 0 }),
      )
    } else {
      unreviewedJoinCount.value = 0
    }

    if (playgroundStore.status?.enabled) {
      tasks.push(fetchPlaygroundHistory(tenantId, seq))
    } else {
      hasPlaygroundHistory.value = false
    }

    if (trendRange.value === '30d') {
      tasks.push(fetchTrend30d(tenantId))
    }

    await Promise.allSettled(tasks)
  }

  async function fetchPlaygroundHistory(tenantId: string, seq = loadSequence) {
    try {
      const groups = await workbenchList(tenantId, 'groups', '', { silentError: true })
      if (seq === loadSequence && activeTenantId.value === tenantId) {
        hasPlaygroundHistory.value = Array.isArray(groups) && groups.length > 0
      }
    } catch {
      if (seq === loadSequence && activeTenantId.value === tenantId) {
        hasPlaygroundHistory.value = false
      }
    }
  }

  async function loadFeaturedSkills() {
    skillsLoading.value = true
    try {
      const res = await searchSkills({ page: 1, size: 12, sort: 'updated' })
      featuredSkills.value = (res.items ?? []).slice(0, 3)
    } catch {
      featuredSkills.value = []
    } finally {
      skillsLoading.value = false
    }
  }

  watch(breakdownDim, (dim) => {
    if (activeTenantId.value) void fetchBreakdown(activeTenantId.value, dim)
  })

  watch(trendRange, (range) => {
    if (range === '30d' && activeTenantId.value && trend30dPoints.value.length === 0) {
      void fetchTrend30d(activeTenantId.value)
    }
  })

  watch(
    () => playgroundStore.status?.enabled,
    (enabled) => {
      if (enabled && activeTenantId.value && !hasPlaygroundHistory.value) {
        void fetchPlaygroundHistory(activeTenantId.value)
      }
    },
  )

  watch(activeTenantId, () => {
    void loadAll()
  })

  return {
    activeTenantId,
    currentTenant,
    canManageLlm,
    canReadAllUsage,
    canReviewJoinRequests,
    llmCount,
    llmServices,
    apiKeyCount,
    usage,
    usageLoading,
    trendRange,
    activeTrendPoints,
    activeTrendLoading,
    breakdownDim,
    breakdown,
    breakdownLoading,
    recentLogs,
    logsLoading,
    costStatus,
    costLoading,
    budgetView,
    visibleAnnouncements,
    unreviewedJoinCount,
    activities,
    activitiesLoading,
    activitiesDisabled,
    featuredSkills,
    skillsLoading,
    onboardingSteps,
    showOnboarding,
    dismissAnnouncement,
    dismissOnboarding,
    loadAll,
    loadFeaturedSkills,
  }
}
