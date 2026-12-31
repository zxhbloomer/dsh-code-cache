/**
 * Lightweight SVG hourly trend sparkline comparing CBM hits vs fallback calls.
 */
import React from 'react'

/**
 * Render hourly call trend bars using pure SVG.
 *
 * @param {{ series?: Array<{ hour: string, cbmCalls: number, fallbackCalls: number }> }} props
 */
export function TrendChart({ series = [] }) {
  if (!series.length) return <div className="cbm-muted">暂无趋势数据。</div>
  const maxVal = Math.max(1, ...series.map((s) => (s.cbmCalls || 0) + (s.fallbackCalls || 0)))
  const width = 320
  const height = 74
  const barW = Math.max(3, Math.floor(width / series.length) - 2)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 74 }} role="img" aria-label="每小时 CBM 与回退调用趋势">
      {series.map((point, idx) => {
        const x = idx * (barW + 2)
        const cbmH = Math.round(((point.cbmCalls || 0) / maxVal) * (height - 10))
        const fbH = Math.round(((point.fallbackCalls || 0) / maxVal) * (height - 10))
        return (
          <g key={point.hour}>
            <rect x={x} y={height - fbH} width={barW} height={fbH} rx={1} fill="rgba(245,158,11,0.55)" />
            <rect x={x} y={height - fbH - cbmH} width={barW} height={cbmH} rx={1} fill="#22c55e" />
          </g>
        )
      })}
    </svg>
  )
}
