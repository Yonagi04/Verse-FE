import type { AxiosRequestConfig } from 'axios'
import http from './request'
import type {
  LlmRouteAnalyticsRespDTO,
  LlmRoutePolicyRespDTO,
  LlmRoutePolicyUpdateReqDTO,
  LlmRouteShadowReportRespDTO,
  LlmRouteSimulateReqDTO,
  LlmRouteSimulateRespDTO,
  LlmServiceRouteProfileUpdateReqDTO,
} from '@/types/llmRouting'

/** 查询当前租户智能路由策略与全部启用模型的合并画像 */
export function getLlmRoutePolicy(config?: AxiosRequestConfig): Promise<LlmRoutePolicyRespDTO> {
  return http.get('/llm-routing/policy', config)
}

/** 更新当前租户智能路由策略（管理员 + 付费套餐 + 乐观锁） */
export function updateLlmRoutePolicy(
  params: LlmRoutePolicyUpdateReqDTO,
  config?: AxiosRequestConfig,
): Promise<LlmRoutePolicyRespDTO> {
  return http.post('/llm-routing/policy/update', params, config)
}

/** 更新单个模型服务的智能路由参与状态与能力画像覆写 */
export function updateLlmServiceRouteProfile(
  serviceId: string,
  params: LlmServiceRouteProfileUpdateReqDTO,
  config?: AxiosRequestConfig,
): Promise<boolean> {
  return http.post(`/llm-routing/models/${serviceId}/profile/update`, params, config)
}

/** 只读 Dry-Run 智能路由模拟评估（零上游调用、零计费与限流副作用） */
export function simulateLlmRoute(
  params: LlmRouteSimulateReqDTO,
  config?: AxiosRequestConfig,
): Promise<LlmRouteSimulateRespDTO> {
  return http.post('/llm-routing/simulate', params, config)
}

/** 查询当前租户指定时间窗内的智能路由效果与参考旗舰省费分析 */
export function getLlmRouteAnalytics(
  params?: {
    from?: string
    to?: string
    userId?: string
    apiKeyId?: string
    serviceId?: string
  },
  config?: AxiosRequestConfig,
): Promise<LlmRouteAnalyticsRespDTO> {
  const reqConfig: AxiosRequestConfig = { ...config, params }
  return http.get('/llm-routing/analytics', reqConfig)
}

/** 查询当前租户近 N（1~30）天影子模式滚动评估报表 */
export function getLlmRouteShadowReport(
  days = 7,
  config?: AxiosRequestConfig,
): Promise<LlmRouteShadowReportRespDTO> {
  const reqConfig: AxiosRequestConfig = { ...config, params: { days } }
  return http.get('/llm-routing/shadow-report', reqConfig)
}

/** 重置当前租户影子模式滚动评估统计（仅管理员 + 标准版/尊享版） */
export function resetLlmRouteShadowReport(
  config?: AxiosRequestConfig,
): Promise<boolean> {
  return http.post('/llm-routing/shadow-report/reset', null, config)
}
