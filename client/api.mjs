/**
 * Browser-side RPC client wrapper around `@deepseek-ai/dsh-client-connection`.
 * Provides typed invoke helpers and polling subscriptions for P0–P4 views.
 * @module dsh-code-cache/client/api
 */

/**
 * Create a lightweight RPC client bound to DSH's `connection` service.
 *
 * @param {object} connection - DSH client connection service.
 * @returns {{ call: Function, subscribe: Function }} Bound API helper.
 */
export function createClientApi(connection) {
  /**
   * Call one code-cache endpoint through DSH 0.4's `/cbm` RPC channel.
   *
   * @param {string} channel - RPC channel name (e.g. `cbm:badge.status`).
   * @param {object} [params={}] - Request payload.
   * @returns {Promise<any>} Response data.
   */
  async function call(channel, params = {}) {
    if (!connection?.rpc || typeof connection.rpc.call !== 'function') {
      throw new Error('DSH connection RPC service unavailable')
    }
    const endpoint = channel.startsWith('cbm:') ? channel.slice('cbm:'.length) : channel
    const res = await connection.rpc.call('/cbm', endpoint, params)
    if (!res?.ok) throw new Error(res?.error?.message || `RPC error on ${channel}`)
    return res.value
  }

  /**
   * Refresh periodically because DSH 0.4 no longer exposes host push events.
   *
   * @param {(events: Array<object>) => void} listener - Callback receiving event batches.
   * @returns {() => void} Unsubscribe disposer.
   */
  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {}
    const timer = setInterval(() => listener([]), 5_000)
    return () => clearInterval(timer)
  }

  return { call, subscribe }
}
