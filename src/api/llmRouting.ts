import type { AxiosRequestConfig } from 'axios'
import http from './request'
import type {
  LlmRoutePolicyRespDTO,
  LlmRoutePolicyUpdateReqDTO,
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
