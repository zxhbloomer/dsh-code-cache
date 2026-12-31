import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CodebaseMemoryClient } from '../src/client.mjs'

const tempDirs = []
function makeTemp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

after(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true })
})

/** Build a tiny fake MCP server script echoing received arguments over stdio. */
function makeFakeMcpBinary() {
  const dir = makeTemp('cbm-fake-mcp-')
  const scriptPath = join(dir, 'fake-mcp.mjs')
  const code = `#!/usr/bin/env node
import readline from 'node:readline'
const rl = readline.createInterface({ input: process.stdin })
rl.on('line', (line) => {
  if (!line.trim()) return
  const msg = JSON.parse(line)
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { serverInfo: { name: 'fake-cbm', version: '0.10.0' } } }) + '\\n')
    return
  }
  if (msg.method === 'notifications/initialized') return
  if (msg.method === 'tools/call') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { content: [{ type: 'text', text: JSON.stringify(msg.params) }] }
    }) + '\\n')
  }
})
`
  writeFileSync(scriptPath, code, 'utf8')
  chmodSync(scriptPath, 0o755)
  return scriptPath
}

describe('CodebaseMemoryClient', () => {
  it('completes initialize handshake and fixes dropped depth / end_line / semantic_query args', async () => {
    const fakeBin = makeFakeMcpBinary()
    const client = new CodebaseMemoryClient({
      exePath: fakeBin,
      uiEnabled: false,
      preflightEnabled: false,
    })

    try {
      const archRes = await client.getArchitecture({ project: 'p1', directory: 'src', depth: 4 })
      const archPayload = JSON.parse(archRes.content[0].text)
      assert.equal(archPayload.name, 'get_architecture')
      assert.equal(archPayload.arguments.depth, 4)

      const snipRes = await client.getCodeSnippet({ project: 'p1', qualified_name: 'Foo.bar', start_line: 10, end_line: 25 })
      const snipPayload = JSON.parse(snipRes.content[0].text)
      assert.equal(snipPayload.arguments.start_line, 10)
      assert.equal(snipPayload.arguments.max_lines, 16)
      assert.equal(snipPayload.arguments.end_line, undefined)

      const searchRes = await client.searchGraph({ project: 'p1', name_pattern: 'Auth' })
      const searchPayload = JSON.parse(searchRes.content[0].text)
      assert.equal('semantic_query' in searchPayload.arguments, false)

      const projRes = await client.listProjects()
      const projPayload = JSON.parse(projRes.content[0].text)
      assert.equal(projPayload.arguments.format, 'json')
      assert.equal(client.serverInfo?.name, 'fake-cbm')
    } finally {
      client.dispose()
    }
  })

  it('rejects aborted requests with AbortError', async () => {
    const fakeBin = makeFakeMcpBinary()
    const client = new CodebaseMemoryClient({
      exePath: fakeBin,
      uiEnabled: false,
      preflightEnabled: false,
    })
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      () => client.callTool('list_projects', {}, controller.signal),
      (err) => err.name === 'AbortError',
    )
    client.dispose()
  })

  it('opens circuit breaker after threshold failures and fast-fails subsequent calls', async () => {
    const fakeBin = makeFakeMcpBinary()
    const events = []
    const client = new CodebaseMemoryClient({
      exePath: fakeBin,
      uiEnabled: false,
      preflightEnabled: false,
      circuitFailureThreshold: 2,
      circuitResetMs: 5000,
      onEvent: (type) => events.push(type),
    })

    client.recordFatalFailure('boom1')
    assert.equal(client.isCircuitOpen, false)
    client.recordFatalFailure('boom2')
    assert.equal(client.isCircuitOpen, true)
    assert.ok(events.includes('circuit.open'))

    const res = await client.callTool('list_projects', {})
    assert.equal(res.isError, true)
    assert.equal(res.circuitOpen, true)
    assert.equal(res.degraded, true)

    client.resetCircuit()
    assert.equal(client.isCircuitOpen, false)
    assert.ok(events.includes('circuit.reset'))
    client.dispose()
  })
})
