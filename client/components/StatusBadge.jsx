/**
 * Status badge rendering semantic dot color and localized label for index,
 * daemon, watcher, and partial-scope states.
 */
import React from 'react'

const LABEL_MAP = {
  not_installed: ['未安装引擎', 'cbm-dot-red'],
  daemon_conflict: ['Daemon 冲突', 'cbm-dot-red'],
  not_indexed: ['未建立缓存', 'cbm-dot-red'],
  queued: ['排队中', 'cbm-dot-amber'],
  indexing: ['建立中', 'cbm-dot-amber'],
  updating: ['更新中', 'cbm-dot-amber'],
  stale: ['待刷新', 'cbm-dot-amber'],
  partial: ['局部缓存', 'cbm-dot-partial'],
  ready: ['已就绪', 'cbm-dot-green'],
  skipped: ['已跳过', 'cbm-dot-gray'],
  circuit_open: ['已熔断', 'cbm-dot-gray'],
  degraded: ['降级', 'cbm-dot-red'],
  error: ['异常', 'cbm-dot-red'],
}

/**
 * Render a compact status pill with semantic color dot.
 *
 * @param {{ status?: string, label?: string }} props - Badge props.
 */
export function StatusBadge({ status = 'not_indexed', label }) {
  const [defaultLabel, dotClass] = LABEL_MAP[status] || [status, 'cbm-dot-gray']
  return (
    <span className="cbm-badge" role="status">
      <span className={`cbm-dot ${dotClass}`} aria-hidden="true" />
      <span>{label || defaultLabel}</span>
    </span>
  )
}
