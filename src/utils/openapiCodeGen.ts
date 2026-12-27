import {
  buildOpenApiRelativeUrl,
  methodSupportsBody,
  normalizeBaseUrl,
} from '@/api/openapiDebugger'
import type {
  OpenApiCodeLanguage,
  OpenApiDebugRequestInput,
} from '@/types/openapiDocs'

export const OPENAPI_KEY_PLACEHOLDER = '<YOUR_OPENAPI_KEY>'

export interface CodeGenOptions {
  /** 是否在生成的代码中将用户填写的密钥脱敏为占位符 */
  maskApiKey?: boolean
  /** 缺少自定义 Base URL 时使用的默认域名（用于生成可直接复制运行的完整 URL） */
  defaultOrigin?: string
}

export interface OpenApiCodeLanguageMeta {
  id: OpenApiCodeLanguage
  label: string
  hljsLanguage: string
}

export const OPENAPI_CODE_LANGUAGES: ReadonlyArray<OpenApiCodeLanguageMeta> = [
  { id: 'curl', label: 'cURL', hljsLanguage: 'bash' },
  { id: 'java', label: 'Java', hljsLanguage: 'java' },
  { id: 'python', label: 'Python', hljsLanguage: 'python' },
  { id: 'nodejs', label: 'Node.js', hljsLanguage: 'javascript' },
  { id: 'go', label: 'Go', hljsLanguage: 'go' },
]

interface ResolvedSnippetRequest {
  method: string
  fullUrl: string
  basePathUrl: string
  queryEntries: Array<[string, string]>
  authHeader: string
  requestId: string | null
  bodyText: string | null
  parsedJsonBody: unknown | undefined
}

