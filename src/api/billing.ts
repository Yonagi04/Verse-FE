import type { AxiosRequestConfig } from 'axios'
import request from './request'
import type {
  BillingOrderCreateReqDTO,
  BillingOrderDetailRespDTO,
  BillingOrderPageRespDTO,
  BillingPortalSessionRespDTO,
  BillingProvidersRespDTO,
  BillingSubscriptionCancelReqDTO,
  BillingSubscriptionCurrentRespDTO,
} from '@/types/billing'

/** 查询当前已启用的支付渠道列表及多币种套餐定价目录 */
export function getBillingProviders(
  config?: AxiosRequestConfig,
): Promise<BillingProvidersRespDTO> {
  return request.get('/billing/providers', config)
}

/** 创建租户套餐升级或续费支付订单（支持按月自动续费） */
export function createBillingOrder(
  data: BillingOrderCreateReqDTO,
  config?: AxiosRequestConfig,
): Promise<BillingOrderDetailRespDTO> {
  return request.post('/billing/orders/create', data, config)
}

/** 分页查询当前团队租户的历史支付订单 */
export function listBillingOrders(
  params?: { page?: number; size?: number },
  config?: AxiosRequestConfig,
): Promise<BillingOrderPageRespDTO> {
  return request.get('/billing/orders/list', { ...config, params })
}

/** 严格只读查询单笔支付订单最新状态 */
export function getBillingOrderInfo(
  orderNo: string,
  config?: AxiosRequestConfig,
): Promise<BillingOrderDetailRespDTO> {
  return request.get(`/billing/orders/${encodeURIComponent(orderNo)}/info`, config)
}

/** 显式触发向支付渠道主动查单同步状态 */
export function syncBillingOrder(
  orderNo: string,
  config?: AxiosRequestConfig,
): Promise<BillingOrderDetailRespDTO> {
  return request.post(`/billing/orders/${encodeURIComponent(orderNo)}/sync`, undefined, config)
}

/** 团队管理员主动取消仍处于待支付状态的订单 */
export function cancelBillingOrder(
  orderNo: string,
  config?: AxiosRequestConfig,
): Promise<BillingOrderDetailRespDTO> {
  return request.post(`/billing/orders/${encodeURIComponent(orderNo)}/cancel`, undefined, config)
}

/** 查询当前团队租户的月付自动续费订阅状态及各档位首月 88 折资格 */
export function getCurrentBillingSubscription(
  config?: AxiosRequestConfig,
): Promise<BillingSubscriptionCurrentRespDTO> {
  return request.get('/billing/subscriptions/current', config)
}

/** 团队管理员在平台侧主动关闭当前自动续费订阅 */
export function cancelBillingSubscription(
  data: BillingSubscriptionCancelReqDTO,
  config?: AxiosRequestConfig,
): Promise<BillingSubscriptionCurrentRespDTO> {
  return request.post('/billing/subscriptions/cancel', data, config)
}

/** 仅限原签约本人签发 Stripe Customer Portal 托管跳转链接 */
export function createBillingPortalSession(
  config?: AxiosRequestConfig,
): Promise<BillingPortalSessionRespDTO> {
  return request.post('/billing/subscriptions/portal-session', undefined, config)
}
