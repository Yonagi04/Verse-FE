import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useTenantStore } from '@/stores/tenant'
import { useTenantPlanStore } from '@/stores/tenantPlan'
import { usePlaygroundStore } from '@/stores/playground'
import { hasStoredFlow, cancelAbandonedFlows, readFlow, storedFlowReconciliationPath } from '@/hooks/useExternalAuthFlow'
import { getFlow } from '@/api/externalAuth'

const routes: RouteRecordRaw[] = [
  { path: '/skills/favorites', name: 'SkillFavorites', component: () => import('@/views/skill/SkillFavoritesPage.vue'), meta: { requiresAuth: true, accountScoped: true } },
  { path: '/skills', name: 'SkillPlaza', component: () => import('@/views/skill/SkillPlazaPage.vue'), meta: { requiresAuth: true, layout: 'app', accountScoped: true } },
  { path: '/skills/mine', name: 'SkillMine', component: () => import('@/views/skill/SkillMinePage.vue'), meta: { requiresAuth: true, accountScoped: true } },
  { path: '/skills/publish/:draftId?', name: 'SkillPublish', component: () => import('@/views/skill/SkillPublishPage.vue'), meta: { requiresAuth: true, accountScoped: true } },
  { path: '/skills/:skillId(\\d+)/versions', name: 'SkillVersions', component: () => import('@/views/skill/SkillVersionsPage.vue'), meta: { requiresAuth: true, accountScoped: true } },
  { path: '/skills/:skillId(\\d+)/publish', name: 'SkillVersionPublish', component: () => import('@/views/skill/SkillVersionPublishPage.vue'), meta: { requiresAuth: true, accountScoped: true } },
  { path: '/skills/:skillId(\\d+)', name: 'SkillDetail', component: () => import('@/views/skill/SkillDetailPage.vue'), meta: { requiresAuth: true, layout: 'app', accountScoped: true } },
  ...['/auth/external/callback', '/auth/external/error', '/login/select-account', '/register/external'].map(path => ({
    path, component: () => import('@/views/external-auth/ExternalFlowPage.vue'), meta: { requiresAuth: false, layout: 'auth', externalFlow: true },
  })),
  { path: '/profile/external-account/confirm', component: () => import('@/views/external-auth/ExternalFlowPage.vue'), meta: { requiresAuth: true, layout: 'app', externalFlow: true } },
  { path: '/reconciliation/continue', component: () => import('@/views/login/ReconciliationContinuePage.vue'), meta: { requiresAuth: false } },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/LoginPage.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/register/RegisterPage.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/reset-password',
    component: () => import('@/views/reset-password/ResetPasswordLayout.vue'),
    meta: { requiresAuth: false },
    // 三个步骤沿用原路径和名称，共用布局只切换右侧业务内容。
    children: [
      { path: '', redirect: '/reset-password/send-code' },
      {
        path: 'send-code',
        name: 'SendCode',
        component: () => import('@/views/reset-password/SendCode.vue'),
      },
      {
        path: 'verify-code',
        name: 'VerifyCode',
        component: () => import('@/views/reset-password/VerifyCode.vue'),
      },
      {
        path: 'reset',
        name: 'ResetPassword',
        component: () => import('@/views/reset-password/ResetPassword.vue'),
      },
    ],
  },
  {
    path: '/join/:code',
    name: 'JoinByInvite',
    component: () => import('@/views/join/JoinPage.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/docs/openapi/:docId?',
    name: 'OpenApiDocs',
    component: () => import('@/views/openapi-docs/OpenApiDocsPage.vue'),
    meta: { requiresAuth: false, layout: 'docs' },
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('@/views/dashboard/DashboardPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/tenants',
    name: 'TenantList',
    component: () => import('@/views/tenant/TenantList.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/tenants/create',
    name: 'TenantCreate',
    redirect: '/tenants?action=create',
  },
  {
    path: '/notifications',
    name: 'NotificationList',
    component: () => import('@/views/notification/NotificationList.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/tenants/:tenantId/activities',
    name: 'TenantActivities',
    component: () => import('@/views/tenant/TenantActivityPage.vue'),
    meta: { requiresAuth: true, tenantScoped: true },
  },
  {
    path: '/tenants/:tenantId',
    name: 'TenantDetail',
    component: () => import('@/views/tenant/TenantDetail.vue'),
    meta: { requiresAuth: true, tenantScoped: true },
  },
  {
    path: '/api-keys',
    name: 'ApiKeyList',
    component: () => import('@/views/apikey/ApiKeyList.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/llm-services',
    name: 'LlmServiceList',
    component: () => import('@/views/llm-service/LlmServiceList.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/llm-routing',
    name: 'LlmRouting',
    component: () => import('@/views/llm-routing/LlmRoutingPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/logs',
    name: 'AuditList',
    component: () => import('@/views/audit/AuditList.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/usage',
    name: 'Usage',
    component: () => import('@/views/usage/UsagePage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/playground',
    name: 'Playground',
    component: () => import('@/views/playground/PlaygroundPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/billing/result',
    name: 'BillingResult',
    component: () => import('@/views/billing/BillingResultPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/profile',
    name: 'UserCenter',
    component: () => import('@/views/user/UserCenter.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/',
    redirect: '/dashboard',
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/dashboard',
  },
]

routes.forEach(route => { if (route.meta && !route.meta.layout) route.meta.layout = route.meta.requiresAuth === false ? 'auth' : 'app' })
const router = createRouter({
  history: createWebHistory(),
  routes,
})

// 检查是否为安全的内部路径
function isSafeRedirect(path: unknown): path is string {
  return typeof path === 'string'
    && !path.startsWith('http://')
    && !path.startsWith('https://')
    && !path.startsWith('//')
    && path.startsWith('/')
}

// 全局前置守卫
router.beforeEach(async (to, _from, next) => {
  const userStore = useUserStore()
  const tenantStore = useTenantStore()

  if (to.meta.requiresAuth === false) {
    // 公开页面
    let pendingBinding = false
    if (to.path === '/login' && typeof to.query.flow === 'string' && hasStoredFlow(to.query.flow)) {
      try { const flow = readFlow(to.query.flow); pendingBinding = (await getFlow(flow.flowId, flow.flowToken)).stage === 'EXISTING_ACCOUNT_LOGIN' } catch { /* 登录页显示流程错误 */ }
    }
    if (userStore.isLoggedIn && to.path === '/login' && !pendingBinding && !to.query.flow) {
      // 登录页：已登录用户优先看 redirect 参数
      const redirect = to.query.redirect
      if (isSafeRedirect(redirect)) {
        next(redirect)
      } else {
        next('/dashboard')
      }
    } else {
      next()
    }
  } else {
    // 需认证页面：未登录跳转登录
    if (!userStore.isLoggedIn) {
      next(`/login?redirect=${encodeURIComponent(to.fullPath)}`)
    } else {
      // Skill跳过租户初始化，但刷新后仍需恢复真实账号资料供侧栏和发布页面显示。
      if (to.meta.accountScoped === true || (to.path === '/profile/external-account/confirm'
        && typeof to.query.flow === 'string' && storedFlowReconciliationPath(to.query.flow))) {
        if (!userStore.user) await userStore.fetchProfile()
        next()
        return
      }
      // 刷新页面后 store 中 user 为 null，需要重新拉取以显示昵称等
      try {
        await Promise.all([
          !userStore.user && !userStore.isLoading ? userStore.fetchProfile() : Promise.resolve(),
          tenantStore.initialize(),
        ])
      } catch {
        // 列表失败仍允许进入列表的重试页；详情由 info 接口独立判断目标访问资格。
        if (to.name === 'TenantList' || to.name === 'TenantDetail' || to.name === 'Dashboard' || to.name === 'UserCenter' || to.meta.externalFlow) {
          next()
          return
        }
        next('/tenants')
        return
      }

      // 详情页由 info 接口校验目标成员资格，保留无权访问时的错误页面。
      // 动态等当前租户业务页面仍须匹配服务端当前上下文。
      if (to.meta.tenantScoped === true && to.name !== 'TenantDetail') {
        const targetTenantId = String(to.params.tenantId)
        if (tenantStore.currentTenantId !== targetTenantId) {
          next('/dashboard')
          return
        }
      }
      if (to.path === '/playground') {
        const currentTenantId = tenantStore.currentTenantId
        const playground = usePlaygroundStore()
        if (!currentTenantId || !(await playground.refresh(currentTenantId))?.enabled) {
          next('/dashboard')
          return
        }
      }
      if (to.path === '/llm-routing') {
        const currentTenantId = tenantStore.currentTenantId
        if (!currentTenantId) {
          const { message } = await import('ant-design-vue')
          message.warning('当前无权限访问智能路由，请先加入并升级至标准版或尊享版租户')
          next('/dashboard')
          return
        }
        const tenant = tenantStore.currentTenant
        let allowed = false
        if (tenant?.type !== 'PERSONAL') {
          const planStore = useTenantPlanStore()
          const plan = planStore.plan?.tenantId === currentTenantId
            ? planStore.plan
            : await planStore.fetchPlan(currentTenantId, { silent: true })
          if (plan && plan.tenantId === currentTenantId) {
            allowed = plan.entitlement?.smartRoutingEnabled === true
              || plan.planTier === 'STANDARD'
              || plan.planTier === 'PREMIUM'
          } else {
            allowed = tenant?.planTier === 'STANDARD' || tenant?.planTier === 'PREMIUM'
          }
        }
        if (!allowed) {
          const { message } = await import('ant-design-vue')
          message.warning('当前免费版租户无权限访问智能路由，请升级至标准版或尊享版')
          next('/dashboard')
          return
        }
      }
      next()
    }
  }
})

router.afterEach((to, _from, failure) => {
  if (!failure) void cancelAbandonedFlows(to).catch(() => { /* 保留证明，新发起前等待清理重试。 */ })
})

export default router
