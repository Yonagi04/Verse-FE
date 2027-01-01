<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { DownloadOutlined, DownOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { normalizePlanTier } from '@/types/tenantPlan'
import PlanFeatureBadge from '@/components/PlanFeatureBadge.vue'
import {
  downloadUsageExport,
  getUsageBreakdown,
  getUsageFilterOptions,
  getUsageTimeseries,
} from '@/api/usage'
import { getTenantCostStatus } from '@/api/tenant'
import type {
  UsageBreakdown,
  UsageBreakdownDimension,
  UsageBreakdownFilters,
  UsageBreakdownItem,
  UsageBreakdownOrder,
  UsageExportType,
  UsageFilterOptions,
  UsageGranularity,
  UsageReport,
} from '@/types/usage'
import type { TenantCostStatus } from '@/types/tenantCostBudget'
import {
  computePreviousWindow,
  formatLocalDateYmd,
  formatSnapshotTime,
  resolveDrilldownFilterId,
  resolvePresetRange,
  shiftLocalDays,
  type UsageTimePreset,
} from '@/utils/usage'
import UsageSummaryCards from './components/UsageSummaryCards.vue'
import UsageBudgetStrip from './components/UsageBudgetStrip.vue'
import UsageRoutingAnalyticsSection from './components/UsageRoutingAnalyticsSection.vue'
import UsageTrendChart from './components/UsageTrendChart.vue'
import UsageStructureCard from './components/UsageStructureCard.vue'
import UsageBreakdownSection from './components/UsageBreakdownSection.vue'
import UsageDetailDrawer from './components/UsageDetailDrawer.vue'

interface ActiveFilterPill {
  key: 'serviceId' | 'apiKeyId' | 'userId' | 'dateRange'
  label: string
}

const tenantStore = useTenantStore()
const planStore = useTenantPlanStore()
const tenantId = computed(() => tenantStore.currentTenantId)
const usageEntitlement = computed(() => planStore.plan?.tenantId === tenantId.value ? planStore.entitlement : null)
const effectivePlanTier = computed(() =>
  usageEntitlement.value ? planStore.currentTier : normalizePlanTier(tenantStore.currentTenant?.planTier),
)
const usageMaxRangeDays = computed(() => {
  if (usageEntitlement.value) return usageEntitlement.value.usageMaxRangeDays
  if (effectivePlanTier.value === 'PREMIUM') return 366
  if (effectivePlanTier.value === 'STANDARD') return 90
  return 7
})
const canAllGranularities = computed(() =>
  usageEntitlement.value ? usageEntitlement.value.usageAllGranularitiesEnabled : effectivePlanTier.value !== 'FREE',
)
const canSummaryExport = computed(() =>
  usageEntitlement.value ? usageEntitlement.value.usageSummaryExportEnabled : effectivePlanTier.value !== 'FREE',
)
const canRawExport = computed(() =>
  usageEntitlement.value ? usageEntitlement.value.usageRawExportEnabled : effectivePlanTier.value === 'PREMIUM',
)
const canUse24hPreset = computed(() => canAllGranularities.value)
const canUse30dPreset = computed(() => usageMaxRangeDays.value >= 30)
const canUseMonthPreset = computed(() => usageMaxRangeDays.value >= 31)
const canComparePrevious = computed(() => usageMaxRangeDays.value >= 14)
const compareDisabledTooltip = computed(() =>
  `当前方案仅支持回溯近 ${usageMaxRangeDays.value} 天，升级至标准版后可开启上周期对比`,
)
const tenantName = computed(() => tenantStore.currentTenant?.name || '当前租户')

const initialPresetRange = resolvePresetRange('7d')
const preset = ref<UsageTimePreset>('7d')
const granularity = ref<UsageGranularity>(initialPresetRange.granularity)
const dateRange = ref<[string, string] | null>(initialPresetRange.dateRange)
const userId = ref<string>()
const apiKeyId = ref<string>()
const serviceId = ref<string>()
const dimension = ref<UsageBreakdownDimension>('model')
const orderBy = ref<UsageBreakdownOrder>('totalTokens')
const limit = ref(10)

const report = ref<UsageReport | null>(null)
const previousReport = ref<UsageReport | null>(null)
const breakdown = ref<UsageBreakdown | null>(null)
const options = ref<UsageFilterOptions | null>(null)
const costStatus = ref<TenantCostStatus | null>(null)

const loading = ref(false)
const optionsLoading = ref(false)
const compareEnabled = ref(false)
const compareLoading = ref(false)
const error = ref('')
const exporting = ref<UsageExportType | null>(null)

const drawerOpen = ref(false)
const drawerMode = ref<'item' | 'quality'>('item')
const drawerItem = ref<UsageBreakdownItem | null>(null)
const routingAnalyticsTick = ref(0)

let reportSequence = 0
let optionSequence = 0
let compareSequence = 0
let budgetSequence = 0
let timer: number | undefined

function startOfDay(value?: string) {
  return value ? `${value}T00:00:00` : undefined
}

function startOfNextDay(value?: string) {
  if (!value) return undefined
  const [year, month, day] = value.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}T00:00:00`
}

const params = computed<UsageBreakdownFilters>(() => ({
  granularity: granularity.value,
  from: startOfDay(dateRange.value?.[0]),
  to: startOfNextDay(dateRange.value?.[1]),
  userId: userId.value,
  apiKeyId: apiKeyId.value,
  serviceId: serviceId.value,
  dimension: dimension.value,
  orderBy: orderBy.value,
  limit: limit.value,
}))

const scopeDesc = computed(() => {
  if (options.value?.canReadAll) {
    return `当前查看租户「${tenantName.value}」全员 API 调用的 Token 消耗、预估费用与维度排行`
  }
  return `当前查看你在「${tenantName.value}」下 API 调用的 Token 消耗、预估费用与维度排行`
})

const snapshotTime = computed(() => formatSnapshotTime(report.value?.updatedAt))

const activeDimensionFilterId = computed(() => {
  if (dimension.value === 'model') return serviceId.value
  if (dimension.value === 'api_key') return apiKeyId.value
  return userId.value
})

const activeFilterPills = computed<ActiveFilterPill[]>(() => {
  const pills: ActiveFilterPill[] = []
  if (serviceId.value) {
    const label = options.value?.services.find(s => s.id === serviceId.value)?.label ?? serviceId.value
    pills.push({ key: 'serviceId', label: `模型：${label}` })
  }
  if (apiKeyId.value) {
    const label = options.value?.apiKeys.find(k => k.id === apiKeyId.value)?.label ?? apiKeyId.value
    pills.push({ key: 'apiKeyId', label: `API Key：${label}` })
  }
  if (userId.value) {
    const label = options.value?.members.find(m => m.id === userId.value)?.label ?? userId.value
    pills.push({ key: 'userId', label: `成员：${label}` })
  }
  if (preset.value === 'custom' && dateRange.value) {
    pills.push({ key: 'dateRange', label: `日期：${dateRange.value[0]} 至 ${dateRange.value[1]}` })
  }
  return pills
})

const hasActiveFilters = computed(() =>
  Boolean(userId.value || apiKeyId.value || serviceId.value || granularity.value !== 'day' || preset.value !== '7d'),
)

function resolveItemFilterId(item: UsageBreakdownItem): string {
  return resolveDrilldownFilterId(dimension.value, item.id)
}

function canDrilldownItem(item: UsageBreakdownItem): boolean {
  const filterId = resolveItemFilterId(item)
  if (!options.value) return false
  if (dimension.value === 'model') return options.value.services.some(s => s.id === filterId)
  if (dimension.value === 'api_key') return options.value.apiKeys.some(k => k.id === filterId)
  return options.value.canReadAll && options.value.members.some(m => m.id === filterId)
}

const isDrawerItemFiltered = computed(() => {
  if (!drawerItem.value || !activeDimensionFilterId.value) return false
  return resolveItemFilterId(drawerItem.value) === activeDimensionFilterId.value
})

const canDrilldownDrawerItem = computed(() =>
  drawerItem.value ? canDrilldownItem(drawerItem.value) : false,
)

function validateRange(): boolean {
  const range = dateRange.value
  if (!range) return true
  if (!range[0] || !range[1] || range[0] > range[1]) {
    error.value = '请选择完整且有效的开始、结束日期'
    return false
  }
  return true
}

async function loadOptions() {
  const id = tenantId.value
  const current = ++optionSequence
  if (!id) {
    options.value = null
    return
  }
  optionsLoading.value = true
  try {
    const value = await getUsageFilterOptions(id)
    if (current === optionSequence) {
      options.value = value
      if (!value.canReadAll && dimension.value === 'member') dimension.value = 'model'
      if (userId.value && !value.members.some(v => v.id === userId.value)) userId.value = undefined
      if (apiKeyId.value && !value.apiKeys.some(v => v.id === apiKeyId.value)) apiKeyId.value = undefined
      if (serviceId.value && !value.services.some(v => v.id === serviceId.value)) serviceId.value = undefined
    }
  } catch (e) {
    if (current === optionSequence) {
      error.value = e instanceof Error ? e.message : '筛选项加载失败'
    }
  } finally {
    if (current === optionSequence) optionsLoading.value = false
  }
}

async function loadBudgetStatus() {
  const id = tenantId.value
  const current = ++budgetSequence
  if (!id) {
    costStatus.value = null
    return
  }
  try {
    const status = await getTenantCostStatus(id)
    if (current === budgetSequence) costStatus.value = status
  } catch {
    if (current === budgetSequence) costStatus.value = null
  }
}

async function loadPreviousPeriod(id: string, currentReport: UsageReport) {
  if (!canComparePrevious.value) {
    compareSequence++
    previousReport.value = null
    return
  }
  const current = ++compareSequence
  const prevWindow = computePreviousWindow(currentReport.from, currentReport.to)
  if (!prevWindow) {
    previousReport.value = null
    return
  }
  compareLoading.value = true
  try {
    const prev = await getUsageTimeseries(
      id,
      {
        granularity: granularity.value,
        from: prevWindow.from,
        to: prevWindow.to,
        userId: userId.value,
        apiKeyId: apiKeyId.value,
        serviceId: serviceId.value,
      },
      { silentError: true },
    )
    if (current === compareSequence) previousReport.value = prev
  } catch {
    if (current === compareSequence) previousReport.value = null
  } finally {
    if (current === compareSequence) compareLoading.value = false
  }
}

async function load() {
  window.clearTimeout(timer)
  const id = tenantId.value
  const current = ++reportSequence
  if (!id) {
    report.value = null
    previousReport.value = null
    breakdown.value = null
    return
  }
  error.value = ''
  if (!validateRange()) return
  loading.value = true
  try {
    const [trend, rank] = await Promise.all([
      getUsageTimeseries(id, params.value),
      getUsageBreakdown(id, params.value),
    ])
    if (current === reportSequence) {
      report.value = trend
      breakdown.value = rank
      if (compareEnabled.value) {
        void loadPreviousPeriod(id, trend)
      } else {
        compareSequence++
        previousReport.value = null
      }
    }
  } catch (e) {
    if (current === reportSequence) {
      error.value = e instanceof Error ? e.message : '加载失败'
      report.value = null
      previousReport.value = null
      breakdown.value = null
    }
  } finally {
    if (current === reportSequence) loading.value = false
  }
}

function scheduleLoad() {
  window.clearTimeout(timer)
  timer = window.setTimeout(load, 250)
}

function isPresetAllowed(target: Exclude<UsageTimePreset, 'custom'>): boolean {
  if (target === '24h') return canUse24hPreset.value
  if (target === '30d') return canUse30dPreset.value
  if (target === 'month') return canUseMonthPreset.value
  return true
}

function isCustomRangeWithinPlan(range: [string, string]): boolean {
  const [start, end] = range
  if (!start || !end || start > end) return false
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const spanDays = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1
  const earliestYmd = formatLocalDateYmd(shiftLocalDays(new Date(), -usageMaxRangeDays.value))
  return spanDays <= usageMaxRangeDays.value && start >= earliestYmd
}

/** 切换租户或套餐降级后自动收敛不合法的粒度、时间范围与周期对比状态，避免直接触发越窗报错。 */
function clampFiltersToPlan(): boolean {
  let changed = false
  if (!canAllGranularities.value && granularity.value !== 'day') {
    granularity.value = 'day'
    changed = true
  }
  const presetInvalid = preset.value !== 'custom' && !isPresetAllowed(preset.value)
  const customInvalid = preset.value === 'custom' && dateRange.value != null && !isCustomRangeWithinPlan(dateRange.value)
  if (presetInvalid || customInvalid) {
    const resolved = resolvePresetRange('7d')
    preset.value = '7d'
    granularity.value = resolved.granularity
    dateRange.value = resolved.dateRange
    changed = true
  }
  if (!canComparePrevious.value && compareEnabled.value) {
    compareEnabled.value = false
    compareSequence++
    previousReport.value = null
    changed = true
  }
  return changed
}

function handlePresetSelect(nextPreset: Exclude<UsageTimePreset, 'custom'>) {
  if (!isPresetAllowed(nextPreset)) {
    planStore.openUpgradeModal('STANDARD')
    return
  }
  preset.value = nextPreset
  const resolved = resolvePresetRange(nextPreset)
  granularity.value = resolved.granularity
  dateRange.value = resolved.dateRange
}

function handleDateRangeChange(value: [string, string] | null) {
  if (value) {
    dateRange.value = value
    preset.value = 'custom'
    return
  }
  const fallbackPreset: Exclude<UsageTimePreset, 'custom'> = granularity.value === 'hour' ? '24h' : '7d'
  preset.value = fallbackPreset
  dateRange.value = resolvePresetRange(fallbackPreset).dateRange
}

function clearFilterPill(key: ActiveFilterPill['key']) {
  if (key === 'serviceId') serviceId.value = undefined
  else if (key === 'apiKeyId') apiKeyId.value = undefined
  else if (key === 'userId') userId.value = undefined
  else if (key === 'dateRange') {
    const fallbackPreset: Exclude<UsageTimePreset, 'custom'> = granularity.value === 'hour' ? '24h' : '7d'
    preset.value = fallbackPreset
    dateRange.value = resolvePresetRange(fallbackPreset).dateRange
  }
}

function resetFilters() {
  const resolved = resolvePresetRange('7d')
  preset.value = '7d'
  granularity.value = resolved.granularity
  dateRange.value = resolved.dateRange
  userId.value = undefined
  apiKeyId.value = undefined
  serviceId.value = undefined
}

function handleDrilldown(item: UsageBreakdownItem) {
  if (!canDrilldownItem(item)) return
  const filterId = resolveItemFilterId(item)
  if (dimension.value === 'model') {
    serviceId.value = serviceId.value === filterId ? undefined : filterId
  } else if (dimension.value === 'api_key') {
    apiKeyId.value = apiKeyId.value === filterId ? undefined : filterId
  } else if (dimension.value === 'member') {
    userId.value = userId.value === filterId ? undefined : filterId
  }
}

function openItemDetail(item: UsageBreakdownItem) {
  drawerMode.value = 'item'
  drawerItem.value = item
  drawerOpen.value = true
}

function openQualityDetail() {
  drawerMode.value = 'quality'
  drawerItem.value = null
  drawerOpen.value = true
}

async function handleManualRefresh() {
  routingAnalyticsTick.value++
  await Promise.all([load(), loadBudgetStatus()])
  if (!error.value) message.success('已刷新最新统计数据')
}

function handleExportMenu({ key }: { key: string | number }) {
  const type = String(key) as UsageExportType
  if ((type === 'timeseries' || type === 'breakdown') && !canSummaryExport.value) {
    planStore.openUpgradeModal('STANDARD')
    return
  }
  if (type === 'raw' && !canRawExport.value) {
    planStore.openUpgradeModal('PREMIUM')
    return
  }
  void exportReport(type)
}

async function exportReport(type: UsageExportType) {
  const id = tenantId.value
  if (!id || !validateRange()) return
  exporting.value = type
  try {
    await downloadUsageExport(id, type, {
      ...params.value,
      limit: type === 'breakdown' ? 100 : params.value.limit,
    })
    message.success('报表已开始下载')
  } catch (e) {
    message.error(e instanceof Error ? e.message : '导出失败')
  } finally {
    exporting.value = null
  }
}

onMounted(async () => {
  clampFiltersToPlan()
  await Promise.all([loadOptions(), loadBudgetStatus()])
  await load()
})

watch(tenantId, async () => {
  reportSequence++
  compareSequence++
  drawerOpen.value = false
  drawerItem.value = null
  userId.value = undefined
  apiKeyId.value = undefined
  serviceId.value = undefined
  previousReport.value = null
  clampFiltersToPlan()
  await Promise.all([loadOptions(), loadBudgetStatus()])
  await load()
})

watch([canAllGranularities, usageMaxRangeDays, () => planStore.planRevision], ([, , nextRev], [, , prevRev]) => {
  const clamped = clampFiltersToPlan()
  if (!clamped && nextRev !== prevRev && tenantId.value) {
    void load()
  }
})

watch(compareEnabled, enabled => {
  if (!enabled || !canComparePrevious.value) {
    if (enabled && !canComparePrevious.value) {
      compareEnabled.value = false
    }
    compareSequence++
    previousReport.value = null
    return
  }
  if (tenantId.value && report.value) {
    void loadPreviousPeriod(tenantId.value, report.value)
  }
})

watch([granularity, dateRange, userId, apiKeyId, serviceId, dimension, orderBy, limit], scheduleLoad, {
  deep: true,
})

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <div class="usage-page">
    <!-- 1. 极简页头 -->
    <header class="page-header">
      <div class="header-copy">
        <div class="title-row">
          <h2 class="page-title">用量统计</h2>
          <span v-if="report" class="status-chip">
            <span class="status-dot" />
            <span>
              <template v-if="report.dataDelayMinutes">统计延迟约 {{ report.dataDelayMinutes }} 分钟</template>
              <template v-if="report.dataDelayMinutes && snapshotTime"> · </template>
              <template v-if="snapshotTime">更新于 <span class="tabular">{{ snapshotTime }}</span></template>
            </span>
          </span>
        </div>
        <p class="page-desc">{{ scopeDesc }}</p>
      </div>

      <div class="page-actions">
        <a-button :loading="loading" :disabled="!tenantId" @click="handleManualRefresh">
          <template #icon><ReloadOutlined /></template>
          刷新
        </a-button>
        <a-dropdown :disabled="!tenantId || Boolean(exporting)" placement="bottomRight">
          <a-button type="primary" :loading="Boolean(exporting)">
            <DownloadOutlined />
            导出报表
            <DownOutlined />
          </a-button>
          <template #overlay>
            <a-menu @click="handleExportMenu">
              <a-menu-item key="timeseries">
                <span class="export-menu-item">
                  <span>导出趋势报表 (.xlsx)</span>
                  <PlanFeatureBadge v-if="!canSummaryExport" tier="STANDARD" :clickable="false" />
                </span>
              </a-menu-item>
              <a-menu-item key="breakdown">
                <span class="export-menu-item">
                  <span>导出维度排行 (Top 100)</span>
                  <PlanFeatureBadge v-if="!canSummaryExport" tier="STANDARD" :clickable="false" />
                </span>
              </a-menu-item>
              <a-menu-divider />
              <a-menu-item key="raw">
                <span class="export-menu-item">
                  <span>导出原始明细 (.xlsx)</span>
                  <PlanFeatureBadge v-if="!canRawExport" tier="PREMIUM" :clickable="false" />
                </span>
              </a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </div>
    </header>

    <!-- 无租户空态 -->
    <a-card v-if="!tenantId" class="empty-tenant-card" :bordered="false">
      <a-empty description="暂无有效当前租户，请先进入租户管理选择或创建租户">
        <router-link to="/tenants" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">前往租户管理</a-button>
        </router-link>
      </a-empty>
    </a-card>

    <template v-else>
      <!-- 2. 紧凑全局筛选工具条 -->
      <section class="filter-bar" aria-label="全局数据筛选">
        <div class="filter-row">
          <div class="filter-group">
            <a-radio-group
              :value="preset === 'custom' ? '' : preset"
              button-style="solid"
              aria-label="快捷时间范围"
              @update:value="handlePresetSelect"
            >
              <a-radio-button value="24h" :disabled="!canUse24hPreset">近 24 小时</a-radio-button>
              <a-radio-button value="7d">近 7 天</a-radio-button>
              <a-radio-button value="30d" :disabled="!canUse30dPreset">近 30 天</a-radio-button>
              <a-radio-button value="month" :disabled="!canUseMonthPreset">本月</a-radio-button>
            </a-radio-group>

            <a-range-picker
              :value="dateRange"
              class="range-picker"
              format="YYYY-MM-DD"
              value-format="YYYY-MM-DD"
              :placeholder="['开始日期', '结束日期']"
              separator="至"
              allow-clear
              @update:value="handleDateRangeChange"
            />

            <span class="filter-divider" aria-hidden="true" />

            <a-radio-group v-model:value="granularity" aria-label="统计粒度">
              <a-radio-button value="hour" :disabled="!canAllGranularities">时</a-radio-button>
              <a-radio-button value="day">日</a-radio-button>
              <a-radio-button value="week" :disabled="!canAllGranularities">周</a-radio-button>
              <a-radio-button value="month" :disabled="!canAllGranularities">月</a-radio-button>
            </a-radio-group>
          </div>

          <div class="filter-group filter-selects">
            <a-select
              v-model:value="serviceId"
              class="dim-select"
              allow-clear
              show-search
              option-filter-prop="label"
              placeholder="全部模型服务"
              :loading="optionsLoading"
              aria-label="模型服务"
            >
              <a-select-option
                v-for="item in options?.services ?? []"
                :key="item.id"
                :value="item.id"
                :label="item.label"
              >
                {{ item.label }}
              </a-select-option>
            </a-select>

            <a-select
              v-model:value="apiKeyId"
              class="dim-select"
              allow-clear
              show-search
              option-filter-prop="label"
              placeholder="全部 API Key"
              :loading="optionsLoading"
              aria-label="API Key"
            >
              <a-select-option
                v-for="item in options?.apiKeys ?? []"
                :key="item.id"
                :value="item.id"
                :label="item.label"
              >
                {{ item.label }}
              </a-select-option>
            </a-select>

            <a-select
              v-if="options?.canReadAll"
              v-model:value="userId"
              class="dim-select"
              allow-clear
              show-search
              option-filter-prop="label"
              placeholder="全部成员"
              :loading="optionsLoading"
              aria-label="成员"
            >
              <a-select-option
                v-for="item in options.members"
                :key="item.id"
                :value="item.id"
                :label="item.label"
              >
                {{ item.label }}
              </a-select-option>
            </a-select>
          </div>
        </div>

        <!-- 已激活筛选条件标签条 -->
        <div v-if="activeFilterPills.length || hasActiveFilters" class="active-pills-row">
          <span v-if="activeFilterPills.length" class="pills-caption">已应用筛选：</span>
          <a-tag
            v-for="pill in activeFilterPills"
            :key="pill.key"
            color="blue"
            closable
            @close.prevent="clearFilterPill(pill.key)"
          >
            {{ pill.label }}
          </a-tag>
          <a-button
            type="link"
            size="small"
            class="reset-link"
            :disabled="!hasActiveFilters"
            @click="resetFilters"
          >
            重置筛选
          </a-button>
        </div>
      </section>

      <a-alert v-if="error" class="error-alert" type="error" :message="error" show-icon />

      <!-- 3. 4 列高密 KPI 带 -->
      <UsageSummaryCards
        :metrics="report?.total ?? null"
        :previous-metrics="compareEnabled ? (previousReport?.total ?? null) : null"
        :loading="loading"
        @open-quality="openQualityDetail"
      />

      <!-- 4. 轻量租户预算进度条（启用限额且具备完整视图权限时展示） -->
      <UsageBudgetStrip :status="costStatus" :tenant-id="tenantId" />

      <!-- 4.5 智能模型路由效果与参考省费卡片 -->
      <UsageRoutingAnalyticsSection
        :tenant-id="tenantId"
        :from="params.from"
        :to="params.to"
        :user-id="userId"
        :api-key-id="apiKeyId"
        :service-id="serviceId"
        :refresh-tick="routingAnalyticsTick"
      />

      <!-- 5. 8:4 非对称主分析区（左：多指标趋势工作台 / 右：消耗结构分布与一键下钻） -->
      <section class="analytics-grid">
        <UsageTrendChart
          title="用量趋势"
          interactive
          :points="report?.points ?? []"
          :total="report?.total ?? null"
          :granularity="granularity"
          :loading="loading"
          :data-delay-minutes="report?.dataDelayMinutes"
          :previous-points="previousReport?.points ?? []"
          :compare-enabled="compareEnabled"
          :compare-loading="compareLoading"
          :compare-disabled="!canComparePrevious"
          :compare-tooltip="compareDisabledTooltip"
          @update:compare-enabled="compareEnabled = $event"
        />

        <UsageStructureCard
          :items="breakdown?.items ?? []"
          :total="breakdown?.total ?? report?.total ?? null"
          :dimension="dimension"
          :order-by="orderBy"
          :loading="loading"
          :active-filter-id="activeDimensionFilterId"
          :resolve-item-filter-id="resolveItemFilterId"
          :can-drilldown-item="canDrilldownItem"
          @drilldown="handleDrilldown"
        />
      </section>

      <!-- 6. 一体化维度排行与明细工作台 -->
      <UsageBreakdownSection
        v-model:dimension="dimension"
        v-model:order-by="orderBy"
        v-model:limit="limit"
        :items="breakdown?.items ?? []"
        :can-read-all="Boolean(options?.canReadAll)"
        :loading="loading"
        :active-filter-id="activeDimensionFilterId"
        :resolve-item-filter-id="resolveItemFilterId"
        :can-drilldown-item="canDrilldownItem"
        @drilldown="handleDrilldown"
        @detail="openItemDetail"
      />

      <!-- 7. 520px 详情与口径拆解抽屉 -->
      <UsageDetailDrawer
        v-model:open="drawerOpen"
        :mode="drawerMode"
        :item="drawerItem"
        :global-metrics="report?.total ?? null"
        :dimension="dimension"
        :is-item-filtered="isDrawerItemFiltered"
        :can-drilldown="canDrilldownDrawerItem"
        @drilldown="handleDrilldown"
      />
    </template>
  </div>
</template>

<style lang="scss" scoped>
.usage-page {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.header-copy {
  min-width: 0;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.page-title {
  margin: 0;
  color: $color-text-primary;
  font-size: $font-size-title;
  font-weight: 600;
  line-height: 1.3;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: 6px;
  border: 1px solid $color-border;
  background: $color-bg;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: $color-success;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.page-desc {
  margin: 6px 0 0;
  font-size: 13px;
  color: $color-text-secondary;
}

.page-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-tenant-card {
  border: 1px solid $color-border;
  border-radius: $radius-card;
}

.filter-bar {
  padding: 12px 16px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.filter-group {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

.range-picker {
  width: 244px;
}

.filter-divider {
  width: 1px;
  height: 18px;
  background: $color-border;
  margin: 0 2px;
}

.dim-select {
  width: 164px;
}

.active-pills-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed $color-border;
}

.pills-caption {
  font-size: $font-size-caption;
  color: $color-text-tertiary;
}

.reset-link {
  margin-left: auto;
  padding: 0 4px;
  font-size: $font-size-caption;
}

.error-alert {
  border-radius: $radius-button;
}

.analytics-grid {
  display: grid;
  grid-template-columns: minmax(0, 8fr) minmax(320px, 4fr);
  gap: 16px;
  align-items: stretch;
}

.usage-page {
  :deep(.ant-card) {
    border-radius: $radius-card;
  }

  :deep(.ant-btn) {
    border-radius: $radius-button;
  }

  :deep(.ant-select-selector),
  :deep(.ant-picker),
  :deep(.ant-input-affix-wrapper) {
    border-radius: $radius-input;
  }
}

@media (max-width: 1200px) {
  .analytics-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .range-picker,
  .dim-select {
    width: 100%;
  }

  .filter-selects {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-divider {
    display: none;
  }
}

@media (max-width: 576px) {
  .page-header {
    flex-direction: column;
  }

  .filter-selects {
    grid-template-columns: 1fr;
  }
}

.export-menu-item {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 190px;
}
</style>
