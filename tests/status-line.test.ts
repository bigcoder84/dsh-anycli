import { describe, expect, it } from 'vitest'
import { readStatusLine } from '../src/status-line.ts'

/** As Grok Build 2.0.15 sends its status line once a turn has run. */
const status = (window: unknown, update: object = {}) => ({
  sessionId: 'grok-1',
  update: {
    sessionUpdate: 'session_status',
    schema_version: 1,
    model: { id: 'gpt-5.4-nano', display_name: 'GPT-5.4 Nano' },
    context_window: window,
    ...update,
  },
})

describe('readStatusLine', () => {
  it("reads the context window as ACP's usage_update", () => {
    expect(readStatusLine(status({ context_window_size: 272000, context_tokens: 43095 }))).toEqual({
      sessionId: 'grok-1',
      update: { sessionUpdate: 'usage_update', used: 43095, size: 272000 },
    })
  })

  // Before the first turn it knows the window but not what is in it.
  it('reads nothing while the status has no tokens in context', () => {
    expect(readStatusLine(status({ context_window_size: 272000, session_input_tokens: 0 }))).toBeUndefined()
  })

  it.each([
    [
      'another kind of update',
      status({ context_window_size: 1, context_tokens: 1 }, { sessionUpdate: 'turn_completed' }),
    ],
    ['no update', { sessionId: 'grok-1' }],
    ['no context window', status(null)],
    ['a size that is not a count', status({ context_window_size: '272000', context_tokens: 1 })],
    ['nothing at all', undefined],
  ])('reads nothing from %s', (_name, params) => {
    expect(readStatusLine(params)).toBeUndefined()
  })

  it('leaves out a session id that is not text', () => {
    const params = { ...status({ context_window_size: 10, context_tokens: 5 }), sessionId: 7 }
    expect(readStatusLine(params)).toEqual({ update: { sessionUpdate: 'usage_update', used: 5, size: 10 } })
  })
})
