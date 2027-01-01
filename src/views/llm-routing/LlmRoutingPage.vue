<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import {
  BranchesOutlined,
  CrownOutlined,
  EditOutlined,
  ExperimentOutlined,
  LineChartOutlined,
  PlusOutlined,
  ReloadOutlined,
  SlidersOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import {
  createLlmRouteGroup,
  deleteLlmRouteGroup,
  getLlmRoutePolicy,
  listLlmRouteGroups,
  updateLlmRouteGroup,
  updateLlmRoutePolicy,
  updateLlmServiceRouteProfile,
} from '@/api/llmRouting'
import { listLlmServiceTags } from '@/api/llmService'
import type { TagInfo } from '@/types/llmService'
import ProviderLogo from '@/components/ProviderLogo.vue'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from '@/utils/constants'
import LlmModelRouteProfileModal from '@/views/llm-service/components/LlmModelRouteProfileModal.vue'
import LlmRouteShadowReportPanel from '@/views/llm-service/components/LlmRouteShadowReportPanel.vue'
import LlmRouteSimulatePanel from '@/views/llm-service/components/LlmRouteSimulatePanel.vue'
import CustomRouteGroupPanel from './components/CustomRouteGroupPanel.vue'
import DefaultRoutePolicyPanel from './components/DefaultRoutePolicyPanel.vue'
import {
  CAPABILITY_TIER_LABELS,
  PLAN_ROUTE_GROUP_LIMIT_EXCEEDED_CODE,
  PROFILE_SOURCE_META,
  ROUTING_GROUP_ALIAS_DUPLICATED_CODE,
  ROUTING_POLICY_VERSION_CONFLICT_CODE,
  type LlmRouteGroupCreateReqDTO,
  type LlmRouteGroupItemRespDTO,
  type LlmRouteGroupListRespDTO,
  type LlmRouteGroupUpdateReqDTO,
  type LlmRoutePolicyRespDTO,
  type LlmRoutePolicyUpdateReqDTO,
  type ModelRouteProfileItem,
} from '@/types/llmRouting'

const router = useRouter()
const tenantStore = useTenantStore()
const planStore = useTenantPlanStore()

const tenantId = computed(() => tenantStore.currentTenantId)
const selectedRole = computed(() => tenantStore.currentRole)
const authorities = computed<Permission[]>(() =>
  selectedRole.value ? ROLE_PERMISSIONS[selectedRole.value] ?? [] : [],
)
const canManage = computed(() => authorities.value.includes(PERMISSIONS.TENANT_LLM_UPDATE))

const activeTab = ref<'groups' | 'models' | 'simulate' | 'shadow'>('groups')
const loading = ref(false)
const loadError = ref('')
const policy = ref<LlmRoutePolicyRespDTO | null>(null)
const groupList = ref<LlmRouteGroupListRespDTO | null>(null)
const tagDictionary = ref<TagInfo[]>([])

const selectedMode = ref<'default' | 'group' | 'create'>('default')
const selectedPolicyId = ref<string | null>(null)

const savingMaster = ref(false)
const savingDefault = ref(false)
const defaultSaveError = ref('')
const savingGroup = ref(false)
const deletingGroup = ref(false)
const groupSaveError = ref('')
const togglingServiceId = ref<string | null>(null)

const editingProfileModel = ref<ModelRouteProfileItem | null>(null)
const profileModalOpen = ref(false)

let contextEpoch = 0
let loadSequence = 0
let redirectedTenantId: string | null = null

function isCurrentTenantKnownFree(activeTenantId: string): boolean {
  const tenant = tenantStore.currentTenant
  if (tenant?.type === 'PERSONAL') return true
  if (planStore.plan?.tenantId === activeTenantId) {
    return planStore.entitlement?.smartRoutingEnabled !== true
      && planStore.currentTier === 'FREE'
  }
  return tenant?.planTier === 'FREE'
}

function redirectFreeTenantToDashboard(activeTenantId: string) {
  if (redirectedTenantId === activeTenantId) return
  redirectedTenantId = activeTenantId
  policy.value = null
  groupList.value = null
  message.warning('当前免费版租户无权限访问智能路由，已为您返回主页')
  void router.replace('/dashboard')
}

const canEdit = computed(() => Boolean(policy.value?.entitled && canManage.value))
const models = computed<ModelRouteProfileItem[]>(() => policy.value?.models ?? [])
const participatingCount = computed(() => models.value.filter((m) => m.participateInAuto).length)
const groups = computed<LlmRouteGroupItemRespDTO[]>(() => groupList.value?.groups ?? [])
const usedGroupCount = computed(() => groupList.value?.usedCount ?? groups.value.length)
const maxGroupCount = computed(() => groupList.value?.maxCount ?? 0)
const isAtGroupLimit = computed(() => maxGroupCount.value > 0 && usedGroupCount.value >= maxGroupCount.value)

const selectedGroup = computed<LlmRouteGroupItemRespDTO | null>(() => {
  if (selectedMode.value !== 'group' || !selectedPolicyId.value) return null
  return groups.value.find((g) => g.policyId === selectedPolicyId.value) ?? null
})

async function reloadAll(preserveSelection = true, preserveErrors = false) {
  if (!tenantId.value) {
    policy.value = null
    groupList.value = null
    return
  }
  const epoch = contextEpoch
  const seq = ++loadSequence
  loading.value = true
  loadError.value = ''
  if (!preserveErrors) {
    defaultSaveError.value = ''
    groupSaveError.value = ''
  }
  try {
    const [policyResp, groupsResp] = await Promise.all([
      getLlmRoutePolicy(),
      listLlmRouteGroups(),
    ])
    if (epoch !== contextEpoch || seq !== loadSequence) return
    if (!policyResp.entitled) {
      redirectFreeTenantToDashboard(tenantId.value)
      return
    }
    policy.value = policyResp
    groupList.value = groupsResp
    if (!preserveSelection) {
      selectedMode.value = 'default'
      selectedPolicyId.value = null
    } else if (selectedMode.value === 'group') {
      const stillExists = groupsResp.groups.some((g) => g.policyId === selectedPolicyId.value)
      if (!stillExists) {
        selectedMode.value = 'default'
        selectedPolicyId.value = null
      }
    }
  } catch {
    if (epoch === contextEpoch && seq === loadSequence) {
      loadError.value = '智能路由配置暂不可获取，请点击重试。'
    }
  } finally {
    if (epoch === contextEpoch && seq === loadSequence) loading.value = false
  }
}

watch(
  () => [
    tenantId.value,
    planStore.planRevision,
    tenantStore.currentTenant?.planTier,
    tenantStore.currentTenant?.type,
    planStore.plan?.tenantId,
    planStore.entitlement?.smartRoutingEnabled,
    planStore.currentTier,
  ] as const,
  ([nextTenant], prev) => {
    const tenantChanged = prev && nextTenant !== prev[0]
    if (tenantChanged) {
      redirectedTenantId = null
    }
    contextEpoch++
    loadSequence++
    loading.value = false
    savingMaster.value = false
    savingDefault.value = false
    savingGroup.value = false
    deletingGroup.value = false
    togglingServiceId.value = null
    profileModalOpen.value = false
    editingProfileModel.value = null
    if (!nextTenant) {
      policy.value = null
      groupList.value = null
      return
    }
    if (isCurrentTenantKnownFree(nextTenant)) {
      redirectFreeTenantToDashboard(nextTenant)
      return
    }
    void reloadAll(!tenantChanged)
  },
  { immediate: true },
)

const tagNameMap = computed(() => {
  const map = new Map<string, string>()
  for (const tag of tagDictionary.value) {
    map.set(tag.code, tag.displayName)
  }
  return map
})

function tagDisplayName(code: string): string {
  return tagNameMap.value.get(code) ?? code
}

onMounted(() => {
  void listLlmServiceTags()
    .then((list) => {
      tagDictionary.value = list
    })
    .catch(() => {
      // 标签字典加载失败时安全回退显示原始编码
    })
})

onBeforeUnmount(() => {
  contextEpoch++
  loadSequence++
})

function selectDefaultGroup() {
  defaultSaveError.value = ''
  groupSaveError.value = ''
  selectedMode.value = 'default'
  selectedPolicyId.value = null
}

function selectCustomGroup(group: LlmRouteGroupItemRespDTO) {
  defaultSaveError.value = ''
  groupSaveError.value = ''
  selectedMode.value = 'group'
  selectedPolicyId.value = group.policyId
}

function startCreateGroup() {
  if (!policy.value?.entitled) {
    openUpgrade('STANDARD')
    return
  }
  if (!canEdit.value) return
  if (isAtGroupLimit.value) {
    if (planStore.currentTier === 'STANDARD') {
      Modal.confirm({
        title: `已达标准版自定义路由组上限（${usedGroupCount.value}/${maxGroupCount.value}）`,
        content: '标准版最多支持创建 5 个自定义命名路由组，升级至尊享版可扩展至 20 个。',
        okText: '升级至尊享版',
        cancelText: '取消',
        onOk: () => openUpgrade('PREMIUM'),
      })
    } else {
      message.warning(`当前方案最多支持 ${maxGroupCount.value} 个自定义命名路由组`)
    }
    return
  }
  groupSaveError.value = ''
  selectedMode.value = 'create'
  selectedPolicyId.value = null
}

function cancelCreateGroup() {
  groupSaveError.value = ''
  selectedMode.value = 'default'
  selectedPolicyId.value = null
}

async function persistMasterSwitch(nextEnabled: boolean) {
  if (!policy.value || !canEdit.value || savingMaster.value) return
  const current = policy.value
  const epoch = contextEpoch
  savingMaster.value = true
  try {
    const updated = await updateLlmRoutePolicy({
      enabled: nextEnabled,
      defaultGroupEnabled: current.defaultGroupEnabled ?? true,
      defaultStrategy: current.defaultStrategy,
      minQualityTier: current.minQualityTier ?? null,
      weightCapability: current.weightCapability,
      weightCost: current.weightCost,
      weightLatency: current.weightLatency,
      weightAvailability: current.weightAvailability,
      sessionStickinessEnabled: current.sessionStickinessEnabled,
      stickinessTtlSeconds: current.stickinessTtlSeconds,
      maxFailoverAttempts: current.maxFailoverAttempts,
      unpricedModelPolicy: current.unpricedModelPolicy,
      shadowModeEnabled: current.shadowModeEnabled,
      expectedVersion: current.version,
    })
    if (epoch !== contextEpoch) return
    policy.value = updated
    if (groupList.value) {
      groupList.value = { ...groupList.value, routingMasterEnabled: updated.enabled }
    }
    message.success(
      nextEnabled
        ? '已开启租户智能路由总开关，各已启用路由组已恢复服务'
        : '已关闭租户智能路由总开关，默认 auto 与所有自定义路由组均已停用',
    )
  } catch (err) {
    if (epoch !== contextEpoch) return
    const code = (err as { code?: string })?.code
    if (code === ROUTING_POLICY_VERSION_CONFLICT_CODE) {
      message.warning('策略已被其他管理员更新，正在刷新最新配置')
      void reloadAll(true)
    }
  } finally {
    if (epoch === contextEpoch) savingMaster.value = false
  }
}

function handleToggleMasterSwitch(checked: boolean | string | number) {
  if (!policy.value || !canEdit.value || savingMaster.value) return
  const nextVal = Boolean(checked)
  if (!nextVal) {
    const activeCustomCount = groups.value.filter((g) => g.enabled).length
    Modal.confirm({
      title: '确认关闭租户智能路由总开关？',
      content: activeCustomCount > 0
        ? `关闭后，默认 auto 组以及全部 ${activeCustomCount} 个已启用的自定义命名路由组都将立即停止服务（调用将返回不可用错误）。若仅想关闭默认 auto 组而保留自定义组，请在左侧选择「默认路由组 auto」单独关闭。`
        : '关闭后，默认 auto 组及后续创建的自定义命名路由组都将不可用，调用将返回智能路由未开启错误。',
      okText: '确认关闭总开关',
      okType: 'danger',
      cancelText: '取消',
      onOk: () => persistMasterSwitch(false),
    })
    return
  }
  void persistMasterSwitch(true)
}

async function handleSaveDefaultPolicy(payload: LlmRoutePolicyUpdateReqDTO) {
  if (!policy.value || !canEdit.value || savingDefault.value) return
  const epoch = contextEpoch
  savingDefault.value = true
  defaultSaveError.value = ''
  try {
    const updated = await updateLlmRoutePolicy(payload)
    if (epoch !== contextEpoch) return
    policy.value = updated
    message.success('默认 auto 路由组策略已保存并生效')
  } catch (err) {
    if (epoch !== contextEpoch) return
    const code = (err as { code?: string })?.code
    if (code === ROUTING_POLICY_VERSION_CONFLICT_CODE) {
      defaultSaveError.value = '策略已被其他管理员更新，已自动为您加载最新配置，请确认后再次保存。'
      void reloadAll(true, true)
    } else {
      defaultSaveError.value = '默认组策略保存失败，草稿已保留，请检查输入后重试。'
    }
  } finally {
    if (epoch === contextEpoch) savingDefault.value = false
  }
}

async function handleCreateGroup(payload: LlmRouteGroupCreateReqDTO) {
  if (!canEdit.value || savingGroup.value) return
  const epoch = contextEpoch
  savingGroup.value = true
  groupSaveError.value = ''
  try {
    const created = await createLlmRouteGroup(payload)
    if (epoch !== contextEpoch) return
    message.success(`已创建自定义路由组「${created.displayName}」（${created.routeAlias}）`)
    selectedMode.value = 'group'
    selectedPolicyId.value = created.policyId
    await reloadAll(true)
  } catch (err) {
    if (epoch !== contextEpoch) return
    const code = (err as { code?: string })?.code
    if (code === ROUTING_GROUP_ALIAS_DUPLICATED_CODE) {
      groupSaveError.value = '该路由别名在当前租户下已存在，请更换其他标识。'
    } else if (code === PLAN_ROUTE_GROUP_LIMIT_EXCEEDED_CODE) {
      groupSaveError.value = '已达到当前套餐自定义路由组数量上限，请升级方案或删减存量组后重试。'
    } else {
      groupSaveError.value = '创建自定义路由组失败，请检查表单输入后重试。'
    }
  } finally {
    if (epoch === contextEpoch) savingGroup.value = false
  }
}

async function handleUpdateGroup(policyId: string, payload: LlmRouteGroupUpdateReqDTO) {
  if (!canEdit.value || savingGroup.value) return
  const epoch = contextEpoch
  savingGroup.value = true
  groupSaveError.value = ''
  try {
    const updated = await updateLlmRouteGroup(policyId, payload)
    if (epoch !== contextEpoch) return
    message.success(`已保存路由组「${updated.displayName}」`)
    await reloadAll(true)
  } catch (err) {
    if (epoch !== contextEpoch) return
    const code = (err as { code?: string })?.code
    if (code === ROUTING_POLICY_VERSION_CONFLICT_CODE) {
      groupSaveError.value = '该路由组已被其他管理员更新，已自动加载最新配置，请核对后再次保存。'
      void reloadAll(true, true)
    } else {
      groupSaveError.value = '保存路由组修改失败，草稿已保留，请重试。'
    }
  } finally {
    if (epoch === contextEpoch) savingGroup.value = false
  }
}

async function handleDeleteGroup(policyId: string) {
  if (!canEdit.value || deletingGroup.value) return
  const epoch = contextEpoch
  deletingGroup.value = true
  groupSaveError.value = ''
  try {
    await deleteLlmRouteGroup(policyId)
    if (epoch !== contextEpoch) return
    message.success('自定义路由组已删除')
    selectedMode.value = 'default'
    selectedPolicyId.value = null
    await reloadAll(true)
  } catch {
    // handled by interceptor
  } finally {
    if (epoch === contextEpoch) deletingGroup.value = false
  }
}

async function handleToggleParticipate(model: ModelRouteProfileItem, checked: boolean | string | number) {
  if (!canEdit.value || togglingServiceId.value) return
  const nextVal = Boolean(checked)
  const epoch = contextEpoch
  togglingServiceId.value = model.serviceId
  try {
    await updateLlmServiceRouteProfile(model.serviceId, {
      participateInAuto: nextVal,
      capabilityTier: model.overrideTier,
      generalScore: model.overrideGeneralScore,
      reasoningScore: model.overrideReasoningScore,
      codingScore: model.overrideCodingScore,
      priorityBoost: model.priorityBoost,
    })
    if (epoch !== contextEpoch) return
    model.participateInAuto = nextVal
    message.success(
      nextVal
        ? `「${model.name}」已加入默认 auto 候选池`
        : `「${model.name}」已退出默认 auto 候选池（自定义路由组不受影响）`,
    )
  } catch {
    // handled by interceptor
  } finally {
    if (epoch === contextEpoch) togglingServiceId.value = null
  }
}

function openProfileModal(model: ModelRouteProfileItem) {
  editingProfileModel.value = model
  profileModalOpen.value = true
}

function handleProfileSaved() {
  void reloadAll(true)
}

function openUpgrade(tier: 'STANDARD' | 'PREMIUM' = 'STANDARD') {
  planStore.openUpgradeModal(tier)
}

function sourceMeta(source: string) {
  return PROFILE_SOURCE_META[source] ?? { label: source, color: 'default' }
}
</script>

<template>
  <div class="llm-routing-page">
    <div class="page-eyebrow">Smart Routing</div>
    <header class="page-header">
      <div>
        <h2 class="page-title">智能路由</h2>
        <p class="page-desc">
          管理默认 <code>auto</code> 策略池与自定义命名路由组，按业务线实现分池选路与能力画像治理
        </p>
      </div>
      <div class="page-actions">
        <div v-if="policy && policy.entitled" class="master-switch-control" :class="{ off: !policy.enabled }">
          <span class="master-dot" aria-hidden="true" />
          <span class="master-label">智能路由总开关</span>
          <a-switch
            :checked="policy.enabled"
            size="small"
            :disabled="!canEdit || loading"
            :loading="savingMaster"
            @change="handleToggleMasterSwitch"
          />
        </div>
        <a-button :loading="loading" :disabled="!tenantId" @click="reloadAll(true)">
          <ReloadOutlined /> 刷新
        </a-button>
      </div>
    </header>

    <a-card v-if="!tenantId" :bordered="false">
      <a-empty description="你还没有加入任何租户">
        <router-link to="/tenants" custom v-slot="{ href, navigate }">
          <a-button type="primary" :href="href" @click="navigate">前往租户管理</a-button>
        </router-link>
      </a-empty>
    </a-card>

    <section v-else class="routing-shell" :aria-busy="loading">
      <div class="banners-stack">
        <div v-if="policy && !policy.entitled" class="upgrade-banner">
          <CrownOutlined class="upgrade-icon" />
          <div class="upgrade-copy">
            <strong>当前为免费版方案，暂未开放智能模型路由与自定义命名路由组</strong>
            <p>
              升级至标准版可启用智能路由与最多 5 个自定义命名路由组（尊享版支持 20 个），实现多业务线分池选路、画像覆写、模拟调试与影子对比。
            </p>
          </div>
          <a-button type="primary" size="small" @click="openUpgrade('STANDARD')">升级至标准版</a-button>
        </div>

        <a-alert
          v-if="policy && !policy.globalEnabled"
          type="warning"
          show-icon
          message="平台级智能路由总开关当前已关闭"
          description="总开关关闭期间，model=&quot;auto&quot; 及所有自定义命名路由组实时请求将被拒绝；控制面配置仍可预先调整保存。"
        />

        <a-alert
          v-if="policy && policy.entitled && !policy.enabled"
          type="warning"
          show-icon
          message="租户智能路由总开关已关闭"
          description="总开关关闭期间，默认 auto 组与全部自定义命名路由组均停止服务且不在 /models 与 PlayGround 中透出；重新开启总开关后，各路由组将自动恢复其自身启停状态。"
        />

        <a-alert
          v-if="policy && policy.entitled && !canManage"
          type="info"
          show-icon
          message="当前为只读视图"
          description="普通成员可浏览路由组配置、模型画像、影子报表并执行模拟调试；增删改路由组与策略需要租户管理员权限。"
        />

        <a-alert v-if="loadError" type="warning" show-icon :message="loadError">
          <template #action>
            <a-button size="small" :loading="loading" @click="reloadAll(true)">
              <ReloadOutlined /> 重试
            </a-button>
          </template>
        </a-alert>
      </div>

      <a-skeleton v-if="loading && !policy" active :paragraph="{ rows: 10 }" class="loading-skeleton" />

      <a-tabs v-else-if="policy" v-model:activeKey="activeTab" class="routing-tabs">
        <a-tab-pane key="groups">
          <template #tab>
            <BranchesOutlined /> 路由组与策略（{{ 1 + groups.length }}）
          </template>

          <div class="master-detail">
            <aside class="group-sidebar" aria-label="路由组列表">
              <div class="sidebar-section-label">系统默认组</div>
              <button
                type="button"
                class="group-item"
                :class="{ active: selectedMode === 'default' }"
                @click="selectDefaultGroup"
              >
                <div class="group-item-top">
                  <strong>默认路由组</strong>
                  <a-tag v-if="!policy.enabled" color="default" class="mini-tag">总开关关闭</a-tag>
                  <a-tag v-else-if="policy.defaultGroupEnabled !== false" color="green" class="mini-tag">已启用</a-tag>
                  <a-tag v-else color="orange" class="mini-tag">已停用</a-tag>
                </div>
                <div class="group-item-alias">
                  <code>auto</code>
                  <span class="group-item-meta">参与模型 {{ participatingCount }}/{{ models.length }}</span>
                </div>
              </button>

              <div class="sidebar-custom-head">
                <div class="sidebar-section-label">
                  自定义命名路由组
                  <span v-if="policy.entitled" class="quota-pill">
                    {{ usedGroupCount }} / {{ maxGroupCount }}
                  </span>
                </div>
                <a-button
                  v-if="canManage"
                  type="primary"
                  size="small"
                  :disabled="!policy.entitled"
                  @click="startCreateGroup"
                >
                  <PlusOutlined /> 新建
                </a-button>
              </div>

              <div v-if="groups.length === 0" class="empty-groups-box">
                <span class="empty-groups-title">暂无自定义路由组</span>
                <span class="empty-groups-hint">按业务线隔离模型池，如 <code>auto:coding</code></span>
              </div>

              <div v-else class="custom-group-list">
                <button
                  v-for="g in groups"
                  :key="g.policyId"
                  type="button"
                  class="group-item"
                  :class="{ active: selectedMode === 'group' && selectedPolicyId === g.policyId }"
                  @click="selectCustomGroup(g)"
                >
                  <div class="group-item-top">
                    <strong class="group-name-ellipsis">{{ g.displayName }}</strong>
                    <a-tag v-if="!policy.enabled" color="default" class="mini-tag">暂停</a-tag>
                    <a-tag v-else-if="g.enabled" color="green" class="mini-tag">启用</a-tag>
                    <a-tag v-else color="orange" class="mini-tag">停用</a-tag>
                  </div>
                  <div class="group-item-alias">
                    <code>{{ g.routeAlias }}</code>
                    <span class="group-item-meta">{{ g.activeModelCount }} 个有效模型</span>
                  </div>
                  <div v-if="g.invalidModelCount > 0" class="group-item-warn">
                    <WarningOutlined /> 含 {{ g.invalidModelCount }} 个失效模型
                  </div>
                </button>
              </div>
            </aside>

            <main class="group-detail">
              <DefaultRoutePolicyPanel
                v-if="selectedMode === 'default'"
                :policy="policy"
                :can-edit="canEdit"
                :saving="savingDefault"
                :save-error="defaultSaveError"
                @save="handleSaveDefaultPolicy"
              />
              <CustomRouteGroupPanel
                v-else
                :mode="selectedMode === 'create' ? 'create' : 'edit'"
                :group="selectedGroup"
                :all-models="models"
                :tag-dictionary="tagDictionary"
                :routing-master-enabled="policy.enabled"
                :can-edit="canEdit"
                :saving="savingGroup"
                :deleting="deletingGroup"
                :save-error="groupSaveError"
                @create="handleCreateGroup"
                @update="handleUpdateGroup"
                @delete="handleDeleteGroup"
                @cancel-create="cancelCreateGroup"
              />
            </main>
          </div>
        </a-tab-pane>

        <a-tab-pane key="models">
          <template #tab>
            <SlidersOutlined /> 候选模型画像（{{ participatingCount }}/{{ models.length }}）
          </template>

          <div class="models-tab">
            <div class="models-summary">
              <span>
                当前租户共有 <strong>{{ models.length }}</strong> 个启用模型，其中 <strong>{{ participatingCount }}</strong> 个参与默认 <code>auto</code> 池；能力档位、四维分与偏置分由默认组及全部自定义路由组全局共享。
              </span>
              <a-button size="small" :loading="loading" @click="reloadAll(true)">
                <ReloadOutlined /> 刷新
              </a-button>
            </div>

            <a-empty
              v-if="models.length === 0"
              description="当前租户暂无已启用的模型服务，请先在「模型服务」中添加并启用模型。"
            />

            <div v-else class="models-list">
              <div
                v-for="item in models"
                :key="item.serviceId"
                class="model-row"
                :class="{ optedOut: !item.participateInAuto }"
              >
                <div class="model-row-main">
                  <ProviderLogo :slug="item.provider" :size="24" />
                  <div class="model-info">
                    <div class="model-title-line">
                      <strong>{{ item.name }}</strong>
                      <span class="model-id-sub">{{ item.provider }} / {{ item.modelName }}</span>
                      <a-tag :color="sourceMeta(item.profileSource).color">
                        {{ sourceMeta(item.profileSource).label }}
                      </a-tag>
                      <a-tag v-if="item.priorityBoost !== 0" color="purple">
                        偏置 {{ item.priorityBoost > 0 ? `+${item.priorityBoost}` : item.priorityBoost }}
                      </a-tag>
                    </div>
                    <div class="model-metrics-line">
                      <span>{{ CAPABILITY_TIER_LABELS[item.effectiveTier] ?? `T${item.effectiveTier}` }}</span>
                      <span>· 通用 {{ item.effectiveGeneralScore }}</span>
                      <span>· 推理 {{ item.effectiveReasoningScore }}</span>
                      <span>· 代码 {{ item.effectiveCodingScore }}</span>
                      <span>· 速度 {{ item.effectiveSpeedScore }}</span>
                    </div>
                    <div v-if="item.tagCodes.length > 0" class="model-tags-line">
                      <a-tag v-for="code in item.tagCodes" :key="code" class="mini-tag">{{ tagDisplayName(code) }}</a-tag>
                    </div>
                  </div>
                </div>

                <div class="model-row-actions">
                  <div class="participate-toggle">
                    <span class="toggle-label">参与默认 auto</span>
                    <a-switch
                      :checked="item.participateInAuto"
                      size="small"
                      :disabled="!canEdit"
                      :loading="togglingServiceId === item.serviceId"
                      @change="handleToggleParticipate(item, $event)"
                    />
                  </div>
                  <a-button size="small" @click="openProfileModal(item)">
                    <EditOutlined /> {{ canEdit ? '编辑画像' : '查看画像' }}
                  </a-button>
                </div>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <a-tab-pane key="simulate">
          <template #tab>
            <ExperimentOutlined /> 模拟调试
          </template>
          <LlmRouteSimulatePanel
            :entitled="policy.entitled"
            :groups="groups"
            :tag-dictionary="tagDictionary"
            @upgrade="openUpgrade('STANDARD')"
          />
        </a-tab-pane>

        <a-tab-pane key="shadow">
          <template #tab>
            <LineChartOutlined /> 影子评估报表
          </template>
          <LlmRouteShadowReportPanel
            :entitled="policy.entitled"
            :can-manage="canManage"
            :active="activeTab === 'shadow'"
            @upgrade="openUpgrade('STANDARD')"
          />
        </a-tab-pane>
      </a-tabs>
    </section>

    <LlmModelRouteProfileModal
      v-model:open="profileModalOpen"
      :model="editingProfileModel"
      :can-manage="canEdit"
      @saved="handleProfileSaved"
    />
  </div>
</template>

<style lang="scss" scoped>
.llm-routing-page {
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
}

.page-eyebrow {
  margin-bottom: 8px;
  color: $color-primary;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
}

.page-header {
  display: flex;
  margin-bottom: 20px;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}

.page-title {
  margin: 0;
  color: $color-text-primary;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.3;
}

.page-desc {
  margin: 6px 0 0;
  color: $color-text-secondary;

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    color: $color-text-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
    font-size: 12px;
  }
}

