/**
 * P0 interactive popover anchored above the composer `代码缓存` button.
 * Handles all states: `not_installed`, `daemon_conflict`/`error`, `not_indexed`,
 * `partial`, and `ready` (with the `autoInject` toggle and session hit metrics).
 */
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BinarySetupBar } from './BinarySetupBar.jsx'
import { ScopeTreeList } from './ScopeTreeList.jsx'
import { StatusBadge } from './StatusBadge.jsx'
import { jobLabel, jobStateOf } from '../job-state.mjs'

/**
 * Render the anchored Code Cache popover via portal to avoid toolbar clipping.
 *
 * @param {object} props - Popover props.
 */
export function CachePopover({ open, anchorRect, data, api, onClose, onRefresh, onNavigate, onOpenGraph }) {
  const [mode, setMode] = useState('fast')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [showUpdateBar, setShowUpdateBar] = useState(false)
  const [jobs, setJobs] = useState([])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const repoRoot = data?.repoRoot
  useEffect(() => {
    if (!open || !repoRoot || !api?.call) return undefined
    let alive = true
    const loadJobs = async () => {
      try {
        const res = await api.call('cbm:projects.list', { refresh: false })
        if (!alive) return
        const mine = (res?.jobs || []).filter((j) => j.repoRoot === repoRoot)
        setJobs(mine)
      } catch {
        // Transient RPC errors keep the last known job state.
      }
    }
    void loadJobs()
    const timer = setInterval(() => { void loadJobs() }, 1000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [open, repoRoot, api])

  if (!open || !data) return null

  const kpis = data.sessionKpis || {}
  const binary = data.binary || {}
  const isReadyOrPartial = data.status === 'ready' || data.status === 'partial' || data.status === 'stale'
  const byTool = kpis.byToolCounts || {}

  const bottomPx = anchorRect ? Math.max(12, window.innerHeight - anchorRect.top + 8) : 64
  const leftPx = anchorRect ? Math.min(Math.max(12, anchorRect.left), window.innerWidth - 404) : 120

  const handleBuildIndex = async (targetRoot = data.repoRoot, force = false) => {
    setBusy(true)
    setFeedback('')
    try {
      await api.call('cbm:projects.index', { repoRoot: targetRoot, mode, force })
      setFeedback('已入队建立代码缓存，状态灯将变为琥珀色。')
      onRefresh?.()
    } catch (err) {
      setFeedback(`建索引失败：${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const handleRepairDaemon = async () => {
    setBusy(true)
    setFeedback('')
    try {
      const res = await api.call('cbm:daemon.repair', {})
      setFeedback(res.message || '已完成修复探测。')
      onRefresh?.()
    } catch (err) {
      setFeedback(`修复失败：${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const handleToggleInject = async (checked) => {
    try {
      await api.call('cbm:config.patchInject', { autoInject: checked, scope: 'global' })
      setFeedback(checked ? '已开启自动引导（无需斜杠命令）。' : '已关闭自动引导，恢复默认 grep/read。')
      onRefresh?.()
    } catch (err) {
      setFeedback(`切换失败：${err.message}`)
    }
  }

  const handleModeChange = async (routeMode) => {
    try {
      await api.call('cbm:config.patchMode', { routeMode })
      onRefresh?.()
    } catch (err) {
      setFeedback(`策略切换失败：${err.message}`)
    }
  }

  const handleMakeFull = async (workspaceRoot) => {
    setBusy(true)
    try {
      await api.call('cbm:scope.set', { workspaceRoot, mode: 'full' })
      setFeedback('已切换为全量缓存并排队建索引。')
      onRefresh?.()
    } catch (err) {
      setFeedback(`切换失败：${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const node = (
    <div
      className="cbm-popover"
      role="dialog"
      aria-label="代码缓存状态与快捷控制"
      style={{ left: leftPx, bottom: bottomPx }}
    >
      <div className="cbm-between" style={{ marginBottom: 8 }}>
        <div className="cbm-row">
          <strong style={{ fontSize: 13 }}>代码缓存</strong>
          <StatusBadge status={data.status} />
        </div>
        <button type="button" className="cbm-btn cbm-btn-sm" aria-label="关闭弹窗" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="cbm-muted cbm-mono" style={{ marginBottom: 6, wordBreak: 'break-all' }}>
        {data.repoRoot}
        {data.project ? ` · ${data.project}` : ''}
      </div>

      {binary.installed && (
        <div className="cbm-between" style={{ marginBottom: 8, fontSize: 11 }}>
          <span className="cbm-muted">
            引擎 v{binary.currentVersion || 'unknown'} · 缓存库：{data.cacheDir}
          </span>
          {binary.updateAvailable && (
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => setShowUpdateBar((v) => !v)}>
              <span className="cbm-update-dot" aria-hidden="true" />
              可更新 v{binary.latestVersion}
            </button>
          )}
        </div>
      )}

      {showUpdateBar && binary.updateAvailable && (
        <div className="cbm-card" style={{ padding: 8 }}>
          <BinarySetupBar mode="update" binary={binary} api={api} onDone={() => onRefresh?.()} />
        </div>
      )}

      {jobs.length > 0 && (
        <div className="cbm-card" style={{ padding: 8, marginBottom: 8 }} aria-live="polite">
          {jobs.map((job) => (
            <div key={job.taskId} className="cbm-job" data-job-state={jobStateOf(job)}>
              <div className="cbm-between">
                <span className="cbm-muted">后台任务{job.rebuild ? '（重建）' : ''}</span>
                <span>{jobLabel(job)}</span>
              </div>
              <div className="cbm-progress cbm-progress-indeterminate" role="progressbar" aria-label={`后台任务：${jobLabel(job)}`}>
                <span />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Red sub-state 1: not_installed */}
      {data.status === 'not_installed' && (
        <div className="cbm-banner-err">
          <div style={{ fontWeight: 600, marginBottom: 4 }}>未检测到 codebase-memory-mcp 引擎</div>
          <div style={{ fontSize: 11 }}>安装插件不会自动附带原生二进制。你可以生成提示词让 DSH 自动安装（默认带 --skip-config），或直接确认安装。</div>
          <BinarySetupBar mode="install" binary={binary} api={api} onDone={() => onRefresh?.()} />
        </div>
      )}

      {/* Red sub-state 2: daemon conflict / error / circuit */}
      {(data.status === 'daemon_conflict' || data.status === 'error' || data.status === 'circuit_open') && (
        <div className="cbm-banner-err">
          <div style={{ marginBottom: 6 }}>{data.issue?.message || '引擎当前异常或处于熔断保护中。'}</div>
          <button type="button" className="cbm-btn cbm-btn-primary cbm-btn-sm" disabled={busy} onClick={handleRepairDaemon}>
            一键清理旧 Daemon 并修复
          </button>
        </div>
      )}

      {/* Red sub-state 3: not_indexed */}
      {data.status === 'not_indexed' && (
        <div className="cbm-card">
          <div className="cbm-between" style={{ marginBottom: 8 }}>
            <span>当前目录尚未建立代码缓存</span>
            <span className="cbm-muted">{data.estimatedFiles || 0} 文件</span>
          </div>
          <div className="cbm-row">
            <select className="cbm-select" aria-label="索引模式" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="fast">fast 快速</option>
              <option value="moderate">moderate 推荐</option>
              <option value="full">full 完整</option>
            </select>
            <button type="button" className="cbm-btn cbm-btn-primary" disabled={busy} onClick={() => handleBuildIndex(data.repoRoot, false)}>
              立即建立缓存
            </button>
          </div>
          {data.scope?.children?.length > 0 && (
            <ScopeTreeList scope={data.scope} onIndexChild={(sub) => handleBuildIndex(sub, false)} />
          )}
        </div>
      )}

      {/* Ready / Partial / Stale view */}
      {isReadyOrPartial && (
        <>
          <div className="cbm-card">
            <div className="cbm-between" style={{ marginBottom: 6 }}>
              <label className="cbm-switch">
                <input
                  type="checkbox"
                  checked={Boolean(data.autoInject)}
                  onChange={(e) => handleToggleInject(e.target.checked)}
                />
                <span style={{ fontWeight: 600 }}>自动引导 DSH 使用缓存</span>
              </label>
              <select
                className="cbm-select"
                aria-label="引导强度"
                value={data.routeMode === 'soft_gate' ? 'soft_gate' : 'nudge'}
                disabled={!data.autoInject}
                onChange={(e) => handleModeChange(e.target.value)}
              >
                <option value="nudge">温和提醒</option>
                <option value="soft_gate">强引导</option>
              </select>
            </div>
            <div className="cbm-muted" style={{ fontSize: 11 }}>
              开启后无需手动输入斜杠命令，会在长会话检索决策点自动引导 DSH 优先走代码缓存；局部索引时仅对已覆盖目录生效。
            </div>
          </div>

          {(data.status === 'partial' || (data.scope && data.scope.scopeMode !== 'full')) && (
            <div className="cbm-card">
              <ScopeTreeList
                scope={data.scope}
                onIndexChild={(sub) => handleBuildIndex(sub, false)}
                onMakeFull={handleMakeFull}
              />
            </div>
          )}

          <div className="cbm-row cbm-wrap" style={{ marginBottom: 10 }}>
            <button type="button" className="cbm-btn cbm-btn-sm" disabled={busy} onClick={() => handleBuildIndex(data.repoRoot, false)}>
              增量更新
            </button>
            <button type="button" className="cbm-btn cbm-btn-sm" disabled={busy} onClick={() => handleBuildIndex(data.repoRoot, true)}>
              重建缓存
            </button>
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => { onOpenGraph?.(); onClose?.() }}>
              打开图谱 ↗
            </button>
          </div>
        </>
      )}

      {/* Session usage metrics — always visible so user sees whether cache is used */}
      <div className="cbm-card" style={{ marginBottom: 8 }}>
        <div className="cbm-between" style={{ marginBottom: 4 }}>
          <span style={{ fontWeight: 600 }}>本会话缓存使用率</span>
          <span className="cbm-mono">{kpis.adoptionRate || 0}%</span>
        </div>
        <div className="cbm-progress" style={{ marginBottom: 8 }}>
          <span style={{ width: `${Math.min(100, kpis.adoptionRate || 0)}%` }} />
        </div>
        <div className="cbm-grid-2" style={{ fontSize: 11 }}>
          <div>命中 CBM：<strong>{kpis.cbmCalls || 0}</strong></div>
          <div>回退 grep/read：<strong>{kpis.fallbackCalls || 0}</strong></div>
          <div>引导转化率：<strong>{kpis.conversionRate || 0}%</strong></div>
          <div>估算节省：<strong>~{kpis.estimatedTokensSaved || 0}</strong> tok</div>
          <div>图谱规模：<strong>{data.nodes || 0}</strong> 节点</div>
          <div>关系边：<strong>{data.edges || 0}</strong> 边</div>
        </div>
        <div className="cbm-muted" style={{ marginTop: 6, fontSize: 11 }}>
          搜索 {byTool.cbm_search || 0} · 大纲 {byTool.cbm_outline || 0} · 片段 {byTool.cbm_snippet || 0} · 调用链 {byTool.cbm_trace || 0}
        </div>
      </div>

      {feedback && <div className="cbm-banner-warn" style={{ marginBottom: 8, fontSize: 11 }}>{feedback}</div>}

      <div className="cbm-between">
        <div className="cbm-row">
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => { onNavigate?.('cbm-overview'); onClose?.() }}>
            总览
          </button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => { onNavigate?.('cbm-projects'); onClose?.() }}>
            索引管理
          </button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => { onNavigate?.('cbm-metrics'); onClose?.() }}>
            统计
          </button>
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => { onNavigate?.('cbm-logs'); onClose?.() }}>
            日志
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' && document.body
    ? createPortal(node, document.body)
    : node
}
