/**
 * Error-signature matching and corrective notices for failed CBM tool calls.
 * Inherits proven field rules from `dsh-codebase-memory` (missing required
 * parameter, mutually exclusive `semantic_query`, invalid cursor, stale daemon).
 * @module dsh-code-cache/corrections
 */

/** Regex matching upstream missing-parameter messages. */
export const REQUIRED_PARAMETER_REGEX = /Error:\s*([A-Za-z_][A-Za-z0-9_]*)\s+is\s+required/i

/** Default corrective rules checked in order. */
export const DEFAULT_CORRECTIONS = Object.freeze([
  {
    id: 'mutually_exclusive_semantic_query',
    match: 'mutually exclusive',
    text: 'cbm_search 报参数互斥是因为同时传了 semantic_query 与 query/name_pattern（空数组也算传了）。重试时请移除 semantic_query，仅保留 { project, name_pattern }。',
  },
  {
    id: 'invalid_cursor',
    match: 'invalid_cursor',
    text: 'cursor 是一次性快照续传令牌，不能复用。请移除 cursor 后用原参数重新查询。',
  },
  {
    id: 'daemon_generation_conflict',
    match: 'could not be verified safely',
    text: '这不是索引缺失，而是旧 daemon 世代冲突（写路径被锁、读调用仍正常）。插件正在尝试自动修复；也可点底栏「修复旧 Daemon」或执行 /cbm repair，不要改用 grep 或盲目重建。',
    triggersRepair: true,
  },
  {
    id: 'project_not_found',
    match: 'project not found',
    text: '指定的 project 名称未找到。请先调用 cbm_projects({ reason: "lookup exact project slug" }) 获取准确 slug 后再重试。',
  },
  {
    id: 'daemon_pre_coordination',
    match: 'pre-coordination or unverified',
    text: '旧 daemon 世代冲突锁死了写路径。请点击「修复旧 Daemon」或执行 /cbm repair 后原样重试这次调用。',
    triggersRepair: true,
  },
])

/**
 * Find the matching corrective rule for a failed tool result text.
 *
 * @param {unknown} errorText - Error output text from the tool.
 * @param {Array<{ id?: string, match: string, text: string, triggersRepair?: boolean }>} [rules=DEFAULT_CORRECTIONS] - Rules to evaluate.
 * @returns {{ id: string, text: string, triggersRepair: boolean }|null} Matched correction or `null`.
 */
export function matchCorrection(errorText, rules = DEFAULT_CORRECTIONS) {
  const text = String(errorText ?? '')
  if (!text.trim()) return null

  const required = REQUIRED_PARAMETER_REGEX.exec(text)
  if (required) {
    return {
      id: `required_param:${required[1]}`,
      text: `本次调用缺少必填参数 \`${required[1]}\`。请补齐 \`${required[1]}\` 后重试（参数名需完全一致）。`,
      triggersRepair: false,
    }
  }

  const lower = text.toLowerCase()
  for (const rule of rules) {
    if (rule?.match && lower.includes(String(rule.match).toLowerCase())) {
      return {
        id: rule.id || rule.match,
        text: rule.text,
        triggersRepair: Boolean(rule.triggersRepair),
      }
    }
  }
  return null
}

/**
 * Build a stable, bounded error signature key for rate limiting and aggregation.
 *
 * @param {string} toolName - Failing tool name.
 * @param {unknown} errorText - Raw error text.
 * @returns {string} Signature key `<tool>|<digest>`.
 */
export function errorSignatureOf(toolName, errorText) {
  const flat = String(errorText ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `${toolName}|${flat}`
}
