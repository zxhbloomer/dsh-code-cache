/**
 * Shared top navigation header for P1–P4 right-sidebar tabs, including quick
 * links to P5 (CBM Lens Browser Tab) and P6 (Settings).
 */
import React from 'react'

const TABS = [
  { kind: 'cbm-overview', label: '总览' },
  { kind: 'cbm-projects', label: '索引管理' },
  { kind: 'cbm-metrics', label: '命中与提速' },
  { kind: 'cbm-logs', label: '日志排错' },
]

/**
 * Render unified navigation across all Code Cache views.
 *
 * @param {{ active: string, onNavigate: Function, onOpenGraph?: Function, onOpenSettings?: Function }} props
 */
export function NavHeader({ active, onNavigate, onOpenGraph, onOpenSettings }) {
  return (
    <nav className="cbm-nav" aria-label="代码缓存页面导航">
      {TABS.map((tab) => (
        <button
          key={tab.kind}
          type="button"
          className={`cbm-nav-tab ${active === tab.kind ? 'active' : ''}`}
          aria-current={active === tab.kind ? 'page' : undefined}
          onClick={() => onNavigate?.(tab.kind)}
        >
          {tab.label}
        </button>
      ))}
      <button type="button" className="cbm-nav-tab" onClick={() => onOpenGraph?.()}>
        图谱 ↗
      </button>
      <button type="button" className="cbm-nav-tab" onClick={() => onOpenSettings?.()}>
        设置 ⚙
      </button>
    </nav>
  )
}
