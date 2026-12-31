/**
 * Injects scoped CSS rules for `dsh-code-cache` matching DSH's calm dark UI.
 * Avoids shipping separate stylesheet files that some loaders ignore.
 * @module dsh-code-cache/client/styles
 */

const STYLE_ID = 'dsh-code-cache-styles'

const CSS_TEXT = `
.cbm-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, border-color 120ms ease;
}
.cbm-btn:hover { background: rgba(255, 255, 255, 0.09); border-color: rgba(255, 255, 255, 0.22); }
.cbm-btn-primary {
  background: #2563eb;
  border-color: #3b82f6;
  color: #fff;
}
.cbm-btn-primary:hover { background: #1d4ed8; }
.cbm-btn-danger {
  background: rgba(220, 38, 38, 0.16);
  border-color: rgba(248, 113, 113, 0.45);
  color: #fca5a5;
}
.cbm-btn-sm { height: 24px; padding: 0 8px; font-size: 11px; }
.cbm-dot {
  width: 8px; height: 8px; border-radius: 999px; display: inline-block; flex-shrink: 0;
}
.cbm-dot-red { background: #ef4444; box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.22); }
.cbm-dot-amber { background: #f59e0b; animation: cbm-pulse 1.3s ease-in-out infinite; }
.cbm-dot-green { background: #22c55e; box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2); }
.cbm-dot-partial {
  background: linear-gradient(90deg, #22c55e 50%, #f59e0b 50%);
  box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.2);
}
.cbm-dot-gray { background: #64748b; }
@keyframes cbm-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
.cbm-update-dot {
  width: 6px; height: 6px; border-radius: 999px; background: #38bdf8; display: inline-block;
}
.cbm-popover {
  position: fixed;
  z-index: 1200;
  width: 390px;
  max-width: calc(100vw - 24px);
  max-height: 78vh;
  overflow-y: auto;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #181a20;
  color: #e2e8f0;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
  padding: 14px;
  font-size: 12px;
}
.cbm-page {
  height: 100%;
  overflow-y: auto;
  background: #14161b;
  color: #e2e8f0;
  padding: 12px 14px 20px;
  font-size: 12px;
  line-height: 1.45;
}
.cbm-card {
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: #1b1e25;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 10px;
}
.cbm-row { display: flex; align-items: center; gap: 8px; }
.cbm-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cbm-wrap { flex-wrap: wrap; }
.cbm-muted { color: #94a3b8; }
.cbm-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
.cbm-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.cbm-grid-4 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.cbm-kpi {
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  border-radius: 8px;
  padding: 9px 10px;
}
.cbm-kpi-label { color: #94a3b8; font-size: 11px; margin-bottom: 2px; }
.cbm-kpi-value { font-size: 18px; font-weight: 600; color: #f8fafc; font-variant-numeric: tabular-nums; }
.cbm-progress {
  width: 100%; height: 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.08); overflow: hidden;
}
.cbm-progress > span { display: block; height: 100%; background: #22c55e; border-radius: 999px; }
.cbm-progress-indeterminate > span {
  width: 35%; animation: cbm-indeterminate 1.4s ease-in-out infinite;
}
@keyframes cbm-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}
.cbm-job { padding: 4px 0; display: flex; flex-direction: column; gap: 4px; }
.cbm-nav {
  display: flex; align-items: center; gap: 4px; flex-wrap: wrap;
  padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}
.cbm-nav-tab {
  background: transparent; border: 1px solid transparent; color: #94a3b8;
  border-radius: 6px; padding: 4px 9px; font-size: 12px; cursor: pointer;
}
.cbm-nav-tab:hover { color: #e2e8f0; background: rgba(255, 255, 255, 0.05); }
.cbm-nav-tab.active { color: #f8fafc; background: rgba(37, 99, 235, 0.22); border-color: rgba(59, 130, 246, 0.4); }
.cbm-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 7px; border-radius: 999px;
  font-size: 11px; font-weight: 500; border: 1px solid rgba(255, 255, 255, 0.12);
}
.cbm-input, .cbm-select {
  background: #121419; color: #e2e8f0; border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px; padding: 5px 8px; font-size: 12px;
}
.cbm-table { width: 100%; border-collapse: collapse; font-size: 11px; }
.cbm-table th, .cbm-table td {
  text-align: left; padding: 6px 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); vertical-align: top;
}
.cbm-table th { color: #94a3b8; font-weight: 500; }
.cbm-log-item {
  border-bottom: 1px solid rgba(255, 255, 255, 0.06); padding: 7px 6px; cursor: pointer;
}
.cbm-log-item:hover { background: rgba(255, 255, 255, 0.04); }
.cbm-switch {
  display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;
}
.cbm-banner-warn {
  border: 1px solid rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.1);
  border-radius: 8px; padding: 8px 10px; color: #fde68a; margin-bottom: 10px;
}
.cbm-banner-err {
  border: 1px solid rgba(239, 68, 68, 0.45); background: rgba(239, 68, 68, 0.12);
  border-radius: 8px; padding: 8px 10px; color: #fecaca; margin-bottom: 10px;
}
.cbm-pre {
  background: #101216; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px;
  padding: 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-size: 11px;
}
`

/** Inject plugin styles once into `document.head`. */
export function ensureStyles() {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS_TEXT
  document.head.appendChild(style)
}
