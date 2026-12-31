/**
 * Browser-side Cordis entry point for `dsh-code-cache/client`.
 * Mounts:
 *   - P0 composer toolbar button (`conversation.input.left`) + overlay popover
 *   - P1–P4 right-sidebar dock tabs (`sidebarRightTabs` + `sidebar.right.pane.tab`)
 *   - P5 launcher delegating to built-in `browser` tab (`sidebarRight.openTab`)
 * @module dsh-code-cache/client
 */
import React from 'react'
import { createClientApi } from './api.mjs'
import { ComposerCacheButton } from './components/ComposerCacheButton.jsx'
import { LogsPage } from './pages/LogsPage.jsx'
import { MetricsPage } from './pages/MetricsPage.jsx'
import { OverviewPage } from './pages/OverviewPage.jsx'
import { ProjectsPage } from './pages/ProjectsPage.jsx'
import { ensureStyles } from './styles.mjs'

export const name = 'code-cache-ui'

const TAB_SPECS = [
  { id: 'dsh-code-cache/overview', kind: 'cbm-overview', title: '代码缓存 · 总览', order: 40, Component: OverviewPage },
  { id: 'dsh-code-cache/projects', kind: 'cbm-projects', title: '代码缓存 · 索引管理', order: 41, Component: ProjectsPage },
  { id: 'dsh-code-cache/metrics', kind: 'cbm-metrics', title: '代码缓存 · 命中与提速', order: 42, Component: MetricsPage },
  { id: 'dsh-code-cache/logs', kind: 'cbm-logs', title: '代码缓存 · 日志排错', order: 43, Component: LogsPage },
]

/**
 * Cordis browser plugin activation hook.
 *
 * @param {object} ctx - Browser Cordis context.
 */
export function apply(ctx) {
  ensureStyles()

  if (typeof ctx?.inject !== 'function') return

  ctx.inject(['connection'], (connScope) => {
    const api = createClientApi(connScope.connection)

    const navigate = (kind) => {
      try {
        ctx.sidebarRight?.openTab?.(kind)
      } catch {
        // Ignore when right sidebar is unavailable.
      }
    }

    const openGraph = async () => {
      try {
        const daemon = await api.call('cbm:daemon.status', {})
        if (daemon?.uiUrl) {
          ctx.sidebarRight?.openTab?.('browser', { params: { url: daemon.uiUrl } })
        }
      } catch {
        // Ignore when graph UI is unavailable.
      }
    }

    const openSettings = () => {
      try {
        ctx.commands?.execute?.('settings', 'code-cache')
      } catch {
        // Settings tab stays reachable from the left sidebar button.
      }
    }

    function ComposerButtonSeat(props = {}) {
      const useSession = typeof props.useSession === 'function' ? props.useSession : null
      const cwd = useSession ? useSession((session) => session?.cwd) : props.cwd
      return React.createElement(ComposerCacheButton, {
        api,
        cwd,
        sessionId: props.sessionId,
        compact: Boolean(props.compact),
        onNavigate: navigate,
        onOpenGraph: openGraph,
      })
    }

    const mountUi = (uiScope) => {
      uiScope.effect(() => uiScope.slots.inject('conversation.input.left', () =>
        uiScope.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-code-cache/composer-button',
          order: 45,
        }, ComposerButtonSeat)
      ), 'code-cache-ui: composer button')

      for (const spec of TAB_SPECS) {
        const TabSeat = () => React.createElement(spec.Component, {
          api,
          onNavigate: navigate,
          onOpenGraph: openGraph,
          onOpenSettings: openSettings,
        })
        uiScope.effect(() => uiScope.slots.inject('sidebar.right.pane.tab', () =>
          uiScope.slots.register({
            name: 'sidebar.right.pane.tab',
            key: spec.id,
          }, TabSeat)
        ), `code-cache-ui: tab body ${spec.kind}`)
        uiScope.effect(() => uiScope.sidebarRightTabs.register({
          id: spec.id,
          kind: spec.kind,
          priority: 'extension',
          title: () => spec.title,
          keepMounted: true,
          guide: [{ id: spec.kind, order: spec.order, title: () => spec.title }],
        }), `code-cache-ui: tab type ${spec.kind}`)
      }
    }

    if (typeof connScope.inject === 'function') {
      connScope.inject(['slots', 'sidebarRightTabs'], mountUi)
    }
  })
}

export default { name, apply }
