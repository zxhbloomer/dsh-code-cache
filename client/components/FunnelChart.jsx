/**
 * Lightweight SVG adoption funnel chart (zero external charting dependencies).
 */
import React from 'react'

/**
 * Render the 4-stage CBM adoption and conversion funnel.
 *
 * @param {{ funnel?: object }} props
 */
export function FunnelChart({ funnel = {} }) {
  const total = Math.max(1, funnel.eligibleTotal || 0)
  const rows = [
    { label: '源码探索总数', value: funnel.eligibleTotal || 0, color: '#64748b' },
    { label: '主动命中 CBM', value: funnel.cbmHits || 0, color: '#22c55e' },
    { label: '触发提醒/软拦截', value: funnel.triggered || 0, color: '#f59e0b' },
    { label: '下一步真实切换 CBM', value: funnel.followupSwitched || 0, color: '#38bdf8' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((row) => {
        const pct = Math.min(100, Math.round((row.value / total) * 100))
        return (
          <div key={row.label}>
            <div className="cbm-between" style={{ fontSize: 11, marginBottom: 2 }}>
              <span>{row.label}</span>
              <span className="cbm-mono">{row.value} ({pct}%)</span>
            </div>
            <div className="cbm-progress">
              <span style={{ width: `${pct}%`, background: row.color }} />
            </div>
          </div>
        )
      })}
      {(funnel.unscopedFallbacks || 0) > 0 && (
        <div className="cbm-muted" style={{ fontSize: 11 }}>
          未覆盖范围合理回退：{funnel.unscopedFallbacks} 次（不计入漏用分母）
        </div>
      )}
    </div>
  )
}
