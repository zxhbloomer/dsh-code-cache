/**
 * Translate real codebase-memory-mcp job states into UI labels.
 * The upstream engine reports only discrete states, so no percentage is invented.
 */
export function jobStateOf(job = {}) {
  if (job.jobState) return job.jobState
  if (job.status === 'queued') return 'queued'
  if (job.status === 'indexing') return 'running'
  if (job.status === 'error') return 'failed'
  return job.status || 'queued'
}

export function jobLabel(job = {}) {
  const state = jobStateOf(job)
  if (state === 'queued') return '排队中'
  if (state === 'running') return job.phase === 'deleting' ? '正在清理旧索引' : '正在建立索引'
  if (state === 'cancelling') return '正在取消'
  if (state === 'succeeded') return '已完成'
  if (state === 'cancelled') return '已取消'
  if (state === 'failed') return '失败'
  return state
}

export function jobIsActive(job = {}) {
  return ['queued', 'running', 'cancelling'].includes(jobStateOf(job))
}
