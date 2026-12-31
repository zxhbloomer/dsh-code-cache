/**
 * Navigation actions for the code-cache UI.
 *
 * Resolve optional UI services from the injected Cordis scope at click time:
 * `sidebarRight` and `settingsNavigation` are provided asynchronously, and
 * reading them from the outer plugin context yields undefined.
 */
export function createNavigation(scope, api) {
  const navigate = (kind) => {
    try {
      scope.get('sidebarRight')?.openTab?.(kind)
    } catch {
      // Ignore when right sidebar is unavailable.
    }
  }

  const openGraph = async () => {
    try {
      const daemon = await api.call('cbm:daemon.status', {})
      if (daemon?.uiUrl) {
        scope.get('sidebarRight')?.openTab?.('browser', { params: { url: daemon.uiUrl } })
      }
    } catch {
      // Ignore when graph UI is unavailable.
    }
  }

  const openSettings = () => {
    try {
      const settings = scope.get('settingsNavigation')
      if (typeof settings?.open === 'function') {
        settings.open({ section: 'code-cache' })
        return
      }
      scope.get('commands')?.execute?.('settings', 'code-cache')
    } catch {
      // Settings stays reachable from the left sidebar button.
    }
  }

  return { navigate, openGraph, openSettings }
}
