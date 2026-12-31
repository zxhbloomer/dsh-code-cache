/**
 * P2 Projects & Index Management page (`cbm-projects`) — repository table,
 * manual add/index, partial `.cbmignore` scope controls, disk usage, queue,
 * and daemon self-healing controls.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { NavHeader } from '../components/NavHeader.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { jobLabel, jobStateOf } from '../job-state.mjs'

/**
 * Format byte count into a short human-readable string.
 *
 * @param {number} [bytes=0] - Raw byte count.
 * @returns {string} Formatted size string.
 */
function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Render P2 Index & Repository Management tab.
 *
 * @param {{ api: object, onNavigate: Function, onOpenGraph?: Function, onOpenSettings?: Function }} props
 */
export function ProjectsPage({ api, onNavigate, onOpenGraph, onOpenSettings }) {
  const [data, setData] = useState(null)
  const [filter, setFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [newPath, setNewPath] = useState('')
  const [newMode, setNewMode] = useState('fast')
  const [persistence, setPersistence] = useState(false)
  const [excludeInput, setExcludeInput] = useState('')
  const [detailText, setDetailText] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async (refresh = false) => {
    try {
      setError('')
      const res = await api.call('cbm:projects.list', {
        refresh,
        filter: filter || undefined,
        status: statusFilter || undefined,
      })
      setData(res)
    } catch (err) {
      setError(err.message)
    }
  }, [api, filter, statusFilter])

  useEffect(() => {
    void load(false)
    const off = api.subscribe(() => { void load(false) })
    return () => off?.()
  }, [api, load])

  const handleAddIndex = async (e) => {
    e.preventDefault()
    if (!newPath.trim()) return
    try {
      setError('')
      await api.call('cbm:projects.index', {
        repoRoot: newPath.trim(),
        mode: newMode,
        persistence,
        force: true,
      })
      setNewPath('')
      void load(true)
    } catch (err) {
      setError(`建立索引失败：${err.message}`)
    }
  }

  const handleProjectAction = async (repoRoot, action) => {
    try {
      setError('')
      if (action === 'update') {
        await api.call('cbm:projects.index', { repoRoot, mode: 'fast' })
      } else if (action === 'rebuild') {
        await api.call('cbm:projects.index', { repoRoot, mode: 'moderate', force: true, rebuild: true })
      } else if (action === 'changes') {
        const res = await api.call('cbm:projects.changes', { repoRoot })
        setDetailText(`变更影响 (${repoRoot})：\n${res.raw || '无变更'}`)
      } else if (action === 'coverage') {
        const res = await api.call('cbm:projects.coverage', { repoRoot })
        setDetailText(`覆盖率 (${repoRoot})：\n${res.raw || '暂无数据'}`)
      } else if (action === 'allow') {
        await api.call('cbm:projects.setOverride', { repoRoot, autoIndexOverride: 'allow' })
      } else if (action === 'remove') {
        await api.call('cbm:projects.remove', { repoRoot })
      } else if (action === 'exclude' && excludeInput.trim()) {
        await api.call('cbm:scope.set', {
          workspaceRoot: repoRoot,
          mode: 'partial_cbmignore',
          excludeDirs: excludeInput.split(',').map((s) => s.trim()).filter(Boolean),
          hideInGitExclude: true,
        })
        setExcludeInput('')
      }
      void load(true)
    } catch (err) {
      setError(`操作失败：${err.message}`)
    }
  }

  const summary = data?.summary || {}
  const usage = data?.cacheUsage || {}

  return (
    <main className="cbm-page">
      <NavHeader active="cbm-projects" onNavigate={onNavigate} onOpenGraph={onOpenGraph} onOpenSettings={onOpenSettings} />

      {error && <div className="cbm-banner-err">{error}</div>}

      <section className="cbm-card cbm-between cbm-wrap">
        <div>
          总计 <strong>{summary.total || 0}</strong> · 就绪 <strong>{summary.ready || 0}</strong> · 局部 <strong>{summary.partial || 0}</strong> · 待刷新 <strong>{summary.stale || 0}</strong> · 异常/跳过 <strong>{summary.errorOrSkipped || 0}</strong>
        </div>
        <div className="cbm-muted">缓存占用：{formatBytes(usage.bytes)} ({usage.files || 0} 文件)</div>
      </section>

      <form onSubmit={handleAddIndex} className="cbm-card">
        <div style={{ fontWeight: 600, marginBottom: 6 }}>手动添加并建立索引</div>
        <div className="cbm-row cbm-wrap">
          <input
            type="text"
            className="cbm-input cbm-mono"
            style={{ flex: 1, minWidth: 160 }}
            placeholder="绝对路径，如 D:\\2026_project\\00_scm"
            aria-label="仓库绝对路径"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
          />
          <select className="cbm-select" aria-label="索引模式" value={newMode} onChange={(e) => setNewMode(e.target.value)}>
            <option value="fast">fast</option>
            <option value="moderate">moderate</option>
            <option value="full">full</option>
          </select>
          <label className="cbm-switch">
            <input type="checkbox" checked={persistence} onChange={(e) => setPersistence(e.target.checked)} />
            <span>persistence</span>
          </label>
          <button type="submit" className="cbm-btn cbm-btn-primary cbm-btn-sm">建立索引</button>
        </div>
      </form>

      <section className="cbm-card">
        <div className="cbm-between cbm-wrap" style={{ marginBottom: 8 }}>
          <div className="cbm-row">
            <input type="text" className="cbm-input" placeholder="搜索路径或 project" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <select className="cbm-select" aria-label="按状态筛选" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部状态</option>
              <option value="ready">已就绪</option>
              <option value="partial">局部缓存</option>
              <option value="stale">待刷新</option>
              <option value="skipped">已跳过</option>
              <option value="error">异常</option>
            </select>
          </div>
          <div className="cbm-row">
            <input
              type="text"
              className="cbm-input"
              placeholder="排除目录（逗号分隔）"
              value={excludeInput}
              onChange={(e) => setExcludeInput(e.target.value)}
              style={{ width: 150 }}
            />
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => load(true)}>刷新全部</button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="cbm-table">
            <thead>
              <tr>
                <th>仓库 / Project</th>
                <th>状态 / 范围</th>
                <th>规模</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {(data?.projects || []).map((p) => (
                <tr key={p.repoRoot}>
                  <td>
                    <div className="cbm-mono" style={{ wordBreak: 'break-all' }}>{p.repoRoot}</div>
                    <div className="cbm-muted">{p.project}{p.isWorktree ? ' · worktree' : ''}</div>
                    {(p.lastError || p.skipReason) && <div style={{ color: '#fca5a5' }}>{p.lastError || p.skipReason}</div>}
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                    <div className="cbm-muted">{p.scopeMode || 'full'}</div>
                  </td>
                  <td className="cbm-mono">
                    {p.nodes || 0} 节点<br />{p.edges || 0} 边
                  </td>
                  <td>
                    <div className="cbm-row cbm-wrap">
                      <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'update')}>更新</button>
                      <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'rebuild')}>重建</button>
                      <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'changes')}>变更</button>
                      <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'coverage')}>覆盖率</button>
                      {excludeInput.trim() && (
                        <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'exclude')}>排除</button>
                      )}
                      {p.status === 'skipped' && (
                        <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'allow')}>强制放行</button>
                      )}
                      <button type="button" className="cbm-btn cbm-btn-danger cbm-btn-sm" onClick={() => handleProjectAction(p.repoRoot, 'remove')}>移除</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {detailText && (
        <section className="cbm-card">
          <div className="cbm-between" style={{ marginBottom: 4 }}>
            <strong>检查结果</strong>
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => setDetailText('')}>关闭</button>
          </div>
          <pre className="cbm-pre cbm-mono">{detailText}</pre>
        </section>
      )}

      <section className="cbm-card">
        <strong>后台任务（{(data?.jobs || []).filter((j) => jobStateOf(j) !== 'succeeded').length || 0} 排队或进行中）· 最近任务</strong>
        {(data?.jobs || []).map((j) => (
          <div key={j.taskId} className="cbm-job" data-job-state={jobStateOf(j)}>
            <div className="cbm-between">
              <span className="cbm-mono">{j.repoRoot} ({j.mode}/{j.source}{j.rebuild ? '/重建' : ''})</span>
              <span className="cbm-muted">{jobLabel(j)}</span>
            </div>
            {jobStateOf(j) !== 'succeeded' && (
              <div className="cbm-progress cbm-progress-indeterminate" role="progressbar" aria-label={`${j.repoRoot}：${jobLabel(j)}`}>
                <span />
              </div>
            )}
          </div>
        ))}
        {(data?.history || []).length === 0 ? (
          <div className="cbm-muted" style={{ marginTop: 4 }}>暂无已完成任务。</div>
        ) : (
          (data.history || []).slice(0, 10).map((t) => (
            <div key={t.taskId} className="cbm-between" style={{ padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <span className="cbm-mono">{t.repoRoot} ({t.mode}/{t.source}{t.rebuild ? '/重建' : ''})</span>
              <span className="cbm-muted">{jobLabel(t)} · {t.status} · {t.durationMs || 0}ms</span>
            </div>
          ))
        )}
      </section>
    </main>
  )
}
