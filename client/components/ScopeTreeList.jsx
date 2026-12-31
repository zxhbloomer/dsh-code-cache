/**
 * Displays partial/full index scope coverage across nested sub-repositories
 * and `.cbmignore` exclusions so users never mistake a partial cache for full.
 */
import React from 'react'
import { StatusBadge } from './StatusBadge.jsx'

/**
 * Render workspace scope children and excluded directory summary.
 *
 * @param {{ scope: object, onIndexChild?: Function, onMakeFull?: Function }} props
 */
export function ScopeTreeList({ scope, onIndexChild, onMakeFull }) {
  if (!scope) return null
  const children = Array.isArray(scope.children) ? scope.children : []
  const excluded = Array.isArray(scope.excludedDirs) ? scope.excludedDirs : []
  const pct = Math.round((scope.coverageRatio || 0) * 100)

  return (
    <div style={{ marginTop: 8 }}>
      <div className="cbm-between" style={{ marginBottom: 4 }}>
        <span style={{ fontWeight: 500 }}>
          索引范围：{scope.scopeMode === 'full' ? '全量' : `局部 (${scope.coveredCount}/${scope.totalChildren} 目录，约 ${pct}%)`}
        </span>
        {scope.scopeMode !== 'full' && onMakeFull && (
          <button type="button" className="cbm-btn cbm-btn-sm" onClick={() => onMakeFull(scope.workspaceRoot)}>
            改为全量
          </button>
        )}
      </div>

      <div className="cbm-progress" aria-label={`索引覆盖率 ${pct}%`}>
        <span style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: scope.scopeMode === 'full' ? '#22c55e' : '#f59e0b' }} />
      </div>

      {excluded.length > 0 && (
        <div className="cbm-muted" style={{ marginTop: 6, fontSize: 11 }}>
          已排除目录：{excluded.join(', ')}
        </div>
      )}

      {children.length > 0 && (
        <div style={{ marginTop: 6, maxHeight: 150, overflowY: 'auto' }}>
          {children.map((child) => (
            <div key={child.relPath} className="cbm-between" style={{ padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="cbm-row" style={{ minWidth: 0 }}>
                <StatusBadge status={child.status} label={child.covered ? '已覆盖' : '未索引'} />
                <span className="cbm-mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {child.relPath}{child.isGitRepo ? ' [git]' : ''}
                </span>
              </div>
              {child.covered ? (
                <span className="cbm-muted" style={{ fontSize: 11 }}>{child.nodes || 0} 节点</span>
              ) : (
                <button
                  type="button"
                  className="cbm-btn cbm-btn-sm"
                  onClick={() => onIndexChild?.(child.absPath)}
                >
                  建索引
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
