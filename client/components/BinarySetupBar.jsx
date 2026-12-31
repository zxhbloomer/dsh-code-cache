/**
 * Dual-track binary install and safe update widget offering either a
 * ready-to-send DSH prompt or explicit confirmed direct execution.
 */
import React, { useState } from 'react'

/**
 * Render install or update controls with prompt copy/preview and progress logs.
 *
 * @param {{ mode: 'install'|'update', binary?: object, api: object, onDone?: Function }} props
 */
export function BinarySetupBar({ mode, binary = {}, api, onDone }) {
  const [busy, setBusy] = useState(false)
  const [promptText, setPromptText] = useState('')
  const [copied, setCopied] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [logs, setLogs] = useState([])
  const [confirmDirect, setConfirmDirect] = useState(false)

  const handleLoadPrompt = async () => {
    try {
      const res = await api.call('cbm:binary.prompt', { action: mode })
      setPromptText(res.prompt || '')
      setCopied(false)
    } catch (err) {
      setStatusMsg(`生成提示词失败：${err.message}`)
    }
  }

  const handleCopyPrompt = async () => {
    if (!promptText) return
    try {
      await navigator.clipboard?.writeText(promptText)
      setCopied(true)
    } catch {
      setStatusMsg('请手动选中下方文本框复制提示词。')
    }
  }

  const handleDirectRun = async () => {
    setBusy(true)
    setConfirmDirect(false)
    setStatusMsg(mode === 'install' ? '正在安全下载安装（--skip-config）…' : '正在停 Daemon 并安全升级…')
    try {
      const channel = mode === 'install' ? 'cbm:binary.install' : 'cbm:binary.update'
      const res = await api.call(channel, { confirm: true, method: 'script' })
      setLogs(Array.isArray(res.logTail) ? res.logTail : [])
      setStatusMsg(res.ok ? (mode === 'install' ? '安装完成并已热重连！' : res.message || '更新完成！') : (res.message || '操作未完全成功，建议改用提示词方式。'))
      onDone?.(res)
    } catch (err) {
      setStatusMsg(`执行失败：${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ marginTop: 8 }}>
      <div className="cbm-row cbm-wrap">
        <button type="button" className="cbm-btn cbm-btn-primary cbm-btn-sm" disabled={busy} onClick={handleLoadPrompt}>
          {mode === 'install' ? '生成自动安装提示词' : '生成安全更新提示词'}
        </button>
        {!confirmDirect ? (
          <button type="button" className="cbm-btn cbm-btn-sm" disabled={busy} onClick={() => setConfirmDirect(true)}>
            {mode === 'install' ? '直接下载安装' : '一键安全更新'}
          </button>
        ) : (
          <button type="button" className="cbm-btn cbm-btn-danger cbm-btn-sm" disabled={busy} onClick={handleDirectRun}>
            确认执行（--skip-config）
          </button>
        )}
        {mode === 'update' && String(binary.releaseUrl || '').startsWith('https://github.com/') && (
          <a href={binary.releaseUrl} target="_blank" rel="noreferrer" className="cbm-muted" style={{ fontSize: 11 }}>
            查看 Release ↗
          </a>
        )}
      </div>

      {statusMsg && <div className="cbm-muted" style={{ marginTop: 6 }}>{statusMsg}</div>}

      {promptText && (
        <div style={{ marginTop: 8 }}>
          <div className="cbm-between" style={{ marginBottom: 4 }}>
            <span className="cbm-muted">发送给 DSH 对话框执行：</span>
            <button type="button" className="cbm-btn cbm-btn-sm" onClick={handleCopyPrompt}>
              {copied ? '已复制' : '复制提示词'}
            </button>
          </div>
          <pre className="cbm-pre cbm-mono" style={{ maxHeight: 150, overflowY: 'auto' }}>{promptText}</pre>
        </div>
      )}

      {logs.length > 0 && (
        <pre className="cbm-pre cbm-mono" style={{ marginTop: 6, maxHeight: 110, overflowY: 'auto' }}>
          {logs.join('\n')}
        </pre>
      )}
    </div>
  )
}
