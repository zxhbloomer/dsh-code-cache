import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildCbmignoreContent,
  CodeIntelligenceEngine,
  hideCbmignoreInGitExclude,
} from '../src/engine.mjs'
import { INDEX_STATUS, SCOPE_MODE } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('scope management', () => {
  it('generates .cbmignore with ancestor re-inclusion (!parent/) rules', () => {
    const text = buildCbmignoreContent(['packages', 'legacy'], ['packages/core/auth'])
    assert.ok(text.includes('packages/'))
    assert.ok(text.includes('legacy/'))
    assert.ok(text.includes('!packages/'))
    assert.ok(text.includes('!packages/core/'))
    assert.ok(text.includes('!packages/core/auth/'))
    assert.ok(text.includes('!packages/core/auth/**'))
  })

  it('adds .cbmignore to .git/info/exclude idempotently', () => {
    const root = makeTemp('cbm-exc-')
    mkdirSync(join(root, '.git', 'info'), { recursive: true })
    writeFileSync(join(root, '.git', 'info', 'exclude'), '*.tmp\n')
    assert.equal(hideCbmignoreInGitExclude(root), true)
    assert.equal(hideCbmignoreInGitExclude(root), true)
    const content = readFileSync(join(root, '.git', 'info', 'exclude'), 'utf8')
    const occurrences = content.split(/\r?\n/).filter((l) => l.trim() === '.cbmignore').length
    assert.equal(occurrences, 1)
  })

  it('detects partial_cbmignore and excludes ignored paths in isPathCovered', async () => {
    const root = makeTemp('cbm-scope-ignore-')
    const pluginHome = makeTemp('cbm-home-')
    mkdirSync(join(root, 'src'), { recursive: true })
    mkdirSync(join(root, 'legacy'), { recursive: true })
    writeFileSync(join(root, '.cbmignore'), 'legacy/\n')

    const engine = new CodeIntelligenceEngine({
      pluginHome,
      client: { isAvailable: true, isCircuitOpen: false },
    })
    engine.saveMetadata(root, {
      repoRoot: root,
      project: 'test-proj',
      status: INDEX_STATUS.PARTIAL,
      scopeMode: SCOPE_MODE.PARTIAL_CBMIGNORE,
      excludedDirs: ['legacy'],
      nodes: 100,
    })

    const scope = await engine.probeScope(root)
    assert.equal(scope.scopeMode, SCOPE_MODE.PARTIAL_CBMIGNORE)
    assert.equal(engine.isPathCovered(root, join(root, 'src', 'a.ts')), true)
    assert.equal(engine.isPathCovered(root, join(root, 'legacy', 'old.ts')), false)
  })

  it('detects partial_subdirs when only one nested git repo is indexed', async () => {
    const root = makeTemp('cbm-scope-sub-')
    const pluginHome = makeTemp('cbm-home2-')
    const frontend = join(root, 'frontend')
    const backend = join(root, 'backend')
    mkdirSync(join(frontend, '.git'), { recursive: true })
    mkdirSync(join(backend, '.git'), { recursive: true })

    const engine = new CodeIntelligenceEngine({
      pluginHome,
      client: { isAvailable: true, isCircuitOpen: false },
    })
    engine.saveMetadata(frontend, {
      repoRoot: frontend,
      project: 'fe',
      status: INDEX_STATUS.READY,
      nodes: 50,
    })
    engine.saveWorkspaceScope(root, {
      scopeMode: SCOPE_MODE.PARTIAL_SUBDIRS,
      children: [
        { relPath: 'frontend', covered: true },
        { relPath: 'backend', covered: false },
      ],
    })

    const scope = await engine.probeScope(root)
    assert.equal(scope.scopeMode, SCOPE_MODE.PARTIAL_SUBDIRS)
    assert.equal(scope.coveredCount, 1)
    assert.equal(scope.totalChildren, 2)
    assert.equal(engine.isPathCovered(root, join(frontend, 'index.tsx')), true)
    assert.equal(engine.isPathCovered(root, join(backend, 'Main.java')), false)
  })
})