.page-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.master-switch-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: var(--verse-border-input, #d0d5dd);
  }

  &.off {
    background: $color-bg-secondary;

    .master-dot {
      background: $color-text-tertiary;
      box-shadow: none;
    }

    .master-label {
      color: $color-text-secondary;
    }
  }
}

.master-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: $color-success;
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.14);
  flex-shrink: 0;
}

.master-label {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-primary;
  line-height: 1;
  user-select: none;
}

.routing-shell {
  padding: 18px 20px 22px;
  border: 1px solid var(--verse-adaptive-border, #eaecf0);
  border-radius: 16px;
  background: $color-bg;
  box-shadow: $shadow-light;
}

.banners-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;

  &:not(:empty) {
    margin-bottom: 14px;
  }
}

.upgrade-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid theme-alpha('link', 0.28);
  border-radius: $radius-card;
  background: theme-alpha('link', 0.06);

  .upgrade-icon {
    font-size: 20px;
    color: $color-primary;
  }

  .upgrade-copy {
    flex: 1;
    min-width: 0;

    strong {
      display: block;
      font-size: 14px;
      color: $color-text-primary;
      margin-bottom: 4px;
    }

    p {
      margin: 0;
      font-size: $font-size-caption;
      color: $color-text-secondary;
      line-height: 1.6;
    }
  }
}

