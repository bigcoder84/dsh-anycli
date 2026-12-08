import { describe, expect, it } from 'vitest'
import { fastToggle } from '../../src/client/picker/fast-toggle.ts'
import type { ModeReply } from '../../src/client/mode-api.ts'
import { fast, grokFast } from '../fixtures/picker-harness.tsx'

const reply = (fields: Partial<ModeReply>): ModeReply => ({ modes: undefined, pending: undefined, ...fields })

describe('fastToggle', () => {
  it("reads Codex's on and off", () => {
    expect(fastToggle(reply({ speed: fast('off') }))).toEqual({ on: false, pending: false, next: 'on' })
    expect(fastToggle(reply({ speed: fast('on') }))).toEqual({ on: true, pending: false, next: 'off' })
  })

  it("reads Grok Build's true and false", () => {
    expect(fastToggle(reply({ speed: grokFast('false') }))).toEqual({ on: false, pending: false, next: 'true' })
    expect(fastToggle(reply({ speed: grokFast('true') }))).toEqual({ on: true, pending: false, next: 'false' })
  })

  it('counts a pick the CLI has not taken yet', () => {
    expect(fastToggle(reply({ speed: grokFast('false'), speedPending: 'true' }))).toEqual({
      on: true,
      pending: true,
      next: 'false',
    })
  })

  it('has no bolt while the model has no fast mode', () => {
    expect(fastToggle(undefined)).toBeUndefined()
    expect(fastToggle(reply({}))).toBeUndefined()
  })

  // A bolt it could not switch back would be worse than none.
  it('has no bolt for values without two known ends', () => {
    const tiers = { configId: 'speed', current: 'normal', options: [{ value: 'normal', name: 'Normal' }] }
    expect(fastToggle(reply({ speed: tiers }))).toBeUndefined()
  })
})
