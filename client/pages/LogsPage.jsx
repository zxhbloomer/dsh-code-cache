/**
 * P4 Structured Logs & Diagnostics page (`cbm-logs`) — live event following,
 * multi-facet filtering, detail inspector, error signature aggregation, and
 * interactive source/scope rule tester.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { NavHeader } from '../components/NavHeader.jsx'
import { RuleTester } from '../components/RuleTester.jsx'

/**
 * Render P4 Structured Logs & Troubleshooting tab.
 *
 * @param {{ api: object, onNavigate: Function, onOpenGraph?: Function, onOpenSettings?: Function }} props
 */
export function LogsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [items, setItems] = useState([])
  const [errorSigs, setErrorSigs] = useState([])
  const [totalBytes, setTotalBytes] = useState(0)
  const [level, setLevel] = useState('')
  const [eventFilter, setEventFilter] = useState('')
  const [query, setQuery] = useState('')
  const [follow, setFollow] = useState(true)
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setError('')
      const res = await api.call('cbm:logs.query', {
        limit: 120,
        levels: level ? [level] : undefined,
        events: eventFilter ? [eventFilter] : undefined,
        q: query || undefined,
      })
      setItems(res.items || [])
      setErrorSigs(res.errorSignatures || [])
      setTotalBytes(res.totalBytes || 0)
    } catch (err) {
      setError(err.message)
    }
  }, [api, level, eventFilter, query])

  useEffect(() => {
    void load()
    if (!follow) return undefined
    const off = api.subscribe(() => { void load() })
    return () => off?.()
  }, [api, follow, load])

  const handleClear = async (rotate) => {
    try {
      setError('')
      await api.call('cbm:logs.clear', { rotate })
      setSelected(null)
      void load()
    } catch (err) {
      setError(`操作失败：${err.message}`)
    }
  }

  return (
    <main className="cbm-page">
      <NavHeader active="cbm-logs" onNavigate={onNavigate} onOpenGraph={onOpenGraph} onOpenSettings={onOpenSettings} />

      {error && <div className="cbm-banner-err">{error}</div>}

      <section className="cbm-card cbm-row cbm-wrap">
        <select className="cbm-select" aria-label="日志级别" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">全部级别</option>
          <option value="error">error</option>
          <option value="warn">warn</option>
          <option value="info">info</option>
          <option value="debug">debug</option>
        </select>
        <select className="cbm-select" aria-label="事件前缀" value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
          <option value="">全部事件</option>
          <option value="index.">index.*</option>
          <option value="watcher.">watcher.*</option>
          <option value="tool.">tool.*</option>
          <option value="nudge.">nudge.*</option>
          <option value="gate.">gate.*</option>
          <option value="correction.">correction.*</option>
          <option value="daemon.">daemon.*</option>
          <option value="binary.">binary.*</option>
          <option value="scope.">scope.*</option>
        </select>
        <input type="text" className="cbm-input" placeholder="关键词筛选" value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: 1, minWidth: 110 }} />
        <label className="cbm-switch">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          <span>实时</span>
        </label>
        <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleClear(true)}>轮转</button>
        <button type="button" className="cbm-btn cbm-btn-danger cbm-btn-sm" onClick={() => handleClear(false)}>清空</button>
      </section>

      <RuleTester api={api} />

      {errorSigs.length > 0 && (
        <section className="cbm-card">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>错误签名聚合</div>
          {errorSigs.slice(0, 8).map((s) => (
            <div key={s.sig} className="cbm-between" style={{ padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <span className="cbm-mono">{s.sig}</span>
              <span className="cbm-muted">{s.count} 次 · 已纠错 {s.correctionsSent}</span>
            </div>
          ))}
        </section>
      )}

      <section className="cbm-card">
        <div className="cbm-between" style={{ marginBottom: 6 }}>
          <strong>结构化事件流（{items.length} 条）</strong>
          <span className="cbm-muted">文件大小：{Math.round(totalBytes / 1024)} KB</span>
        </div>
        {items.length === 0 ? (
          <div className="cbm-muted">暂无匹配日志。</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="cbm-log-item" onClick={() => setSelected(item)}>
              <div className="cbm-between">
                <span className="cbm-mono">[{item.level}] {item.event}</span>
                <span className="cbm-muted" style={{ fontSize: 10 }}>{item.ts?.slice(11, 19)}</span>
              </div>
              <div className="cbm-muted">{item.summary}</div>
            </div>
          ))
        )}
      </section>

      {selected && (
        <section className="cbm-card">
          <div className="cbm-between" style={{ marginBottom: 4 }}>
            <strong>事件详情（已脱敏）</strong>
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => setSelected(null)}>关闭</button>
          </div>
          <pre className="cbm-pre cbm-mono">{JSON.stringify(selected, null, 2)}</pre>
        </section>
      )}
    </main>
  )
}
