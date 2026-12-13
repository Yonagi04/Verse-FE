import type { AxiosRequestConfig } from 'axios'
import request from './request'
import type { LlmAuditDetailRespDTO, LlmAuditListRespDTO } from '@/types/audit'

// 分页获取审计记录列表（userId 可选，仅 ADMIN/SUPER_ADMIN 生效；MEMBER 忽略）
export function listAuditLogs(
  tenantId: string,
  pageNum: number,
  pageSize: number,
  userId?: string,
  config?: AxiosRequestConfig,
): Promise<LlmAuditListRespDTO> {
  const requestConfig: AxiosRequestConfig = {
    ...config,
    params: {
      ...(config?.params && typeof config.params === 'object' ? config.params : {}),
      pageNum,
      pageSize,
      ...(userId ? { userId } : {}),
    },
  }
  return request.get(`/audit/${tenantId}/list`, requestConfig)
}

// 获取审计记录详情（回源 S3 返回完整输入/输出）
export function getAuditDetail(
  tenantId: string,
  auditId: number,
  config?: AxiosRequestConfig,
): Promise<LlmAuditDetailRespDTO> {
  return request.get(`/audit/${tenantId}/detail/${auditId}`, config)
}
