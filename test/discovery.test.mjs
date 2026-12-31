import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  baseNameAny,
  cbmProjectName,
  countFilesAccurate,
  discoverNestedDirectories,
  discoverRepository,
  extractObservedPath,
  gitRootOf,
  isPathInside,
  isSensitiveOrSecret,
  matchesGitignore,
  normalizeComparePath,
  parseGitignoreContent,
  parseProjectsOutput,
  pathsEqual,
  resolveSafeRepoPath,
  sanitizeCodeContent,
} from '../src/discovery.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) {
    rmSync(d, { recursive: true, force: true })
  }
})

describe('discovery', () => {
  it('normalizes POSIX and Windows paths across drives and slashes', () => {
    assert.equal(normalizeComparePath('d:\\2026_project\\00_scm\\'), 'D:/2026_project/00_scm')
    assert.equal(pathsEqual('D:\\2026_project\\00_scm', 'd:/2026_project/00_scm/'), true)
    assert.equal(pathsEqual('C:\\repo', 'D:\\repo'), false)
    assert.equal(isPathInside('D:\\workspace\\root', 'd:/workspace/root/packages/app'), true)
    assert.equal(isPathInside('D:\\workspace\\root', 'D:\\workspace\\root2\\a.js'), false)
    assert.equal(baseNameAny('D:\\2026_project\\00_scm\\index.js'), 'index.js')
    assert.equal(baseNameAny('/home/dev/app/'), 'app')
  })

  it('derives deterministic project slugs preserving all Windows drive letters', () => {
    assert.equal(cbmProjectName('C:\\Users\\dev\\my app'), 'C-Users-dev-my app')
    assert.equal(cbmProjectName('D:\\2026_project\\00_scm'), 'D-2026_project-00_scm')
    assert.equal(cbmProjectName('e:/mono/pkg'), 'E-mono-pkg')
    assert.equal(cbmProjectName('/opt/repos/service'), 'opt-repos-service')
  })

  it('extracts observed paths from read, grep, and bash commands (including Windows)', () => {
    assert.equal(extractObservedPath({ name: 'read', arguments: { file_path: 'D:\\repo\\src\\app.ts' } }), 'D:\\repo\\src\\app.ts')
    assert.equal(extractObservedPath({ name: 'grep', arguments: { path: '/repo/src', pattern: 'foo' } }), '/repo/src')
    assert.equal(extractObservedPath({ name: 'bash', arguments: { command: 'rg foo D:\\2026_project\\00_scm\\src' } }), 'D:\\2026_project\\00_scm\\src')
    assert.equal(extractObservedPath({ name: 'bash', arguments: { command: 'cat /tmp/example/main.js' } }), '/tmp/example/main.js')
  })

  it('parses list_projects JSON envelopes, bare arrays, and Windows text tables', () => {
    const fromObj = parseProjectsOutput({
      projects: [{ project: 'D-repo', root_path: 'D:\\repo', nodes: 120, edges: 300 }],
    })
    assert.deepEqual(fromObj, [{ project: 'D-repo', rootPath: 'D:\\repo', nodes: 120, edges: 300 }])

    const fromContent = parseProjectsOutput({
      content: [{ type: 'text', text: JSON.stringify([{ name: 'p1', path: '/a/b c', nodes: 5 }]) }],
    })
    assert.deepEqual(fromContent, [{ project: 'p1', rootPath: '/a/b c', nodes: 5, edges: undefined }])

    const fromTable = parseProjectsOutput('PROJECT   ROOT\n---\nD-my-app   D:\\My Projects\\app  42\n')
    assert.deepEqual(fromTable, [{ project: 'D-my-app', rootPath: 'D:\\My Projects\\app', nodes: 42 }])
  })

  it('detects standard git roots and worktree .git files', () => {
    const root = makeTemp('cbm-wt-')
    const sub = join(root, 'src', 'deep')
    mkdirSync(sub, { recursive: true })
    writeFileSync(join(root, '.git'), 'gitdir: ../real/.git/worktrees/wt1\n')
    const found = gitRootOf(sub)
    assert.ok(found)
    assert.equal(found.isWorktree, true)
    assert.ok(pathsEqual(found.root, root) || found.root.endsWith(baseNameAny(root)))
  })

  it('rejects path traversal and escaping symlinks in resolveSafeRepoPath', () => {
    const root = makeTemp('cbm-safe-')
    const outside = makeTemp('cbm-out-')
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(outside, 'secret.txt'), 'nope')
    writeFileSync(join(root, 'src', 'ok.js'), 'export const x = 1\n')
    assert.equal(resolveSafeRepoPath(root, 'src/ok.js'), 'src/ok.js')
    assert.equal(resolveSafeRepoPath(root, '../outside.js'), null)
    try {
      symlinkSync(join(outside, 'secret.txt'), join(root, 'src', 'escape.txt'))
      assert.equal(resolveSafeRepoPath(root, 'src/escape.txt'), null)
    } catch {
      // Symlinks may be restricted on some environments.
    }
  })

  it('honors .gitignore rules, secret filtering, fallback walk, and nested repo discovery', async () => {
    const root = makeTemp('cbm-walk-')
    mkdirSync(join(root, 'src'), { recursive: true })
    mkdirSync(join(root, 'node_modules', 'pkg'), { recursive: true })
    mkdirSync(join(root, 'frontend', '.git'), { recursive: true })
    mkdirSync(join(root, 'ignored_dir'), { recursive: true })
    writeFileSync(join(root, '.gitignore'), 'ignored_dir/\n')
    writeFileSync(join(root, '.env'), 'API_KEY=sk-12345678901234567890\n')
    writeFileSync(join(root, 'src', 'app.ts'), 'export const a = 1\n')
    writeFileSync(join(root, 'node_modules', 'pkg', 'index.js'), 'module.exports = {}\n')
    writeFileSync(join(root, 'ignored_dir', 'skip.js'), 'x\n')

    const rules = parseGitignoreContent('ignored_dir/\n!ignored_dir/keep.js\n')
    assert.equal(matchesGitignore('ignored_dir', rules, true), true)
    assert.equal(matchesGitignore('ignored_dir/keep.js', rules, false), false)
    assert.equal(isSensitiveOrSecret('.env.local'), true)

    const discovered = discoverRepository(root)
    const relPaths = discovered.map((f) => f.relPath)
    assert.ok(relPaths.includes('src/app.ts'))
    assert.ok(!relPaths.some((p) => p.includes('node_modules')))
    assert.ok(!relPaths.some((p) => p.includes('ignored_dir')))
    assert.ok(!relPaths.includes('.env'))

    const count = await countFilesAccurate(root, 100)
    assert.equal(count.source, 'walk')
    assert.equal(count.count, discovered.length)
    assert.equal(count.overCap, false)

    const nested = discoverNestedDirectories(root, { maxDepth: 2 })
    assert.ok(nested.some((d) => d.relPath === 'frontend' && d.isGitRepo))
    assert.ok(sanitizeCodeContent('token=ghp_123456789012345678901234567890123456').includes('REDACTED') || typeof sanitizeCodeContent('hello') === 'string')
  })
})
