export type OpenApiKeyExpiryPolicy =
  | 'ONE_MONTH'
  | 'THREE_MONTHS'
  | 'SIX_MONTHS'
  | 'ONE_YEAR'
  | 'NEVER'

export type OpenApiKeyStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'

export type OpenApiKeyStatusFilter = 'ALL' | OpenApiKeyStatus

export interface OpenApiKeyCreateReqDTO {
  name: string
  expiryPolicy: OpenApiKeyExpiryPolicy
}

export interface OpenApiKeyCreateRespDTO {
  openApiKeyId: string
  name: string
  secretKey: string
  maskedKey: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  status: OpenApiKeyStatus
  expiresAt: string | null
  createdAt: string
  securityNotice: string
}

export interface OpenApiKeyRenameReqDTO {
  name: string
}

export interface OpenApiKeyRenameRespDTO {
  openApiKeyId: string
  name: string
  maskedKey: string
  status: OpenApiKeyStatus
  updatedAt: string
}

export interface OpenApiKeyItemRespDTO {
  openApiKeyId: string
  name: string
  maskedKey: string
  expiryPolicy: OpenApiKeyExpiryPolicy
  status: OpenApiKeyStatus
  expiresAt: string | null
  lastUsedAt: string | null
  lastUsedIp: string | null
  revokedAt: string | null
  createdAt: string
}

export interface OpenApiKeyPageRespDTO {
  items: OpenApiKeyItemRespDTO[]
  total: number
  totalPages: number
  page: number
  pageSize: number
  activeCount: number
  maxActiveLimit: number
}

export const OPENAPI_KEY_EXPIRY_OPTIONS: ReadonlyArray<{
  value: OpenApiKeyExpiryPolicy
  label: string
  hint?: string
}> = [
  { value: 'ONE_MONTH', label: '1 个月' },
  { value: 'THREE_MONTHS', label: '3 个月', hint: '推荐' },
  { value: 'SIX_MONTHS', label: '6 个月' },
  { value: 'ONE_YEAR', label: '1 年' },
  { value: 'NEVER', label: '长期有效' },
]

export const OPENAPI_KEY_EXPIRY_LABELS: Record<OpenApiKeyExpiryPolicy, string> = {
  ONE_MONTH: '1 个月',
  THREE_MONTHS: '3 个月',
  SIX_MONTHS: '6 个月',
  ONE_YEAR: '1 年',
  NEVER: '长期有效',
}
