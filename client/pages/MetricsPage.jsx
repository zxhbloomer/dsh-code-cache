/**
 * P3 Metrics & Speedup Observation page (`cbm-metrics`) — adoption funnel,
 * P50/P95 latency bars, token savings, hotspot leaks, mode A/B comparison,
 * hourly trend, and JSON/CSV export.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { FunnelChart } from '../components/FunnelChart.jsx'
import { LatencyChart } from '../components/LatencyChart.jsx'
import { NavHeader } from '../components/NavHeader.jsx'
import { TrendChart } from '../components/TrendChart.jsx'

/**
 * Trigger a browser file download from an in-memory text payload.
 *
 * @param {string} filename - Suggested file name.
 * @param {string} mime - MIME content type.
 * @param {string} content - Raw text payload.
 */
function downloadBlob(filename, mime, content) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Render P3 Hit Rate & Speedup Observability tab.
 *
 * @param {{ api: object, onNavigate: Function, onOpenGraph?: Function, onOpenSettings?: Function }} props
 */
export function MetricsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState(null)
  const [range, setRange] = useState('all')
  const [confirmReset, setConfirmReset] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setError('')
      const res = await api.call('cbm:metrics.query', { range })
      setData(res)
    } catch (err) {
      setError(err.message)
    }
  }, [api, range])

  useEffect(() => {
    void load()
  }, [load])

  const handleExport = async (format) => {
    try {
      setError('')
      const res = await api.call('cbm:metrics.export', { format, range })
      downloadBlob(res.filename, res.mime, res.content)
    } catch (err) {
      setError(`导出失败：${err.message}`)
    }
  }

  const handleReset = async () => {
    try {
      setError('')
      await api.call('cbm:metrics.reset', { confirm: true })
      setConfirmReset(false)
      void load()
    } catch (err) {
      setError(`重置失败：${err.message}`)
    }
  }

  return (
    <main className="cbm-page">
      <NavHeader active="cbm-metrics" onNavigate={onNavigate} onOpenGraph={onOpenGraph} onOpenSettings={onOpenSettings} />

      {error && <div className="cbm-banner-err">{error}</div>}

      <section className="cbm-card cbm-between cbm-wrap">
        <div className="cbm-row">
          <select className="cbm-select" aria-label="统计范围" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="session">当前会话</option>
            <option value="24h">24 小时</option>
            <option value="7d">7 天</option>
            <option value="30d">30 天</option>
            <option value="all">全部</option>
          </select>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={load}>刷新</button>
        </div>
        <div className="cbm-row">
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleExport('json')}>导出 JSON</button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleExport('csv')}>导出 CSV</button>
          {!confirmReset ? (
            <button type="button" className="cbm-btn cbm-btn-danger cbm-btn-sm" onClick={() => setConfirmReset(true)}>重置</button>
          ) : (
            <button type="button" className="cbm-btn cbm-btn-danger cbm-btn-sm" onClick={handleReset}>确认清空</button>
          )}
        </div>
      </section>

      <section className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>采纳率与引导转化漏斗</div>
        <FunnelChart funnel={data?.funnel} />
      </section>

      <section className="cbm-card">
        <div className="cbm-between" style={{ marginBottom: 6 }}>
          <strong>上下文与 Token 节省估算</strong>
          <span className="cbm-mono">~{data?.savings?.estimatedTokensSaved || 0} tokens</span>
        </div>
        <div className="cbm-muted">{data?.savings?.note || '估算值按 chars/4 计算'}</div>
      </section>

      <section className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>工具耗时对比（P50 / P95）</div>
        <LatencyChart items={data?.latency || []} />
      </section>

      <section className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 6 }}>每小时调用趋势（绿=CBM，琥珀=回退）</div>
        <TrendChart series={data?.series || []} />
      </section>

      <section className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 6 }}>路由模式对比</div>
        <table className="cbm-table">
          <thead>
            <tr>
              <th>模式</th>
              <th>采纳率</th>
              <th>转化率</th>
              <th>报错数</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(data?.byMode || {}).map(([mode, b]) => (
              <tr key={mode}>
                <td className="cbm-mono">{mode}</td>
                <td>{b.adoptionRate}%</td>
                <td>{b.conversionRate}%</td>
                <td>{b.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 6 }}>热点泄漏榜（已覆盖但仍用 grep/read）</div>
        {(data?.hotspots || []).length === 0 ? (
          <div className="cbm-muted">暂无热点泄漏。</div>
        ) : (
          (data.hotspots || []).map((spot, idx) => (
            <div key={`${spot.target}-${idx}`} className="cbm-between" style={{ padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <span className="cbm-mono">{spot.tool} · {spot.target}</span>
              <span className="cbm-muted">{spot.count} 次{spot.lastNudged ? ' · 已提醒' : ''}</span>
            </div>
          ))
        )}
      </section>
    </main>
  )
}
