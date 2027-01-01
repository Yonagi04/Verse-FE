import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RouteRecordRaw, RouterOptions } from 'vue-router'

const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  msgWarning: vi.fn(),
  tenant: {
    initialize: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn(),
    setCurrentTenant: vi.fn(),
    currentTenantId: '100' as string | null,
    currentTenant: {
      tenantId: '100',
      name: '测试团队',
      type: 'TEAM' as 'TEAM' | 'PERSONAL',
      role: 'ADMIN' as const,
      planTier: 'FREE' as 'FREE' | 'STANDARD' | 'PREMIUM',
    } as {
      tenantId: string
      name: string
      type: 'TEAM' | 'PERSONAL'
      role: 'ADMIN'
      planTier: 'FREE' | 'STANDARD' | 'PREMIUM'
    } | null,
  },
  tenantPlan: {
    plan: null as { tenantId: string; planTier: 'FREE' | 'STANDARD' | 'PREMIUM'; entitlement: { smartRoutingEnabled: boolean } } | null,
    fetchPlan: vi.fn(),
  },
  playground: { reset: vi.fn(), refresh: vi.fn() },
}))

vi.mock('vue-router', async (original) => {
  const actual = await original<typeof import('vue-router')>()
  const views = (routes: RouteRecordRaw[]): RouteRecordRaw[] => routes.map((route) => ({
    ...route,
    ...('component' in route ? { component: { render: () => null } } : {}),
    ...('children' in route && route.children ? { children: views(route.children) } : {}),
  } as RouteRecordRaw))
  return {
    ...actual,
    createWebHistory: actual.createMemoryHistory,
    createRouter: (options: RouterOptions) => actual.createRouter({ ...options, routes: views(options.routes) }),
  }
})
vi.mock('ant-design-vue', () => ({
  message: { warning: mocks.msgWarning },
}))
vi.mock('@/api/user', () => ({ getCurrentUser: mocks.profile, login: vi.fn(), logout: vi.fn() }))
vi.mock('@/api/request', () => ({ resetAuthRequests: vi.fn() }))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/stores/tenantPlan', () => ({ useTenantPlanStore: () => mocks.tenantPlan }))
vi.mock('@/stores/playground', () => ({ usePlaygroundStore: () => mocks.playground }))
vi.mock('@/composables/useWebSocketNotification', () => ({
  useWebSocketNotification: () => ({ disconnect: vi.fn() }),
  unreadCount: { value: 0 },
  newNotification: { value: null },
}))
vi.mock('@/hooks/useExternalAuthFlow', () => ({
  hasStoredFlow: () => false,
  readFlow: vi.fn(),
  cancelAbandonedFlows: () => Promise.resolve(),
}))
vi.mock('@/api/externalAuth', () => ({ getFlow: vi.fn() }))

let storage: Map<string, string>
const profile = { userId: '1', username: 'alice', nickname: 'Alice', email: '', phone: '' }

beforeEach(() => {
  vi.clearAllMocks()
  storage = new Map([['verse_token', 'session-a']])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) || null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  setActivePinia(createPinia())
  mocks.profile.mockResolvedValue(profile)
  mocks.tenant.initialize.mockResolvedValue(undefined)
  mocks.tenant.currentTenantId = '100'
  mocks.tenant.currentTenant = {
    tenantId: '100',
    name: '免费团队',
    type: 'TEAM',
    role: 'ADMIN',
    planTier: 'FREE',
  }
  mocks.tenantPlan.plan = null
  mocks.tenantPlan.fetchPlan.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('免费版团队租户直接访问 /llm-routing 时在导航守卫层提示无权限并拦截跳转至 /dashboard', async () => {
  mocks.tenantPlan.fetchPlan.mockResolvedValueOnce({
    tenantId: '100',
    planTier: 'FREE',
    entitlement: { smartRoutingEnabled: false },
  })
  const router = (await import('../src/router')).default
  await router.push('/llm-routing')

  expect(mocks.tenantPlan.fetchPlan).toHaveBeenCalledWith('100', { silent: true })
  expect(mocks.msgWarning).toHaveBeenCalledWith(expect.stringContaining('无权限访问智能路由'))
  expect(router.currentRoute.value.path).toBe('/dashboard')
})

it('个人免费租户直接访问 /llm-routing 时直接拦截提示无权限并跳转至 /dashboard', async () => {
  mocks.tenant.currentTenant = {
    tenantId: '100',
    name: '个人空间',
    type: 'PERSONAL',
    role: 'ADMIN',
    planTier: 'FREE',
  }
  const router = (await import('../src/router')).default
  await router.push('/llm-routing')

  expect(mocks.tenantPlan.fetchPlan).not.toHaveBeenCalled()
  expect(mocks.msgWarning).toHaveBeenCalledWith(expect.stringContaining('无权限访问智能路由'))
  expect(router.currentRoute.value.path).toBe('/dashboard')
})

it('标准版团队租户访问 /llm-routing 时正常放行且不弹出无权限提示', async () => {
  mocks.tenant.currentTenant = {
    tenantId: '100',
    name: '标准团队',
    type: 'TEAM',
    role: 'ADMIN',
    planTier: 'STANDARD',
  }
  mocks.tenantPlan.fetchPlan.mockResolvedValueOnce({
    tenantId: '100',
    planTier: 'STANDARD',
    entitlement: { smartRoutingEnabled: true },
  })
  const router = (await import('../src/router')).default
  await router.push('/llm-routing')

  expect(mocks.msgWarning).not.toHaveBeenCalled()
  expect(router.currentRoute.value.path).toBe('/llm-routing')
})
