/**
 * Lightweight horizontal bar comparison chart for tool P50/P95 latencies.
 */
import React from 'react'

/**
 * Render P50 vs P95 latency comparison bars across tools.
 *
 * @param {{ items?: Array<object> }} props
 */
export function LatencyChart({ items = [] }) {
  if (!items.length) return <div className="cbm-muted">暂无耗时数据。</div>
  const maxMs = Math.max(10, ...items.map((item) => item.p95Ms || item.avgMs || 0))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      {items.slice(0, 10).map((item) => {
        const p50Pct = Math.min(100, Math.round(((item.p50Ms || 0) / maxMs) * 100))
        const p95Pct = Math.min(100, Math.round(((item.p95Ms || 0) / maxMs) * 100))
        const isCbm = String(item.tool).startsWith('cbm_')
        return (
          <div key={item.tool}>
            <div className="cbm-between" style={{ fontSize: 11, marginBottom: 2 }}>
              <span className="cbm-mono">{item.tool}</span>
              <span className="cbm-muted">P50 {item.p50Ms}ms · P95 {item.p95Ms}ms</span>
            </div>
            <div className="cbm-progress" style={{ position: 'relative' }}>
              <span style={{ width: `${p95Pct}%`, background: isCbm ? 'rgba(34,197,94,0.35)' : 'rgba(245,158,11,0.35)' }} />
              <span style={{
                position: 'absolute', left: 0, top: 0, bottom: 0,
                width: `${p50Pct}%`, background: isCbm ? '#22c55e' : '#f59e0b',
              }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
