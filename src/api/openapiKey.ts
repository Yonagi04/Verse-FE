import request from './request'
import type { AxiosRequestConfig } from 'axios'
import type {
  OpenApiKeyCreateReqDTO,
  OpenApiKeyCreateRespDTO,
  OpenApiKeyPageRespDTO,
  OpenApiKeyRenameReqDTO,
  OpenApiKeyRenameRespDTO,
  OpenApiKeyStatusFilter,
} from '@/types/openapiKey'

/** 分页获取当前用户的 OpenAPI 密钥脱敏元数据列表 */
export function listOpenApiKeys(
  pageNum = 1,
  pageSize = 20,
  status: OpenApiKeyStatusFilter = 'ALL',
  options?: AxiosRequestConfig,
): Promise<OpenApiKeyPageRespDTO> {
  const config: AxiosRequestConfig = { ...options }
  config.params = { pageNum, pageSize, status }
  return request.get('/openapi-keys', config)
}

/** 创建新的 OpenAPI 密钥（完整明文仅在本次响应中返回一次） */
export function createOpenApiKey(
  data: OpenApiKeyCreateReqDTO,
  options?: AxiosRequestConfig,
): Promise<OpenApiKeyCreateRespDTO> {
  return request.post('/openapi-keys', data, options)
}

/** 重命名指定的有效 OpenAPI 密钥 */
export function renameOpenApiKey(
  keyId: string,
  data: OpenApiKeyRenameReqDTO,
  options?: AxiosRequestConfig,
): Promise<OpenApiKeyRenameRespDTO> {
  return request.post(`/openapi-keys/${encodeURIComponent(keyId)}/rename`, data, options)
}

/** 吊销指定的 OpenAPI 密钥（立即生效，不可恢复） */
export function revokeOpenApiKey(
  keyId: string,
  options?: AxiosRequestConfig,
): Promise<boolean> {
  return request.post(`/openapi-keys/${encodeURIComponent(keyId)}/revoke`, undefined, options)
}
