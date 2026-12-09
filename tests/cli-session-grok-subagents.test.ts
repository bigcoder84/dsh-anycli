import { describe, expect, it, vi } from 'vitest'
import type { SessionUpdate } from '@agentclientprotocol/sdk'
import type { FakeTransport } from './fixtures/fake-transport.ts'
import {
  allow,
  collect,
  never,
  OPTIONS,
  setup,
  text,
  textOf,
  thought,
  toolCall,
  toolCallOf,
  toolResult,
  toolUpdate,
  user,
} from './fixtures/cli-session-helpers.ts'
import type { PermissionAsk } from '../src/cli-session.ts'

const go = [user('1', 'go')]
const CHILD = 'grok-child-1'
// Recorded from Grok Build 2.0.15: the parent's call carries a newline in its id.
const TASK = 'call_1df29\nfc_073d8'

/** The parent's call that spawns the subagent, as Grok Build reports it. */
function startTask(t: FakeTransport): void {
  t.update(
    toolCall(TASK, {
      title: 'spawn_subagent',
      _meta: { 'x.ai/tool': { version: 1, name: 'spawn_subagent', kind: 'task', label: 'Subagent' } },
    }),
  )
  t.update(toolUpdate(TASK, { title: '看文档', kind: 'other', rawInput: { description: '看文档', prompt: 'read it' } }))
}

/** The subagent's own session opens with its task, naming the call that started it. */
function openChild(t: FakeTransport): void {
  const task: SessionUpdate = {
    sessionUpdate: 'user_message_chunk',
    content: { type: 'text', text: 'read it' },
    _meta: { taskCallId: TASK, messageId: 'subagent-task-1' },
  }
  t.update(task, CHILD)
}

function childStep(t: FakeTransport, id: string, command: string): void {
  t.update(toolCall(id, { title: `Execute \`${command}\``, kind: 'execute', rawInput: { command } }), CHILD)
  t.update(toolUpdate(id, { status: 'completed' }), CHILD)
}

/** Grok Build ends the result with notes for its own model: ids, counts, how to resume. */
function finishTask(t: FakeTransport): void {
  const notes =
    '<subagent_meta>id=9be39796, tool_calls=2, turns=1</subagent_meta>\n\n' +
    '<subagent_result>\nsubagent_id: 9be39796\nTo continue this subagent, use resume_from="9be39796".\n</subagent_result>'
  t.update(
    toolUpdate(TASK, {
      status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: `项目是会员营销服务\n\n${notes}` } }],
    }),
  )
}

describe('CliSession with a subagent whose session names the call that started it', () => {
  it('shows the subagent as one call, with its steps and its result', async () => {
    const { session } = setup((t) => {
      startTask(t)
      openChild(t)
      t.update(thought('working it out'), CHILD)
      childStep(t, 'c1', 'cat README.md')
      t.update(text('the subagent talks to itself'), CHILD)
      childStep(t, 'c2', 'sleep 6')
      finishTask(t)
      t.update(text('两个子代理都完成了'))
      return 'end_turn' as const
    })
    const first = await collect(session.stream({ messages: go }))
    const call = toolCallOf(first)
    expect(call.args).toMatchObject({ title: '看文档' })
    // What the subagent says in its own session is its own, not the parent's reply.
    expect(textOf(first)).not.toContain('talks to itself')
    const outcome = await session.waitForTool(call.id, never)
    expect(outcome.text).toBe('子代理执行了 2 步：\n✓ cat README.md\n✓ sleep 6\n\n项目是会员营销服务')
    const second = await collect(session.stream({ messages: [...go, toolResult()] }))
    expect(textOf(second)).toBe('两个子代理都完成了')
  })

  it('lists the subagent with the task bar’s work while it runs', async () => {
    const { session } = setup(async (t) => {
      startTask(t)
      openChild(t)
      childStep(t, 'c1', 'cat README.md')
      t.update(toolCall('c2', { title: 'Execute `sleep 6`', kind: 'execute', rawInput: { command: 'sleep 6' } }), CHILD)
      await t.askPermission({ sessionId: CHILD, toolCall: { toolCallId: 'c2' }, options: OPTIONS })
      finishTask(t)
      return 'end_turn' as const
    })
    const call = toolCallOf(await collect(session.stream({ messages: go })))
    expect(session.backgroundTasks).toEqual([
      expect.objectContaining({ name: '子代理：看文档', taskType: 'subagent', state: 'running', summary: '2 步' }),
    ])
    await session.waitForTool(call.id, allow)
  })

  it('asks about a call from the subagent’s session, naming the subagent', async () => {
    const ask = vi.fn((_request: PermissionAsk, signal: AbortSignal) => allow(_request, signal))
    const { session } = setup(async (t) => {
      startTask(t)
      openChild(t)
      t.update(toolCall('c1', { title: 'rm -rf dist', rawInput: { command: 'rm -rf dist' } }), CHILD)
      await t.askPermission({
        sessionId: CHILD,
        toolCall: { toolCallId: 'c1', title: 'rm -rf dist' },
        options: OPTIONS,
      })
      t.update(toolUpdate('c1', { status: 'completed' }), CHILD)
      finishTask(t)
      return 'end_turn' as const
    })
    const call = toolCallOf(await collect(session.stream({ messages: go })))
    await session.waitForTool(call.id, ask)
    expect(ask.mock.calls[0]?.[0]).toEqual({ reason: '子代理「看文档」请求：\n\nrm -rf dist' })
  })
})
