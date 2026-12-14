import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { describe, expect, it } from 'vitest'
import { collect, never, setup, text, toolCallOf, user } from './fixtures/cli-session-helpers.ts'

/** Recorded from claude-agent-acp 0.101.0 and codex-acp 2.12.1 with the AIR profile declared. */
const suggest = (...texts: string[]): SessionUpdate => ({
  sessionUpdate: 'session_info_update',
  _meta: { promptSuggestions: { suggestions: texts.map((value) => ({ text: value })) } },
})
const CHILD = 'child-1'

// The adapters publish the next message they predict after the turn's prompt response.
describe('CliSession prompt suggestions', () => {
  it('keeps the suggestion a CLI publishes after its turn ended', async () => {
    const { fake, session } = setup((t) => {
      t.update(text('done'))
      return 'end_turn'
    })
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(session.promptSuggestion).toBeUndefined()
    fake.update(suggest('yes, add the tests'))
    expect(session.promptSuggestion?.text).toBe('yes, add the tests')
  })

  it('takes a suggestion that comes while a turn is still read', async () => {
    const { session } = setup((t) => {
      t.update(suggest('Commit it.'))
      t.update(text('done'))
      return 'end_turn'
    })
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(session.promptSuggestion?.text).toBe('Commit it.')
  })

  it('forgets the suggestion as soon as the next turn is sent, before the CLI clears it', async () => {
    const { fake, session } = setup(
      () => 'end_turn',
      () => {
        expect(session.promptSuggestion).toBeUndefined()
        return 'end_turn'
      },
    )
    const first = [user('1', 'hi')]
    await collect(session.stream({ messages: first }))
    fake.update(suggest('next'))
    await collect(session.stream({ messages: [...first, user('2', 'next')] }))
    expect(session.promptSuggestion).toBeUndefined()
  })

  it('forgets the suggestion when the CLI clears it', async () => {
    const { fake, session } = setup(() => 'end_turn')
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    fake.update(suggest('next'))
    fake.update(suggest())
    expect(session.promptSuggestion).toBeUndefined()
  })

  it('keeps a subagent’s updates out of the session’s suggestion', async () => {
    const { session } = setup((t) => {
      t.subagent({ kind: 'spawned', sessionId: CHILD, name: 'Run checks', task: 'run the checks' })
      t.update(suggest('from the child'), CHILD)
      t.subagent({ kind: 'ended', sessionId: CHILD, failed: false })
      return 'end_turn' as const
    })
    const call = toolCallOf(await collect(session.stream({ messages: [user('1', 'go')] })))
    await session.waitForTool(call.id, never)
    expect(session.promptSuggestion).toBeUndefined()
  })
})
