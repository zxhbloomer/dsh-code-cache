/**
 * P1 Overview page (`cbm-overview`) — real-time daemon health, dual versions,
 * active repo status, 4 session KPIs, mode switch, and latest decision events.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { BinarySetupBar } from '../components/BinarySetupBar.jsx'
import { NavHeader } from '../components/NavHeader.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'

/**
 * Render P1 Real-Time Overview tab inside the DSH right sidebar.
 *
 * @param {{ api: object, onNavigate: Function, onOpenGraph?: Function, onOpenSettings?: Function }} props
 */
export function OverviewPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [showUpdate, setShowUpdate] = useState(false)

  const load = useCallback(async () => {
    try {
      setError('')
      const res = await api.call('cbm:overview', {})
      setData(res)
    } catch (err) {
      setError(err.message)
    }
  }, [api])

  useEffect(() => {
    void load()
    const off = api.subscribe(() => { void load() })
    return () => off?.()
  }, [api, load])

  const daemon = data?.daemon || {}
  const repo = data?.activeRepo || {}
  const kpis = data?.sessionKpis || {}
  const cfg = data?.configSummary || {}

  const handleMode = async (routeMode) => {
    try {
      setError('')
      await api.call('cbm:config.patchMode', { routeMode })
      void load()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleInject = async (autoInject) => {
    try {
      setError('')
      await api.call('cbm:config.patchInject', { autoInject, scope: 'global' })
      void load()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleIndex = async (mode, force = false) => {
    if (!repo.repoRoot) return
    try {
      setError('')
      await api.call('cbm:projects.index', { repoRoot: repo.repoRoot, mode, force })
      void load()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleRepair = async () => {
    try {
      setError('')
      await api.call('cbm:daemon.repair', {})
      void load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="cbm-page">
      <NavHeader active="cbm-overview" onNavigate={onNavigate} onOpenGraph={onOpenGraph} onOpenSettings={onOpenSettings} />

      {error && <div className="cbm-banner-err">{error}</div>}

      {!daemon.available && (
        <div className="cbm-banner-err">
          <strong>未安装 codebase-memory-mcp 引擎</strong>
          <BinarySetupBar mode="install" api={api} onDone={load} />
        </div>
      )}

      {daemon.circuit?.open && (
        <div className="cbm-banner-warn cbm-between">
          <span>熔断器已开启（连续失败 {daemon.circuit.consecutiveFailures} 次），当前自动放行默认 grep/read。</span>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={handleRepair}>重置并修复</button>
        </div>
      )}

      <section className="cbm-card">
        <div className="cbm-between" style={{ marginBottom: 6 }}>
          <div className="cbm-row">
            <StatusBadge
              status={daemon.available ? (daemon.running ? 'ready' : 'stale') : 'not_installed'}
              label={!daemon.available ? '引擎未安装' : (daemon.running ? 'Daemon 运行中' : 'Daemon 未启动')}
            />
            <span className="cbm-muted">插件 v{data?.pluginVersion || '1.0.0'} · 引擎 v{daemon.version || '—'}</span>
          </div>
          {daemon.updateAvailable && (
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => setShowUpdate((v) => !v)}>
              <span className="cbm-update-dot" aria-hidden="true" /> 可更新 v{daemon.latestVersion}
            </button>
          )}
        </div>
        <div className="cbm-muted cbm-mono" style={{ wordBreak: 'break-all' }}>{daemon.exePath || '未找到可执行文件'}</div>
        {showUpdate && daemon.updateAvailable && (
          <BinarySetupBar mode="update" binary={daemon} api={api} onDone={load} />
        )}
      </section>

      <section className="cbm-card">
        <div className="cbm-between" style={{ marginBottom: 6 }}>
          <strong>当前仓库</strong>
          <StatusBadge status={repo.status || 'not_indexed'} />
        </div>
        <div className="cbm-mono cbm-muted" style={{ marginBottom: 6, wordBreak: 'break-all' }}>
          {repo.repoRoot || '—'} {repo.project ? `(${repo.project})` : ''}
        </div>
        <div className="cbm-muted" style={{ marginBottom: 8 }}>
          模式：{repo.mode || '—'} · 节点：{repo.nodes || 0} · 边：{repo.edges || 0} · Watcher：{repo.watcherActive ? '活跃' : '未激活'}
        </div>
        <div className="cbm-row cbm-wrap">
          <button type="button" className="cbm-btn cbm-btn-primary cbm-btn-sm" onClick={() => handleIndex('fast', false)}>立即索引 (fast)</button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleIndex('moderate', true)}>重建 (moderate)</button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => onOpenGraph?.()}>打开图谱</button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={handleRepair}>修复 Daemon</button>
        </div>
      </section>

      <section className="cbm-grid-4" style={{ marginBottom: 10 }}>
        <div className="cbm-kpi">
          <div className="cbm-kpi-label">CBM 采纳率</div>
          <div className="cbm-kpi-value">{kpis.adoptionRate || 0}%</div>
        </div>
        <div className="cbm-kpi">
          <div className="cbm-kpi-label">引导转化率</div>
          <div className="cbm-kpi-value">{kpis.conversionRate || 0}%</div>
        </div>
        <div className="cbm-kpi">
          <div className="cbm-kpi-label">估算节省 Token</div>
          <div className="cbm-kpi-value">~{kpis.estimatedTokensSaved || 0}</div>
        </div>
        <div className="cbm-kpi">
          <div className="cbm-kpi-label">CBM 命中 / 回退</div>
          <div className="cbm-kpi-value">{kpis.cbmCalls || 0} / {kpis.fallbackCalls || 0}</div>
        </div>
      </section>

      <section className="cbm-card cbm-between cbm-wrap">
        <label className="cbm-switch">
          <input type="checkbox" checked={Boolean(cfg.autoInject)} onChange={(e) => handleInject(e.target.checked)} />
          <span>自动引导 DSH 使用缓存</span>
        </label>
        <div className="cbm-row">
          {['observe', 'nudge', 'soft_gate'].map((mode) => (
            <button
              key={mode}
              type="button"
              className={`cbm-btn cbm-btn-sm ${cfg.routeMode === mode ? 'cbm-btn-primary' : ''}`}
              onClick={() => handleMode(mode)}
            >
              {mode === 'observe' ? '仅记录' : mode === 'nudge' ? '温和提醒' : '强引导'}
            </button>
          ))}
        </div>
      </section>

      <section className="cbm-card">
        <div className="cbm-between" style={{ marginBottom: 6 }}>
          <strong>最近决策事件（最新 15 条）</strong>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => onNavigate('cbm-logs')}>全部日志</button>
        </div>
        {(data?.recentEvents || []).length === 0 ? (
          <div className="cbm-muted">暂无事件记录。</div>
        ) : (
          (data.recentEvents || []).map((ev) => (
            <div key={ev.id} className="cbm-log-item" onClick={() => onNavigate('cbm-logs')}>
              <div className="cbm-between">
                <span className="cbm-mono">{ev.event}</span>
                <span className="cbm-muted" style={{ fontSize: 10 }}>{ev.durationMs != null ? `${ev.durationMs}ms` : ''}</span>
              </div>
              <div className="cbm-muted" style={{ fontSize: 11 }}>{ev.summary}</div>
            </div>
          ))
        )}
      </section>
    </main>
  )
}
