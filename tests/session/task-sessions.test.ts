import { describe, expect, it } from 'vitest'
import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { TaskSessions } from '../../src/session/task-sessions.ts'

const opening = (meta: Record<string, unknown> | undefined): SessionUpdate => ({
  sessionUpdate: 'user_message_chunk',
  content: { type: 'text', text: 'the task' },
  ...(meta === undefined ? {} : { _meta: meta }),
})
const step: SessionUpdate = { sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'ls' }

describe('TaskSessions', () => {
  it('learns the call a session works for from its opening message, and keeps it', () => {
    const tasks = new TaskSessions()
    expect(tasks.callFor('child', opening({ taskCallId: 'task-1' }))).toBe('task-1')
    expect(tasks.callFor('child', step)).toBe('task-1')
    expect(tasks.callOf('child')).toBe('task-1')
  })

  it.each([
    ['a session that never said', 'other', step],
    ['a user message without the call', 'child', opening({ messageId: 'm1' })],
    ['a call id that is not text', 'child', opening({ taskCallId: 7 })],
    ['an update with no session', undefined, opening({ taskCallId: 'task-1' })],
  ])('knows no call for %s', (_name, sessionId, update) => {
    const tasks = new TaskSessions()
    expect(tasks.callFor(sessionId, update)).toBeUndefined()
    expect(tasks.callOf(sessionId)).toBeUndefined()
  })
})
