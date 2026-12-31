/**
 * P0 composer toolbar button mounted into `conversation.input.left`.
 * Shows semantic cache status dot (red / amber / half-green / green / gray),
 * lightweight update indicator, and opens `CachePopover` on click.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CachePopover } from './CachePopover.jsx'

const DOT_CLASS = {
  red: 'cbm-dot-red',
  amber: 'cbm-dot-amber',
  partial_green: 'cbm-dot-partial',
  green: 'cbm-dot-green',
  gray: 'cbm-dot-gray',
}

/**
 * Render the compact composer `代码缓存` button and its anchored popover.
 *
 * @param {{ api: object, cwd?: string, sessionId?: string, compact?: boolean, onNavigate?: Function, onOpenGraph?: Function }} props
 */
export function ComposerCacheButton({ api, cwd, sessionId, compact = false, onNavigate, onOpenGraph }) {
  const btnRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [anchorRect, setAnchorRect] = useState(null)
  const [data, setData] = useState(null)

  const load = useCallback(async () => {
    try {
      const res = await api.call('cbm:badge.status', { cwd, sessionId })
      setData(res)
    } catch {
      // Keep last known badge state silently on transient reconnects.
    }
  }, [api, cwd, sessionId])

  useEffect(() => {
    void load()
    const off = api.subscribe(() => { void load() })
    const timer = setInterval(() => { void load() }, 15_000)
    return () => {
      off?.()
      clearInterval(timer)
    }
  }, [api, load])

  const handleToggle = () => {
    if (btnRef.current) {
      setAnchorRect(btnRef.current.getBoundingClientRect())
    }
    setOpen((prev) => {
      if (!prev) void load()
      return !prev
    })
  }

  const color = data?.color || 'gray'
  const statusLabel = data?.status === 'partial' && data?.scope
    ? `局部 ${data.scope.coveredCount}/${data.scope.totalChildren}`
    : data?.status === 'not_installed'
      ? '未安装'
      : data?.status === 'not_indexed'
        ? '未建立'
        : data?.status === 'ready'
          ? '已就绪'
          : data?.status === 'indexing' || data?.status === 'updating'
            ? '索引中'
            : ''

  const tooltip = data
    ? `${data.repoRoot || ''} · ${data.project || '未建库'} · ${data.nodes || 0} 节点 · 采纳率 ${data.sessionKpis?.adoptionRate || 0}%`
    : '代码缓存状态'

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="cbm-btn"
        title={tooltip}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={handleToggle}
      >
        <span className={`cbm-dot ${DOT_CLASS[color] || 'cbm-dot-gray'}`} aria-hidden="true" />
        {!compact && <span>代码缓存{statusLabel ? `：${statusLabel}` : ''}</span>}
        {data?.binary?.updateAvailable && <span className="cbm-update-dot" title={`可更新至 v${data.binary.latestVersion}`} />}
      </button>

      <CachePopover
        open={open}
        anchorRect={anchorRect}
        data={data}
        api={api}
        onClose={() => setOpen(false)}
        onRefresh={load}
        onNavigate={onNavigate}
        onOpenGraph={onOpenGraph}
      />
    </>
  )
}
