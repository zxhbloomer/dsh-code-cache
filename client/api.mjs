/**
 * Browser-side RPC client wrapper around `@deepseek-ai/dsh-client-connection`.
 * Provides typed invoke helpers and event-stream subscription for P0–P4 views.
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
   * Call one host RPC channel and unwrap `{ ok, data }`.
   *
   * @param {string} channel - RPC channel name (e.g. `cbm:badge.status`).
   * @param {object} [params={}] - Request payload.
   * @returns {Promise<any>} Response data.
   */
  async function call(channel, params = {}) {
    if (!connection?.rpc || typeof connection.rpc.call !== 'function') {
      throw new Error('DSH connection RPC service unavailable')
    }
    const res = await connection.rpc.call(channel, params)
    if (res && typeof res === 'object' && 'ok' in res) {
      if (!res.ok) throw new Error(res.error?.message || `RPC error on ${channel}`)
      return res.data
    }
    return res
  }

  /**
   * Subscribe to batched `cbm:event` push notifications from the host.
   *
   * @param {(events: Array<object>) => void} listener - Callback receiving event batches.
   * @returns {() => void} Unsubscribe disposer.
   */
  function subscribe(listener) {
    if (!connection || typeof connection.on !== 'function') return () => {}
    const handler = (batch) => {
      listener(Array.isArray(batch) ? batch : [batch])
    }
    const off = connection.on('cbm:event', handler)
    return typeof off === 'function' ? off : () => connection.off?.('cbm:event', handler)
  }

  return { call, subscribe }
}
