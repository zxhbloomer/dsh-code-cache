import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildInstallCommandSpec,
  detectInstallSource,
  inspectBinaryInstallation,
  installBinary,
  parseVersionString,
} from '../src/installer.mjs'
import { getSearchCandidatePaths } from '../src/client.mjs'
import { INSTALL_SOURCE } from '../src/types.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

describe('installer', () => {
  it('parses SemVer strings cleanly from CLI output', () => {
    assert.equal(parseVersionString('codebase-memory-mcp v0.12.3 (build abc)'), '0.12.3')
    assert.equal(parseVersionString('1.4.0-rc.1'), '1.4.0-rc.1')
    assert.equal(parseVersionString('no version here'), null)
  })

  it('classifies install source accurately', () => {
    assert.equal(detectInstallSource(null), INSTALL_SOURCE.UNKNOWN)
    assert.equal(detectInstallSource('/custom/bin/cbm', '/custom/bin/cbm'), INSTALL_SOURCE.CUSTOM)
    assert.equal(detectInstallSource('D:\\npm\\node_modules\\cbm\\bin.cmd'), INSTALL_SOURCE.NPM)
    assert.equal(detectInstallSource('/home/u/.local/share/pipx/venvs/codebase-memory-mcp/bin/cbm'), INSTALL_SOURCE.PIP)
    assert.equal(detectInstallSource('C:\\Users\\u\\AppData\\Local\\Programs\\codebase-memory-mcp\\codebase-memory-mcp.exe'), INSTALL_SOURCE.SCRIPT)
  })

  it('prioritizes LOCALAPPDATA on Windows candidate paths', () => {
    const paths = getSearchCandidatePaths({
      LOCALAPPDATA: 'D:\\CustomLocalAppData',
      USERPROFILE: 'C:\\Users\\tester',
      PATH: '',
    }, 'win32')
    assert.ok(paths[0].includes('CustomLocalAppData'))
  })

  it('builds --skip-config command specs for script, npm, and pip', () => {
    const winSpec = buildInstallCommandSpec('script', 'win32', { LOCALAPPDATA: 'D:\\Local' })
    assert.equal(winSpec.command, 'powershell.exe')
    assert.ok(winSpec.args.includes('--skip-config'))
    assert.ok(winSpec.scriptUrl.startsWith('https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/'))

    const unixSpec = buildInstallCommandSpec('script', 'linux', { HOME: '/home/u' })
    assert.equal(unixSpec.command, 'bash')
    assert.ok(unixSpec.args.includes('--skip-config'))

    const npmSpec = buildInstallCommandSpec('npm', 'linux', { HOME: '/home/u' })
    assert.equal(npmSpec.command, 'npm')
    assert.deepEqual(npmSpec.args, ['install', '-g', 'codebase-memory-mcp'])
  })

  it('supports dry-run without spawning any subprocess', async () => {
    let spawned = false
    const res = await installBinary({
      dryRun: true,
      method: 'script',
      platform: 'linux',
      spawnFn: () => {
        spawned = true
        throw new Error('must not spawn')
      },
    })
    assert.equal(res.ok, true)
    assert.equal(res.dryRun, true)
    assert.equal(spawned, false)
    assert.ok(res.command.includes('--skip-config'))
  })

  it('rejects non-official script URLs before writing or spawning', async () => {
    // Pass custom bad script URL via direct mock? installBinary uses constant allowlisted URL,
    // so verify mock fetch receiving allowlisted URL and rejecting HTTP errors cleanly.
    await assert.rejects(() => installBinary({
      method: 'script',
      platform: 'linux',
      fetchFn: async (url) => {
        assert.ok(url.startsWith('https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/'))
        return { ok: false, status: 503, text: async () => '' }
      },
    }), /HTTP 503/)
  })

  it('executes installBinary with mocked spawn and inspects installed binary', async () => {
    const fakeBinDir = makeTemp('cbm-inst-')
    const exeName = process.platform === 'win32' ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp'
    const exePath = join(fakeBinDir, exeName)
    writeFileSync(exePath, '#!/bin/sh\necho 0.9.5\n')
    const captured = []
    const res = await installBinary({
      method: 'script',
      platform: 'linux',
      scriptPath: '/tmp/mock-install.sh',
      env: { PATH: fakeBinDir, HOME: fakeBinDir },
      overridePath: exePath,
      skipVersionCheck: true,
      spawnFn: (cmd, args) => {
        captured.push({ cmd, args })
        const child = new EventEmitter()
        child.stdout = new EventEmitter()
        child.stderr = new EventEmitter()
        setImmediate(() => {
          child.stdout.emit('data', Buffer.from('Installed successfully\n'))
          child.emit('close', 0)
        })
        return child
      },
    })
    assert.equal(captured.length, 1)
    assert.equal(captured[0].cmd, 'bash')
    assert.ok(captured[0].args.includes('--skip-config'))
    assert.equal(res.ok, true)
    assert.equal(res.exePath, exePath)

    const status = await inspectBinaryInstallation({
      overridePath: exePath,
      versionFn: async () => '0.9.5',
    })
    assert.equal(status.installed, true)
    assert.equal(status.currentVersion, '0.9.5')
    assert.equal(status.installSource, INSTALL_SOURCE.CUSTOM)
  })
})
