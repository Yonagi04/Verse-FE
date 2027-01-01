<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CloseCircleOutlined,
  CrownOutlined,
  FilterOutlined,
  InfoCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue'
import { getLlmRouteAnalytics } from '@/api/llmRouting'
import ProviderLogo from '@/components/ProviderLogo.vue'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import {
  COMPLEXITY_TIER_META,
  ROUTE_STRATEGY_LABELS,
  formatFenStringToYuan,
  formatRatioPercent,
  type LlmRouteAnalyticsRespDTO,
  type RouteAliasStatItem,
} from '@/types/llmRouting'

const props = defineProps<{
  tenantId: string
  from?: string
  to?: string
  userId?: string
  apiKeyId?: string
  serviceId?: string
  refreshTick: number
}>()

const planStore = useTenantPlanStore()

const loading = ref(false)
const data = ref<LlmRouteAnalyticsRespDTO | null>(null)
const loadError = ref('')
const selectedRouteAlias = ref<string | undefined>(undefined)
let seq = 0

/** 校验当前日期范围是否超过路由分析 90 天硬上限（避免尊享版选 91~366d 触发全局报错弹窗） */
const rangeExceeds90Days = computed(() => {
  if (!props.from || !props.to) return false
  const start = new Date(props.from).getTime()
  const end = new Date(props.to).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false
  const spanDays = (end - start) / 86_400_000
  if (spanDays > 90) return true
  const earliest = Date.now() - 90 * 86_400_000 - 86_400_000
  return start < earliest
})

const hasRoutedTraffic = computed(() => (data.value?.summary?.routedRequests ?? 0) > 0)
const aliasDistribution = computed<RouteAliasStatItem[]>(() => data.value?.routeAliasDistribution ?? [])
const savingsNumeric = computed(() => Number(data.value?.savings?.estimatedSavingsFen ?? '0'))

const aliasFilterOptions = computed(() => {
  const opts = aliasDistribution.value.map((item) => ({
    value: item.routeAlias,
    label: item.displayName && item.displayName !== item.routeAlias
      ? `${item.displayName} (${item.routeAlias})`
      : item.routeAlias,
  }))
  if (selectedRouteAlias.value && !opts.some((o) => o.value === selectedRouteAlias.value)) {
    opts.unshift({ value: selectedRouteAlias.value, label: selectedRouteAlias.value })
  }
  return opts
})

async function fetchAnalytics() {
  if (!props.tenantId) {
    data.value = null
    return
  }
  if (rangeExceeds90Days.value) {
    data.value = null
    loadError.value = ''
    loading.value = false
    return
  }
  const ticket = ++seq
  loading.value = true
  loadError.value = ''
  try {
    const resp = await getLlmRouteAnalytics(
      {
        from: props.from,
        to: props.to,
        userId: props.userId,
        apiKeyId: props.apiKeyId,
        serviceId: props.serviceId,
        ...(selectedRouteAlias.value ? { routeAlias: selectedRouteAlias.value } : {}),
      },
      { silentError: true },
    )
    if (ticket !== seq) return
    data.value = resp
  } catch (err) {
    if (ticket !== seq) return
    loadError.value = err instanceof Error ? err.message : '智能路由分析加载失败'
  } finally {
    if (ticket === seq) loading.value = false
  }
}

watch(
  () => props.tenantId,
  () => {
    selectedRouteAlias.value = undefined
  },
)

watch(
  () => [
    props.tenantId,
    props.from,
    props.to,
    props.userId,
    props.apiKeyId,
    props.serviceId,
    selectedRouteAlias.value,
    props.refreshTick,
  ],
  () => {
    void fetchAnalytics()
  },
  { immediate: true },
)

function openUpgrade() {
  planStore.openUpgradeModal('STANDARD')
}

function toggleAliasDrilldown(alias: string) {
  selectedRouteAlias.value = selectedRouteAlias.value === alias ? undefined : alias
}

function clearAliasFilter() {
  selectedRouteAlias.value = undefined
}

function strategyLabel(strategy: string): string {
  return ROUTE_STRATEGY_LABELS[strategy] ?? strategy
}

