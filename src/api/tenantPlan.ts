import type { AxiosRequestConfig } from 'axios'
import request from './request'
import type { TenantPlanRespDTO, TenantPlanUpgradeReqDTO } from '@/types/tenantPlan'

/** 查询当前租户套餐等级、实时配额水位、软超限诊断与三档目录 */
export function getTenantPlan(
  tenantId: string,
  config?: AxiosRequestConfig,
): Promise<TenantPlanRespDTO> {
  return request.get(`/tenants/${tenantId}/plan`, config)
}

/** 团队管理员在线直接升级当前租户方案 */
export function upgradeTenantPlan(
  tenantId: string,
  data: TenantPlanUpgradeReqDTO,
  config?: AxiosRequestConfig,
): Promise<TenantPlanRespDTO> {
  return request.post(`/tenants/${tenantId}/plan/upgrade`, data, config)
}