function escapeShellSingleQuote(value: string): string {
  return value.replace(/'/g, `'\\''`)
}

function escapeDoubleQuoted(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
}

function escapeJsSingleQuote(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
}

function resolveSnippetRequest(
  input: OpenApiDebugRequestInput,
  options: CodeGenOptions = {},
): ResolvedSnippetRequest {
  const fallbackOrigin = normalizeBaseUrl(options.defaultOrigin || 'https://api.verse.example.com')
  const origin = normalizeBaseUrl(input.baseUrl) || fallbackOrigin

  const relativePathOnly = buildOpenApiRelativeUrl(input.pathTemplate, input.pathParams, {})
  const relativeWithQuery = buildOpenApiRelativeUrl(
    input.pathTemplate,
    input.pathParams,
    input.queryParams,
  )

  const queryEntries: Array<[string, string]> = []
  for (const [key, rawValue] of Object.entries(input.queryParams)) {
    const trimmed = rawValue.trim()
    if (trimmed) {
      queryEntries.push([key, trimmed])
    }
  }

  const trimmedKey = input.apiKey.trim()
  const displayKey = options.maskApiKey || !trimmedKey ? OPENAPI_KEY_PLACEHOLDER : trimmedKey
  const requestId = input.requestId?.trim() || null

  let bodyText: string | null = null
  let parsedJsonBody: unknown | undefined
  if (methodSupportsBody(input.method)) {
    const trimmedBody = input.bodyText?.trim()
    if (trimmedBody) {
      try {
        const parsed: unknown = JSON.parse(trimmedBody)
        parsedJsonBody = parsed
        bodyText = JSON.stringify(parsed, null, 2)
      } catch {
        bodyText = trimmedBody
      }
    }
  }

  return {
    method: input.method,
    fullUrl: `${origin}${relativeWithQuery}`,
    basePathUrl: `${origin}${relativePathOnly}`,
    queryEntries,
    authHeader: `Bearer ${displayKey}`,
    requestId,
    bodyText,
    parsedJsonBody,
  }
}

function formatPythonLiteral(value: unknown, indentLevel = 0): string {
  const indent = '    '.repeat(indentLevel)
  const nextIndent = '    '.repeat(indentLevel + 1)

  if (value === null) return 'None'
  if (typeof value === 'boolean') return value ? 'True' : 'False'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return `"${escapeDoubleQuoted(value)}"`

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    const items = value.map((item) => `${nextIndent}${formatPythonLiteral(item, indentLevel + 1)}`)
    return `[\n${items.join(',\n')},\n${indent}]`
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return '{}'
    const lines = entries.map(
      ([k, v]) => `${nextIndent}"${escapeDoubleQuoted(k)}": ${formatPythonLiteral(v, indentLevel + 1)}`,
    )
    return `{\n${lines.join(',\n')},\n${indent}}`
  }

  return 'None'
}

function generateCurl(req: ResolvedSnippetRequest): string {
  const lines: string[] = [`curl -X ${req.method} '${escapeShellSingleQuote(req.fullUrl)}' \\`]
  lines.push(`  -H 'Authorization: ${escapeShellSingleQuote(req.authHeader)}' \\`)
  lines.push(`  -H 'Accept: application/json' \\`)
  if (req.requestId) {
    lines.push(`  -H 'X-Request-Id: ${escapeShellSingleQuote(req.requestId)}' \\`)
  }
  if (req.bodyText !== null) {
    lines.push(`  -H 'Content-Type: application/json' \\`)
    lines.push(`  -d '${escapeShellSingleQuote(req.bodyText)}'`)
  } else {
    // 去掉最后一行的续行反斜杠
    const lastIdx = lines.length - 1
    lines[lastIdx] = lines[lastIdx]!.replace(/ \\$/, '')
  }
  return lines.join('\n')
}

function generateJava(req: ResolvedSnippetRequest): string {
  const lines: string[] = [
    'import java.net.URI;',
    'import java.net.http.HttpClient;',
    'import java.net.http.HttpRequest;',
    'import java.net.http.HttpResponse;',
    'import java.time.Duration;',
    '',
    'public class VerseOpenApiExample {',
    '    public static void main(String[] args) throws Exception {',
    '        HttpClient client = HttpClient.newBuilder()',
    '                .connectTimeout(Duration.ofSeconds(10))',
    '                .build();',
    '',
  ]

  if (req.bodyText !== null) {
    // 仅在不含三引号时优先用 Java 21 文本块，保持代码整洁
    if (!req.bodyText.includes('"""')) {
      const indentedBody = req.bodyText
        .split('\n')
        .map((line) => `                ${line}`)
        .join('\n')
      lines.push('        String payload = """')
      lines.push(indentedBody)
      lines.push('                """;')
    } else {
      lines.push(`        String payload = "${escapeDoubleQuoted(req.bodyText)}";`)
    }
    lines.push('')
  }

  lines.push('        HttpRequest request = HttpRequest.newBuilder()')
  lines.push(`                .uri(URI.create("${escapeDoubleQuoted(req.fullUrl)}"))`)
  lines.push('                .timeout(Duration.ofSeconds(30))')
  lines.push(`                .header("Authorization", "${escapeDoubleQuoted(req.authHeader)}")`)
  lines.push('                .header("Accept", "application/json")')
  if (req.requestId) {
    lines.push(`                .header("X-Request-Id", "${escapeDoubleQuoted(req.requestId)}")`)
  }
  if (req.bodyText !== null) {
    lines.push('                .header("Content-Type", "application/json")')
    lines.push(`                .method("${req.method}", HttpRequest.BodyPublishers.ofString(payload))`)
  } else if (req.method === 'GET') {
    lines.push('                .GET()')
  } else if (req.method === 'DELETE') {
    lines.push('                .DELETE()')
  } else {
    lines.push(`                .method("${req.method}", HttpRequest.BodyPublishers.noBody())`)
  }
  lines.push('                .build();')
  lines.push('')
  lines.push('        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());')
  lines.push('        System.out.println("HTTP " + response.statusCode());')
  lines.push('        System.out.println(response.body());')
  lines.push('    }')
  lines.push('}')
  return lines.join('\n')
}

function generatePython(req: ResolvedSnippetRequest): string {
  const lines: string[] = [
    'import requests',
    '',
    `url = "${escapeDoubleQuoted(req.basePathUrl)}"`,
    'headers = {',
    `    "Authorization": "${escapeDoubleQuoted(req.authHeader)}",`,
    '    "Accept": "application/json",',
  ]
  if (req.requestId) {
    lines.push(`    "X-Request-Id": "${escapeDoubleQuoted(req.requestId)}",`)
  }
  if (req.bodyText !== null && req.parsedJsonBody === undefined) {
    lines.push('    "Content-Type": "application/json",')
  }
  lines.push('}')

  if (req.queryEntries.length > 0) {
    lines.push('params = {')
    for (const [k, v] of req.queryEntries) {
      lines.push(`    "${escapeDoubleQuoted(k)}": "${escapeDoubleQuoted(v)}",`)
    }
    lines.push('}')
  }

  if (req.bodyText !== null) {
    if (req.parsedJsonBody !== undefined) {
      lines.push(`payload = ${formatPythonLiteral(req.parsedJsonBody)}`)
    } else {
      lines.push(`payload = "${escapeDoubleQuoted(req.bodyText)}"`)
    }
  }

  lines.push('')
  const args: string[] = [`"${req.method}"`, 'url', 'headers=headers']
  if (req.queryEntries.length > 0) {
    args.push('params=params')
  }
  if (req.bodyText !== null) {
    args.push(req.parsedJsonBody !== undefined ? 'json=payload' : 'data=payload')
  }
  args.push('timeout=30')

  lines.push(`response = requests.request(${args.join(', ')})`)
  lines.push('print("HTTP", response.status_code)')
  lines.push('print(response.text)')
  return lines.join('\n')
}

function generateNodeJs(req: ResolvedSnippetRequest): string {
  const lines: string[] = [
    `const url = '${escapeJsSingleQuote(req.fullUrl)}';`,
    '',
  ]

  if (req.bodyText !== null) {
    if (req.parsedJsonBody !== undefined) {
      lines.push(`const payload = ${req.bodyText};`)
    } else {
      lines.push(`const payload = '${escapeJsSingleQuote(req.bodyText)}';`)
    }
    lines.push('')
  }

  lines.push('const response = await fetch(url, {')
  lines.push(`  method: '${req.method}',`)
  lines.push('  headers: {')
  lines.push(`    Authorization: '${escapeJsSingleQuote(req.authHeader)}',`)
  lines.push(`    Accept: 'application/json',`)
  if (req.requestId) {
    lines.push(`    'X-Request-Id': '${escapeJsSingleQuote(req.requestId)}',`)
  }
  if (req.bodyText !== null) {
    lines.push(`    'Content-Type': 'application/json',`)
  }
  lines.push('  },')
  if (req.bodyText !== null) {
    lines.push(req.parsedJsonBody !== undefined ? '  body: JSON.stringify(payload),' : '  body: payload,')
  }
  lines.push('});')
  lines.push('')
  lines.push('const data = await response.json();')
  lines.push(`console.log('HTTP', response.status, data);`)
  return lines.join('\n')
}

function generateGo(req: ResolvedSnippetRequest): string {
  const hasBody = req.bodyText !== null
  const lines: string[] = [
    'package main',
    '',
    'import (',
  ]
  if (hasBody) {
    lines.push('\t"bytes"')
  }
  lines.push('\t"fmt"')
  lines.push('\t"io"')
  lines.push('\t"net/http"')
  lines.push('\t"time"')
  lines.push(')')
  lines.push('')
  lines.push('func main() {')
  lines.push(`\tendpoint := "${escapeDoubleQuoted(req.fullUrl)}"`)

  if (hasBody && req.bodyText !== null) {
    if (!req.bodyText.includes('`')) {
      lines.push(`\tpayload := []byte(\`${req.bodyText}\`)`)
    } else {
      lines.push(`\tpayload := []byte("${escapeDoubleQuoted(req.bodyText)}")`)
    }
    lines.push(`\treq, err := http.NewRequest("${req.method}", endpoint, bytes.NewReader(payload))`)
  } else {
    lines.push(`\treq, err := http.NewRequest("${req.method}", endpoint, nil)`)
  }
  lines.push('\tif err != nil {')
  lines.push('\t\tpanic(err)')
  lines.push('\t}')
  lines.push('')
  lines.push(`\treq.Header.Set("Authorization", "${escapeDoubleQuoted(req.authHeader)}")`)
  lines.push('\treq.Header.Set("Accept", "application/json")')
  if (req.requestId) {
    lines.push(`\treq.Header.Set("X-Request-Id", "${escapeDoubleQuoted(req.requestId)}")`)
  }
  if (hasBody) {
    lines.push('\treq.Header.Set("Content-Type", "application/json")')
  }
  lines.push('')
  lines.push('\tclient := &http.Client{Timeout: 30 * time.Second}')
  lines.push('\tresp, err := client.Do(req)')
  lines.push('\tif err != nil {')
  lines.push('\t\tpanic(err)')
  lines.push('\t}')
  lines.push('\tdefer resp.Body.Close()')
  lines.push('')
  lines.push('\tbody, err := io.ReadAll(resp.Body)')
  lines.push('\tif err != nil {')
  lines.push('\t\tpanic(err)')
  lines.push('\t}')
  lines.push('\tfmt.Printf("HTTP %d\\n%s\\n", resp.StatusCode, string(body))')
  lines.push('}')
  return lines.join('\n')
}

/** 按指定语言实时生成可直接复制执行的 OpenAPI 请求代码 */
export function generateOpenApiCodeSnippet(
  language: OpenApiCodeLanguage,
  input: OpenApiDebugRequestInput,
  options: CodeGenOptions = {},
): string {
  const req = resolveSnippetRequest(input, options)
  switch (language) {
    case 'curl':
      return generateCurl(req)
    case 'java':
      return generateJava(req)
    case 'python':
      return generatePython(req)
    case 'nodejs':
      return generateNodeJs(req)
    case 'go':
      return generateGo(req)
  }
}
