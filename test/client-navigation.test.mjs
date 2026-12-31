import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createNavigation } from '../client/navigation.mjs'

function fakeScope(services) {
  const lookups = []
  return {
    lookups,
    get(name) {
      lookups.push(name)
      return services[name]
    },
  }
}

describe('code-cache UI navigation', () => {
  it('opens sidebar tabs through the injected scope service', () => {
    const calls = []
    const scope = fakeScope({
      sidebarRight: { openTab: (kind) => calls.push(kind) },
    })
    const { navigate } = createNavigation(scope, {})

    navigate('cbm-overview')
    navigate('cbm-metrics')

    assert.deepEqual(calls, ['cbm-overview', 'cbm-metrics'])
    assert.deepEqual(scope.lookups, ['sidebarRight', 'sidebarRight'])
  })

  it('resolves sidebarRight at click time rather than construction time', () => {
    const calls = []
    const services = {}
    const scope = fakeScope(services)
    const { navigate } = createNavigation(scope, {})

    assert.doesNotThrow(() => navigate('cbm-logs'))
    services.sidebarRight = { openTab: (kind) => calls.push(kind) }
    navigate('cbm-logs')

    assert.deepEqual(calls, ['cbm-logs'])
  })

  it('opens the daemon graph URL in the built-in browser tab', async () => {
    const calls = []
    const scope = fakeScope({
      sidebarRight: { openTab: (...args) => calls.push(args) },
    })
    const api = {
      async call(endpoint, payload) {
        calls.push(['call', endpoint, payload])
        return { uiUrl: 'http://127.0.0.1:4321' }
      },
    }
    const { openGraph } = createNavigation(scope, api)

    await openGraph()

    assert.deepEqual(calls, [
      ['call', 'cbm:daemon.status', {}],
      ['browser', { params: { url: 'http://127.0.0.1:4321' } }],
    ])
  })

  it('opens settings through settingsNavigation and falls back to commands', () => {
    const calls = []
    const settingsScope = fakeScope({
      settingsNavigation: { open: (arg) => calls.push(['settings', arg]) },
      commands: { execute: (...args) => calls.push(['commands', ...args]) },
    })
    createNavigation(settingsScope, {}).openSettings()
    assert.deepEqual(calls, [['settings', { section: 'code-cache' }]])

    calls.length = 0
    const legacyScope = fakeScope({
      commands: { execute: (...args) => calls.push(['commands', ...args]) },
    })
    createNavigation(legacyScope, {}).openSettings()
    assert.deepEqual(calls, [['commands', 'settings', 'code-cache']])
  })
})