function complexityMeta(tier: string) {
  return COMPLEXITY_TIER_META[tier] ?? { label: tier, color: 'default' }
}

function aliasStatusTag(status: string): { label: string; color: string } | null {
  switch (status) {
    case 'DEFAULT':
      return { label: '内置', color: 'blue' }
    case 'DISABLED':
      return { label: '已停用', color: 'orange' }
    case 'DELETED':
      return { label: '已删除', color: 'default' }
    default:
      return null
  }
}

function ratioPercentNumber(ratioStr: string): number {
  const n = Number(ratioStr)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(100, Math.round(n * 1000) / 10)
}
</script>

<template>
  <section class="routing-analytics-card" aria-label="智能路由分析">
    <header class="card-header">
      <div class="header-left">
        <span class="title-icon"><ThunderboltOutlined /></span>
        <div>
          <h3 class="card-title">智能路由分析</h3>
          <p class="card-subtitle">仅统计生产 API Key 转发流量（已对齐对账口径），支持按默认组与自定义命名路由组下钻对比</p>
        </div>
      </div>
      <div v-if="data?.entitled && data.summary" class="header-right">
        <a-select
          v-if="aliasFilterOptions.length > 0 || selectedRouteAlias"
          v-model:value="selectedRouteAlias"
          allow-clear
          size="small"
          placeholder="全部路由别名"
          class="alias-filter-select"
          :options="aliasFilterOptions"
        />
        <a-tag color="blue">近 {{ data.windowDays }} 天</a-tag>
        <a-tag v-if="!data.canReadAll" color="default">仅本人数据</a-tag>
      </div>
    </header>

    <div v-if="selectedRouteAlias && data?.entitled" class="drilldown-strip">
      <FilterOutlined class="drilldown-icon" />
      <span>
        当前下钻视角：<strong><code>{{ selectedRouteAlias }}</code></strong>（下方指标、策略、复杂度与命中模型仅统计该路由别名流量）
      </span>
      <a-button type="link" size="small" @click="clearAliasFilter">
        <CloseCircleOutlined /> 查看全部路由别名
      </a-button>
    </div>

    <a-alert
      v-if="rangeExceeds90Days"
      type="info"
      show-icon
      message="智能路由分析最多支持近 90 天时间窗"
      description="当前筛选区间已超出 90 天，请缩短日期范围（如近 7 天或近 30 天）以查看路由占比、复杂度分布与参考省费。"
    />

    <a-alert
      v-else-if="loadError"
      type="warning"
      show-icon
      :message="loadError"
    />

    <a-skeleton v-else-if="loading && !data" active :paragraph="{ rows: 4 }" />

    <div v-else-if="data && !data.entitled" class="upgrade-strip">
      <CrownOutlined class="upgrade-icon" />
      <div class="upgrade-text">
        <strong>升级至标准版或尊享版即可启用智能模型路由与省费分析</strong>
        <span>自动按请求难度、模型能力、分时价格与实时延迟动态选型，量化每一次 <code>model="auto"</code> 与自定义路由组的成本优化。</span>
      </div>
      <a-button type="primary" size="small" @click="openUpgrade">升级方案</a-button>
    </div>

    <a-spin v-else-if="data?.entitled" :spinning="loading">
      <div class="kpi-grid">
        <div class="kpi-item">
          <div class="kpi-label">{{ selectedRouteAlias ? '该别名占 API 流量比' : '智能路由占比' }}</div>
          <div class="kpi-value tabular">{{ formatRatioPercent(data.summary?.autoRatio) }}</div>
          <div class="kpi-meta tabular">
            {{ (data.summary?.routedRequests ?? 0).toLocaleString() }} / {{ (data.summary?.totalApiRequests ?? 0).toLocaleString() }} 次 API 请求
          </div>
        </div>

        <div class="kpi-item">
          <div class="kpi-label">
            <span>参考旗舰预估省费</span>
            <a-tooltip v-if="data.savings?.methodologyNote" :title="data.savings.methodologyNote">
              <InfoCircleOutlined class="help-icon" />
            </a-tooltip>
          </div>
          <template v-if="data.savings?.available">
            <div
              class="kpi-value tabular"
              :class="{ positive: savingsNumeric > 0, negative: savingsNumeric < 0 }"
            >
              {{ formatFenStringToYuan(data.savings.estimatedSavingsFen) }}
              <span class="kpi-badge">{{ formatRatioPercent(data.savings.savingsRate) }}</span>
            </div>
            <div class="kpi-meta">
              对比基准：{{ data.savings.baselineModelAlias }}（BASE 价）
            </div>
          </template>
          <template v-else>
            <div class="kpi-value muted">--</div>
            <div class="kpi-meta">
              {{ data.savings?.unavailableReason === 'NO_PRICED_BASELINE'
                ? '为模型配置人民币 Token 计费后自动测算'
                : '窗口内暂无已计费 Token 路由调用' }}
            </div>
          </template>
        </div>

        <div class="kpi-item">
          <div class="kpi-label">路由实付费用</div>
          <div class="kpi-value tabular">{{ formatFenStringToYuan(data.summary?.routedActualCostFen) }}</div>
          <div class="kpi-meta tabular">
            已计费 {{ (data.summary?.pricedRoutedRequests ?? 0).toLocaleString() }} 次
            <template v-if="(data.summary?.unpricedRoutedRequests ?? 0) > 0">
              · 未定价 {{ data.summary?.unpricedRoutedRequests }} 次
            </template>
          </div>
        </div>

        <div class="kpi-item">
          <div class="kpi-label">
            <span>平均路由决策耗时</span>
            <a-tooltip
              v-if="data.auditMetrics?.auditWindowClipped"
              :title="`受当前方案审计保留期（${data.auditMetrics.auditRetentionDays} 天）限制，复杂度与耗时仅统计保留期内已落库审计样本。`"
            >
              <InfoCircleOutlined class="help-icon" />
            </a-tooltip>
          </div>
          <div class="kpi-value tabular">
            {{ data.auditMetrics?.avgRouteLatencyMs != null ? `${data.auditMetrics.avgRouteLatencyMs} ms` : '--' }}
          </div>
          <div class="kpi-meta">
            <template v-if="!data.auditMetrics?.auditEnabled && (data.auditMetrics?.auditSampleCount ?? 0) === 0">
              开启调用审计后采集复杂度与耗时
            </template>
            <template v-else>
              审计样本 {{ (data.auditMetrics?.auditSampleCount ?? 0).toLocaleString() }} 条
              <template v-if="data.auditMetrics?.maxRouteLatencyMs != null">
                · 峰值 {{ data.auditMetrics.maxRouteLatencyMs }} ms
              </template>
            </template>
          </div>
        </div>
      </div>

      <div v-if="aliasDistribution.length > 0" class="alias-panel">
        <div class="alias-panel-head">
          <h4 class="panel-title">各路由组 / 别名调用分布与省费（点击任意行下钻）</h4>
          <span class="alias-panel-hint">共 {{ aliasDistribution.length }} 个活跃别名</span>
        </div>
        <div class="alias-table">
          <div class="alias-table-head">
            <span>路由组 / 别名</span>
            <span class="num">调用次数</span>
            <span class="num">占路由比</span>
            <span class="num">总 Token</span>
            <span class="num">实付费用</span>
            <span class="num">预估省费</span>
          </div>
          <button
            v-for="item in aliasDistribution"
            :key="item.routeAlias"
            type="button"
            class="alias-table-row"
            :class="{ selected: selectedRouteAlias === item.routeAlias }"
            @click="toggleAliasDrilldown(item.routeAlias)"
          >
            <span class="alias-identity">
              <strong class="alias-display">{{ item.displayName }}</strong>
              <code class="alias-code">{{ item.routeAlias }}</code>
              <a-tag
                v-if="aliasStatusTag(item.groupStatus)"
                :color="aliasStatusTag(item.groupStatus)!.color"
                class="mini-tag"
              >
                {{ aliasStatusTag(item.groupStatus)!.label }}
              </a-tag>
            </span>
            <span class="num tabular">{{ item.requestCount.toLocaleString() }}</span>
            <span class="num tabular">{{ formatRatioPercent(item.ratio) }}</span>
            <span class="num tabular">{{ item.totalTokens.toLocaleString() }}</span>
            <span class="num tabular">{{ formatFenStringToYuan(item.actualCostFen) }}</span>
            <span
              class="num tabular savings-cell"
              :class="{
                positive: item.estimatedSavingsFen != null && Number(item.estimatedSavingsFen) > 0,
                negative: item.estimatedSavingsFen != null && Number(item.estimatedSavingsFen) < 0,
              }"
            >
              <template v-if="item.estimatedSavingsFen != null">
                {{ formatFenStringToYuan(item.estimatedSavingsFen) }}
                <small v-if="item.savingsRate != null">({{ formatRatioPercent(item.savingsRate) }})</small>
              </template>
              <template v-else>--</template>
            </span>
          </button>
        </div>
      </div>

      <a-empty
        v-if="!hasRoutedTraffic"
        class="empty-traffic"
        :description="selectedRouteAlias
          ? `当前时间窗内暂无使用「${selectedRouteAlias}」的 API 调用`
          : '当前时间窗内暂无使用智能路由的 API 调用'"
      />

      <div v-else class="detail-grid">
        <div class="detail-panel">
          <h4 class="panel-title">策略与复杂度分布</h4>

          <div v-if="data.strategyDistribution.length" class="dist-section">
            <div class="dist-label">生效优化策略</div>
            <div v-for="item in data.strategyDistribution" :key="item.strategy" class="dist-row">
              <div class="dist-row-head">
                <span>{{ strategyLabel(item.strategy) }}</span>
                <span class="tabular">
                  {{ item.requestCount.toLocaleString() }} 次（{{ formatRatioPercent(item.ratio) }}）· {{ formatFenStringToYuan(item.actualCostFen) }}
                </span>
              </div>
              <a-progress
                :percent="ratioPercentNumber(item.ratio)"
                :show-info="false"
                size="small"
                stroke-color="#1677ff"
              />
            </div>
          </div>

          <div v-if="(data.auditMetrics?.complexityDistribution?.length ?? 0) > 0" class="dist-section">
            <div class="dist-label">
              请求复杂度分布
              <span v-if="data.auditMetrics?.auditWindowClipped" class="clipped-note">
                （近 {{ data.auditMetrics.auditRetentionDays }} 天审计）
              </span>
            </div>
            <div
              v-for="item in data.auditMetrics?.complexityDistribution ?? []"
              :key="item.complexityTier"
              class="dist-row"
            >
              <div class="dist-row-head">
                <a-tag :color="complexityMeta(item.complexityTier).color" class="tier-tag">
                  {{ complexityMeta(item.complexityTier).label }}
                </a-tag>
                <span class="tabular">
                  {{ item.requestCount.toLocaleString() }} 次（{{ formatRatioPercent(item.ratio) }}）
                </span>
              </div>
              <a-progress
                :percent="ratioPercentNumber(item.ratio)"
                :show-info="false"
                size="small"
              />
            </div>
          </div>
        </div>

        <div class="detail-panel">
          <h4 class="panel-title">实际命中模型排行</h4>
          <div class="model-table">
            <div class="model-table-head">
              <span>实际命中模型</span>
              <span class="num">调用次数</span>
              <span class="num">占比</span>
              <span class="num">实付费用</span>
            </div>
            <div v-for="m in data.routedModels.slice(0, 10)" :key="m.serviceId" class="model-table-row">
              <span class="model-cell">
                <ProviderLogo v-if="m.provider" :slug="m.provider" :size="18" />
                <strong class="model-name">{{ m.modelAlias }}</strong>
              </span>
              <span class="num tabular">{{ m.requestCount.toLocaleString() }}</span>
              <span class="num tabular">{{ formatRatioPercent(m.ratio) }}</span>
              <span class="num tabular">{{ formatFenStringToYuan(m.actualCostFen) }}</span>
            </div>
          </div>
        </div>
      </div>
    </a-spin>
  </section>
