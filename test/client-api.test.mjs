import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createClientApi } from '../client/api.mjs'

describe('DSH 0.4 client API contract', () => {
  it('calls the /cbm channel with endpoint-first arguments and unwraps value', async () => {
    const calls = []
    const connection = {
      rpc: {
        async call(...args) {
          calls.push(args)
          return { ok: true, value: { color: 'green' } }
        },
      },
    }
    const api = createClientApi(connection)
    const result = await api.call('cbm:badge.status', { cwd: '/repo' })
    assert.deepEqual(result, { color: 'green' })
    assert.deepEqual(calls, [['/cbm', 'badge.status', { cwd: '/repo' }]])
  })

  it('surfaces RPC error envelopes as rejected errors', async () => {
    const api = createClientApi({
      rpc: { call: async () => ({ ok: false, error: { code: 'DENIED', message: 'not allowed' } }) },
    })
    await assert.rejects(() => api.call('cbm:config.patchMode', {}), /not allowed/)
  })

  it('polls subscribers and stops cleanly after unsubscribe', (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] })
    const api = createClientApi({})
    let count = 0
    const off = api.subscribe(() => { count += 1 })
    t.mock.timers.tick(5_000)
    assert.equal(count, 1)
    off()
    t.mock.timers.tick(10_000)
    assert.equal(count, 1)
  })
})
