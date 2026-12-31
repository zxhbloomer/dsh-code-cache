import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createCbmToolDefinitions, registerCbmTools, validateSupportedSchema } from '../src/tools.mjs'
import { CBM_TOOL_NAMES } from '../src/types.mjs'

describe('tools', () => {
  it('defines all 10 native CBM tools with valid strict DSH output schemas', () => {
    const defs = createCbmToolDefinitions({
      codeEngine: {
        listProjects: async () => ({ ok: true, raw: 'ok' }),
      },
    })
    assert.equal(defs.length, 10)
    assert.deepEqual(defs.map((d) => d.name), [...CBM_TOOL_NAMES])

    for (const def of defs) {
      const violations = validateSupportedSchema(def.output.schema)
      assert.deepEqual(violations, [], `schema violations on ${def.name}`)
      assert.equal(typeof def.execute, 'function')
      assert.equal(typeof def.presentCall, 'function')
    }

    const projectsTool = defs.find((d) => d.name === 'cbm_projects')
    assert.equal(projectsTool.parameters.reason.required, true)
  })

  it('registers tools via ctx.effect and runs every returned disposer on cleanup', () => {
    const registered = []
    const disposed = []
    const effects = []
    const ctx = {
      tools: {
        register(tool) {
          registered.push(tool.name)
          return () => disposed.push(tool.name)
        },
      },
      effect(fn) {
        const undo = fn()
        effects.push(undo)
      },
    }

    const names = registerCbmTools(ctx, { codeEngine: {} })
    assert.equal(names.length, 10)
    assert.equal(registered.length, 10)
    assert.equal(effects.length, 10)
    for (const undo of effects) {
      assert.equal(typeof undo, 'function')
      undo()
    }
    assert.equal(disposed.length, 10)
  })

  it('flags unsupported JSON Schema keywords cleanly', () => {
    const violations = validateSupportedSchema({
      type: 'object',
      oneOf: [{ type: 'string' }],
      properties: { x: { type: 'string', format: 'uri' } },
    })
    assert.equal(violations.length, 2)
  })
})
