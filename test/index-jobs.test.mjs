import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CBMIGNORE_GENERATED_HEADER,
  CodeIntelligenceEngine,
  removeGeneratedCbmignore,
  parseIndexEnvelope,
} from '../src/engine.mjs'
import { INDEX_STATUS } from '../src/types.mjs'
import { jobIsActive, jobLabel, jobStateOf } from '../client/job-state.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}
after(() => { for (const d of tempDirs) rmSync(d, { recursive: true, force: true }) })

const ok = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj) }] })
function baseEngine(pluginHome, client, extra = {}) {
  return new CodeIntelligenceEngine({ pluginHome, client: { isAvailable: true, isCircuitOpen: false, listProjects: async () => ({ isError: true }), ...client }, ...extra })
}

describe('full scope removes generated ignore', () => {
  it('removes the plugin-generated .cbmignore and leaves user-authored files alone', () => {
    const root = makeTemp('cbm-full-ignore-')
    const ignore = join(root, '.cbmignore')
    writeFileSync(ignore, CBMIGNORE_GENERATED_HEADER + '\npackages/\n')
    assert.equal(removeGeneratedCbmignore(root), 'removed')
    assert.equal(existsSync(ignore), false)
    writeFileSync(ignore, '# my own rules\nsecret/\n')
    assert.equal(removeGeneratedCbmignore(root), 'preserved')
    assert.equal(readFileSync(ignore, 'utf8'), '# my own rules\nsecret/\n')
    rmSync(ignore)
    assert.equal(removeGeneratedCbmignore(root), 'absent')
  })

  it('setScope(full) deletes the generated ignore, rebuilds, and reports it', async () => {
    const root = makeTemp('cbm-full-scope-')
    const pluginHome = makeTemp('cbm-full-home-')
    mkdirSync(join(root, 'src'))
    writeFileSync(join(root, 'src', 'a.js'), 'export const a = 1\n')
    writeFileSync(join(root, '.cbmignore'), CBMIGNORE_GENERATED_HEADER + '\npackages/\n')
    const calls = []
    const engine = baseEngine(pluginHome, {
      async deleteProject(project) { calls.push(['delete', project]); return ok({ project, status: 'deleted' }) },
      async indexRepository(repo, opts) { calls.push(['index', opts]); return ok({ project: 'demo', nodes: 3, edges: 2 }) },
    })
    const res = await engine.setScope({ workspaceRoot: root, mode: 'full' })
    assert.equal(res.cbmignoreRemoved, true)
    assert.equal(res.cbmignorePreserved, false)
    assert.equal(existsSync(join(root, '.cbmignore')), false)
    const task = [...engine.runningTasks.values(), ...engine.queue][0]
    assert.equal(task.rebuild, true)
    await task.promise
    assert.equal(calls[0][0], 'delete')
    assert.equal(calls[1][0], 'index')
  })
})

describe('rebuild clears upstream project before indexing', () => {
  it('treats delete_project not_found as already clear', async () => {
    const root = makeTemp('cbm-rb-nf-')
    const pluginHome = makeTemp('cbm-rb-nf-home-')
    writeFileSync(join(root, 'a.js'), 'export const a = 1\n')
    let indexed = 0
    const engine = baseEngine(pluginHome, {
      async deleteProject(project) { return { isError: true, structuredContent: { project, status: 'not_found' }, content: [{ type: 'text', text: 'project not found' }] } },
      async indexRepository() { indexed += 1; return ok({ project: 'demo', nodes: 5, edges: 4 }) },
    })
    const result = await engine.enqueueIndex(root, { rebuild: true }).promise
    assert.equal(indexed, 1)
    assert.equal(result.status, INDEX_STATUS.READY)
    assert.equal(result.nodes, 5)
  })

  it('aborts rebuild when delete_project fails for another reason', async () => {
    const root = makeTemp('cbm-rb-err-')
    const pluginHome = makeTemp('cbm-rb-err-home-')
    writeFileSync(join(root, 'a.js'), 'export const a = 1\n')
    let indexed = 0
    const engine = baseEngine(pluginHome, {
      async deleteProject() { return { isError: true, structuredContent: { status: 'blocked' }, content: [{ type: 'text', text: 'project operation cancelled or blocked by an active index' }] } },
      async indexRepository() { indexed += 1; return ok({ project: 'demo', nodes: 5, edges: 4 }) },
    })
    const result = await engine.enqueueIndex(root, { rebuild: true }).promise
    assert.equal(indexed, 0)
    assert.equal(result.status, INDEX_STATUS.ERROR)
    assert.match(result.lastError, /blocked by an active index/)
    assert.equal(engine.taskHistory[0].jobState, 'failed')
  })
})

describe('async job state polling', () => {
  it('reports real upstream states and fetches counts from index_status', async () => {
    const root = makeTemp('cbm-async-')
    const pluginHome = makeTemp('cbm-async-home-')
    writeFileSync(join(root, 'a.js'), 'export const a = 1\n')
    const seen = []
    let polls = 0
    const engine = baseEngine(pluginHome, {
      async deleteProject(project) { return ok({ project, status: 'deleted' }) },
      async indexRepository() { return ok({ project: 'demo', state: 'queued', async: true }) },
      async indexJobStatus() {
        for (const t of engine.runningTasks.values()) seen.push(t.jobState)
        polls += 1
        return ok(polls === 1 ? { project: 'demo', state: 'running' } : { project: 'demo', state: 'succeeded' })
      },
      async indexStatus() { return ok({ project: 'demo', nodes: 7, edges: 8, status: 'indexed' }) },
    })
    const result = await engine.enqueueIndex(root, { rebuild: true }).promise
    assert.deepEqual(seen, ['queued', 'running'])
    assert.equal(result.status, INDEX_STATUS.READY)
    assert.equal(result.nodes, 7)
    assert.equal(result.edges, 8)
    assert.equal(engine.taskHistory[0].jobState, 'succeeded')
    assert.equal(jobLabel(engine.taskHistory[0]), '已完成')
  })
})

describe('job state labels never invent percentages', () => {
  it('maps real states to truthful Chinese labels', () => {
    assert.equal(jobLabel({ jobState: 'queued' }), '排队中')
    assert.equal(jobLabel({ jobState: 'running', phase: 'deleting' }), '正在清理旧索引')
    assert.equal(jobLabel({ jobState: 'running', phase: 'indexing' }), '正在建立索引')
    assert.equal(jobLabel({ jobState: 'cancelling' }), '正在取消')
    assert.equal(jobLabel({ jobState: 'failed' }), '失败')
    assert.equal(jobLabel({ jobState: 'cancelled' }), '已取消')
    assert.equal(jobIsActive({ jobState: 'running' }), true)
    assert.equal(jobIsActive({ jobState: 'succeeded' }), false)
    assert.equal(jobStateOf({ status: 'indexing' }), 'running')
  })

  it('parses counts from upstream plain-text index_status output', () => {
    const parsed = parseIndexEnvelope({ content: [{ type: 'text', text: 'project: demo\nnodes: 10\nedges: 9\nstatus: ready\nroot_path: C:/repo' }] })
    assert.equal(parsed.project, 'demo')
    assert.equal(parsed.nodes, 10)
    assert.equal(parsed.edges, 9)
    assert.equal(parsed.statusText, 'ready')
  })
})