.loading-skeleton {
  padding: 12px 0;
}

.routing-tabs {
  :deep(.ant-tabs-nav) {
    margin-bottom: 16px;
  }
}

.master-detail {
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.group-sidebar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid $color-border;
  border-radius: $radius-card;
  background: $color-bg-secondary;
}

.sidebar-section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: $color-text-secondary;
}

.sidebar-custom-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid $color-border;
}

.quota-pill {
  padding: 0 6px;
  border-radius: 999px;
  background: $color-bg;
  border: 1px solid $color-border;
  font-size: 11px;
  font-weight: 500;
  color: $color-text-primary;
  font-variant-numeric: tabular-nums;
}

.custom-group-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-item {
  width: 100%;
  text-align: left;
  padding: 10px 12px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: theme-alpha('link', 0.5);
  }

  &.active {
    border-color: $color-primary;
    background: theme-alpha('link', 0.06);
  }
}

.group-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;

  strong {
    font-size: 13px;
    color: $color-text-primary;
  }
}

.group-name-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-item-alias {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;

  code {
    padding: 1px 6px;
    border-radius: 4px;
    background: $color-bg-secondary;
    color: $color-primary;
    font-size: 11px;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.group-item-meta {
  font-size: 11px;
  color: $color-text-tertiary;
  flex-shrink: 0;
}

.group-item-warn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #d97706;
}

.empty-groups-box {
  padding: 18px 12px;
  border: 1px dashed $color-border;
  border-radius: $radius-button;
  background: $color-bg;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    color: $color-primary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.empty-groups-title {
  font-size: 13px;
  font-weight: 500;
  color: $color-text-secondary;
}

.empty-groups-hint {
  font-size: $font-size-caption;
  color: $color-text-tertiary;
  line-height: 1.5;
}

.group-detail {
  min-width: 0;
}

.models-tab {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.models-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
  color: $color-text-secondary;

  strong {
    color: $color-text-primary;
  }

  code {
    padding: 0 4px;
    border-radius: 4px;
    background: $color-bg-secondary;
    font-family: 'SF Mono', Consolas, 'Courier New', monospace;
  }
}

.models-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.model-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid $color-border;
  border-radius: $radius-button;
  background: $color-bg;

  &.optedOut {
    opacity: 0.72;
    background: $color-bg-secondary;
  }
}

.model-row-main {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.model-info {
  min-width: 0;
  flex: 1;
}

.model-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  strong {
    font-size: 14px;
    color: $color-text-primary;
  }
}

.model-id-sub {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.model-metrics-line {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.model-tags-line {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.model-row-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
}

.participate-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.toggle-label {
  font-size: $font-size-caption;
  color: $color-text-secondary;
}

.mini-tag {
  margin: 0;
  font-size: 11px;
  line-height: 18px;
}

@media (max-width: 980px) {
  .master-detail {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .model-row {
    flex-direction: column;
    align-items: stretch;
  }

  .model-row-actions {
    justify-content: space-between;
  }
}
</style>
