import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { apply, Config } from '../src/index.mjs'
import { buildGuidanceText } from '../src/prompt.mjs'
import { SCOPE_MODE } from '../src/types.mjs'

describe('DSH service integration & prompt stability', () => {
  it('activates cleanly when optional DSH services are missing and disposes cleanly', () => {
    const disposers = []
    const ctx = {
      tools: {
        register() {
          return () => disposers.push('tool')
        },
      },
      effect(fn) {
        const undo = fn()
        if (typeof undo === 'function') disposers.push(undo)
      },
      on() {
        return () => {}
      },
    }

    const services = apply(ctx, { eagerStart: false, checkUpdates: false })
    assert.ok(services.client)
    assert.ok(services.engine)
    assert.ok(services.watcher)
    assert.ok(services.metrics)
    assert.ok(services.logger)
    assert.ok(services.router)

    // Run disposers and make sure cleanup doesn't throw.
    for (const d of disposers) {
      if (typeof d === 'function') d()
    }
    assert.equal(services.watcher.disposed, true)
    assert.equal(services.client.isDisposed, true)
  })

  it('produces valid JSON Schema from Config.toJSON() and validates defaults', () => {
    const json = Config.toJSON()
    assert.equal(json.type, 'object')
    assert.ok(json.properties.autoInject)
    assert.ok(json.properties.routeMode)
    const validated = Config['~standard'].validate({ autoInject: false, port: 9800 })
    assert.equal(validated.value.autoInject, false)
    assert.equal(validated.value.port, 9800)
  })

  it('keeps system prompt stable (no volatile counters) and warns on partial index', () => {
    const fullText = buildGuidanceText({
      port: 9749,
      autoInject: true,
      project: 'D-2026_project-00_scm',
      scopeMode: SCOPE_MODE.FULL,
    })
    assert.ok(fullText.includes('cbm_search'))
    assert.ok(fullText.includes('D-2026_project-00_scm'))
    assert.ok(!fullText.includes('PARTIAL INDEX'))
    assert.ok(!/\bnodes\b|\bhit rate\b|\btimestamp\b/i.test(fullText))

    const partialText = buildGuidanceText({
      autoInject: true,
      project: 'mono',
      scopeMode: SCOPE_MODE.PARTIAL_CBMIGNORE,
      coveredPaths: ['src/core'],
      excludedDirs: ['legacy', 'vendor'],
    })
    assert.ok(partialText.includes('PARTIAL INDEX'))
    assert.ok(partialText.includes('legacy, vendor'))

    assert.equal(buildGuidanceText({ autoInject: false }), '')
  })
})
