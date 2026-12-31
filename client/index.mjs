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

    // Mount P0 composer toolbar button inside `conversation.input.left`.
    if (typeof connScope.inject === 'function') {
      connScope.inject(['slots'], (slotScope) => {
        const registerButton = () => slotScope.slots.register({
          slot: 'conversation.input.left',
          id: 'dsh-code-cache/composer-button',
          order: 45,
          render: (slotProps = {}) => React.createElement(ComposerCacheButton, {
            api,
            cwd: slotProps.cwd,
            sessionId: slotProps.sessionId,
            compact: Boolean(slotProps.compact),
            onNavigate: navigate,
            onOpenGraph: openGraph,
          }),
        })
        if (typeof slotScope.effect === 'function') {
          slotScope.effect(registerButton, 'code-cache-ui: composer button')
        } else {
          registerButton()
        }
      })

      // Mount P1–P4 right-sidebar tabs.
      connScope.inject(['sidebarRightTabs'], (tabScope) => {
        for (const spec of TAB_SPECS) {
          const registerTab = () => tabScope.sidebarRightTabs.register({
            id: spec.id,
            kind: spec.kind,
            priority: spec.order,
            title: spec.title,
            keepMounted: true,
            guide: { label: spec.title, order: spec.order },
            render: () => React.createElement(spec.Component, {
              api,
              onNavigate: navigate,
              onOpenGraph: openGraph,
              onOpenSettings: openSettings,
            }),
          })
          if (typeof tabScope.effect === 'function') {
            tabScope.effect(registerTab, `code-cache-ui: tab ${spec.kind}`)
          } else {
            registerTab()
          }
        }
      })
    }
  })
}

export default { name, apply }