</template>

<style lang="scss" scoped>
.routing-analytics-card {
  background: $color-bg;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: rgba(22, 119, 255, 0.1);
  color: $color-primary;
  font-size: 16px;
}

.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: $color-text-primary;
}

.card-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: $color-text-secondary;
}

.header-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.alias-filter-select {
  width: 210px;
}

.drilldown-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: $radius-input;
  border: 1px solid theme-alpha('link', 0.3);
  background: theme-alpha('link', 0.05);
  font-size: 12px;
  color: $color-text-primary;

  .drilldown-icon {
    color: $color-primary;
  }

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg;
    color: $color-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.upgrade-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: $radius-input;
  background: $color-bg-secondary;
  border: 1px dashed $color-border;

  .upgrade-icon {
    font-size: 20px;
    color: #faad14;
  }

  .upgrade-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;

    strong {
      font-size: 13px;
      color: $color-text-primary;
    }

    span {
      font-size: 12px;
      color: $color-text-secondary;
    }
  }
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 960px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.kpi-item {
  background: $color-bg-secondary;
  border-radius: $radius-input;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-label {
  font-size: 12px;
  color: $color-text-secondary;
  display: flex;
  align-items: center;
  gap: 4px;

  .help-icon {
    cursor: help;
    color: $color-text-secondary;
  }
}

.kpi-value {
  font-size: 20px;
  font-weight: 600;
  color: $color-text-primary;
  display: flex;
  align-items: baseline;
  gap: 6px;

  &.positive {
    color: #16a34a;
  }

  &.negative {
    color: #d97706;
  }

  &.muted {
    color: $color-text-secondary;
  }
}

.kpi-badge {
  font-size: 12px;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(22, 163, 74, 0.1);
}

.kpi-meta {
  font-size: 12px;
  color: $color-text-secondary;
}

.alias-panel {
  margin-top: 16px;
  border: 1px solid $color-border;
  border-radius: $radius-input;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.alias-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.alias-panel-hint {
  font-size: 12px;
  color: $color-text-secondary;
}

.alias-table {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-x: auto;
}

.alias-table-head,
.alias-table-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.8fr) 82px 72px 96px 92px 132px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.alias-table-head {
  color: $color-text-secondary;
  padding: 0 8px 6px;
  border-bottom: 1px solid $color-border;
}

.alias-table-row {
  width: 100%;
  border: 1px solid transparent;
  border-radius: $radius-button;
  background: transparent;
  padding: 7px 8px;
  cursor: pointer;
  text-align: left;
  color: $color-text-primary;
  transition: background 0.15s ease, border-color 0.15s ease;

  &:hover {
    background: $color-bg-secondary;
  }

  &.selected {
    border-color: $color-primary;
    background: theme-alpha('link', 0.06);
  }
}

.alias-identity {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: wrap;
}

.alias-display {
  font-weight: 500;
  color: $color-text-primary;
}

.alias-code {
  padding: 1px 5px;
  border-radius: 4px;
  background: $color-bg-secondary;
  color: $color-primary;
  font-size: 11px;
  font-family: 'SF Mono', Consolas, 'Courier New', monospace;
}

.mini-tag {
  margin: 0;
  font-size: 11px;
  line-height: 16px;
}

.savings-cell {
  font-weight: 500;

  &.positive {
    color: #16a34a;
  }

  &.negative {
    color: #d97706;
  }

  small {
    margin-left: 3px;
    font-weight: 400;
    opacity: 0.85;
  }
}

.empty-traffic {
  margin: 12px 0 4px;
}

.detail-grid {
  margin-top: 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
}

.detail-panel {
  border: 1px solid $color-border;
  border-radius: $radius-input;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: $color-text-primary;
}

.dist-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dist-label {
  font-size: 12px;
  font-weight: 500;
  color: $color-text-secondary;

  .clipped-note {
    font-weight: 400;
  }
}

.dist-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: $color-text-primary;
  gap: 8px;
}

.tier-tag {
  margin: 0;
  font-size: 11px;
}

.model-table {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.model-table-head,
.model-table-row {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) 78px 66px 86px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.model-table-head {
  color: $color-text-secondary;
  padding-bottom: 6px;
  border-bottom: 1px solid $color-border;
}

.model-table-row {
  padding: 6px 0;
  border-bottom: 1px dashed rgba(0, 0, 0, 0.06);

  &:last-child {
    border-bottom: 0;
  }
}

.model-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.model-name {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.num {
  text-align: right;
}

.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
