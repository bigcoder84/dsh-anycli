import { describe, expect, it, vi } from 'vitest'
import type { RequestMessage } from '@deepseek-ai/dsh-llm'
import type { AsyncTaskUpdate } from '../src/async-tasks.ts'
import type { FakeTransport } from './fixtures/fake-transport.ts'
import {
  allow,
  collect,
  finishOf,
  gate,
  OPTIONS,
  setupWith,
  text,
  textOf,
  toolCall,
  toolCallOf,
  toolUpdate,
  user,
} from './fixtures/cli-session-helpers.ts'

const spawned = (id: string, taskType: string, name = id): AsyncTaskUpdate => ({
  kind: 'spawned',
  id,
  name,
  taskType,
  canStop: true,
})
const ended = (id: string, state: 'completed' | 'failed' | 'stopped' = 'completed'): AsyncTaskUpdate => ({
  kind: 'state',
  id,
  state,
})

/** The harness's wake-up message for a turn the CLI started on its own. */
const notice = (id: string): RequestMessage =>
  ({
    id,
    role: 'user',
    content: [{ type: 'text', text: 'background' }],
    source: { kind: 'dsh-anycli', form: 'notice', summary: 'background' },
  }) as unknown as RequestMessage

const assistant = (): RequestMessage =>
  ({ id: `a-${Math.random()}`, role: 'assistant', content: [], source: { kind: 'model' } }) as unknown as RequestMessage

/** First turn: the CLI sends a build to the background and ends its turn. */
function backgroundBuild(t: FakeTransport): 'end_turn' {
  t.asyncTask(spawned('b1', 'shell', 'npm run build'))
  t.update(text('started'))
  return 'end_turn'
}

/** The build finishes and the CLI goes back to work by itself. */
function buildFinishes(fake: FakeTransport): void {
  fake.asyncTask(ended('b1'))
  fake.asyncTask(spawned('turn-1', 'turn', 'Claude is working'))
}

async function afterFirstTurn(onAutonomousTurn = vi.fn()) {
  const { fake, session } = setupWith({ onAutonomousTurn }, backgroundBuild)
  const first = await collect(session.stream({ messages: [user('1', 'build then publish')] }))
  expect(textOf(first)).toBe('started')
  return { fake, session, onAutonomousTurn }
}

describe('CliSession background work', () => {
  it('lists the background tasks the CLI reports', async () => {
    const { fake, session } = await afterFirstTurn()
    expect(session.backgroundTasks.map(({ id, state }) => ({ id, state }))).toEqual([{ id: 'b1', state: 'running' }])
    expect(session.runningBackgroundCount).toBe(1)
    fake.asyncTask(ended('b1', 'failed'))
    expect(session.backgroundTasks[0]?.state).toBe('failed')
  })

  it('wakes the harness for a turn the CLI starts on its own and streams that turn into it', async () => {
    const { fake, session, onAutonomousTurn } = await afterFirstTurn()
    buildFinishes(fake)
    expect(onAutonomousTurn).toHaveBeenCalledWith('后台任务「npm run build」已完成')
    fake.update(text('build ok, publishing'))
    fake.asyncTask(ended('turn-1'))
    const chunks = await collect(session.stream({ messages: [user('1', 'go'), assistant(), notice('n1')] }))
    expect(textOf(chunks)).toBe('build ok, publishing')
    expect(finishOf(chunks)?.reason).toEqual({ kind: 'stop' })
    // The wake-up message is the harness's, not the user's: nothing went to the CLI.
    expect(fake.prompts).toHaveLength(1)
  })

  it('reads a turn still running when the harness arrives, up to its end', async () => {
    const { fake, session } = await afterFirstTurn()
    buildFinishes(fake)
    const reading = collect(session.stream({ messages: [user('1', 'go'), assistant(), notice('n1')] }))
    fake.update(text('publishing'))
    await Promise.resolve()
    fake.asyncTask(ended('turn-1'))
    expect(textOf(await reading)).toBe('publishing')
  })

  it('takes approvals asked for in that turn to the harness', async () => {
    const { fake, session } = await afterFirstTurn()
    buildFinishes(fake)
    fake.update(toolCall('pub', { status: 'in_progress', rawInput: { command: 'npm publish' } }))
    const answered = fake.askPermission({ toolCall: { toolCallId: 'pub', title: 'npm publish' }, options: OPTIONS })
    const chunks = await collect(session.stream({ messages: [user('1', 'go'), assistant(), notice('n1')] }))
    const waiting = session.waitForTool(toolCallOf(chunks).id, allow)
    await expect(answered).resolves.toEqual({ outcome: { outcome: 'selected', optionId: 'once' } })
    fake.update(toolUpdate('pub', { status: 'completed' }))
    await expect(waiting).resolves.toMatchObject({ failed: false })
    fake.asyncTask(ended('turn-1'))
    const rest = await collect(session.stream({ messages: [user('1', 'go'), assistant(), notice('n1')] }))
    expect(finishOf(rest)?.reason).toEqual({ kind: 'stop' })
  })

  it('stops such a turn through the task, not session/cancel', async () => {
    const { fake, session } = await afterFirstTurn()
    buildFinishes(fake)
    fake.stopTaskScript = (taskId) => {
      queueMicrotask(() => {
        fake.asyncTask(ended(taskId, 'stopped'))
      })
      return true
    }
    session.abandonTurn()
    await vi.waitFor(() => {
      expect(fake.stoppedTasks).toEqual(['turn-1'])
    })
    expect(fake.cancelled).toEqual([])
    expect(fake.disposed).toBe(false)
  })

  it('falls back to session/cancel when the CLI will not stop the task', async () => {
    const { fake, session } = await afterFirstTurn()
    buildFinishes(fake)
    fake.stopTaskScript = () => false
    session.abandonTurn()
    await vi.waitFor(() => {
      expect(fake.cancelled).toEqual(['acp-1'])
    })
  })

  it('holds a prompt sent during that turn until the turn ends', async () => {
    const { fake, session } = await afterFirstTurn()
    fake.scripts = [
      (t) => {
        t.update(text('second answer'))
        return 'end_turn'
      },
    ]
    buildFinishes(fake)
    fake.update(text('publishing. '))
    const reading = collect(
      session.stream({ messages: [user('1', 'go'), assistant(), notice('n1'), user('2', 'and then?')] }),
    )
    await Promise.resolve()
    expect(fake.prompts).toHaveLength(1)
    fake.asyncTask(ended('turn-1'))
    expect(textOf(await reading)).toBe('publishing. second answer')
    expect(fake.prompts).toHaveLength(2)
  })

  it('leaves the harness alone for a CLI turn that starts while its own turn runs', async () => {
    const onAutonomousTurn = vi.fn()
    const { session } = setupWith({ onAutonomousTurn }, (t) => {
      t.asyncTask(spawned('turn-x', 'turn'))
      t.update(text('answer'))
      return 'end_turn'
    })
    const chunks = await collect(session.stream({ messages: [user('1', 'go')] }))
    expect(textOf(chunks)).toBe('answer')
    expect(onAutonomousTurn).not.toHaveBeenCalled()
  })

  it('stops listing running work once the CLI is gone', async () => {
    const { fake, session } = await afterFirstTurn()
    fake.close(new Error('gone'))
    expect(session.backgroundTasks[0]?.state).toBe('stopped')
  })
})

/** Reported with the call that started it, as codex-acp and claude-agent-acp do. */
const spawnedBy = (id: string, toolCallId: string): AsyncTaskUpdate => ({
  kind: 'spawned',
  id,
  name: id,
  taskType: 'shell',
  canStop: true,
  toolCallId,
})
const listed = (session: ReturnType<typeof setupWith>['session']): readonly string[] =>
  session.backgroundTasks.map((task) => task.id)

/** What a turn does around command `w1`, which it starts on call `exec-1`. */
interface CommandSteps {
  /** Once the command is reported. */
  readonly reported?: (t: FakeTransport) => void
  /** Once the test lets the turn go on. */
  readonly resumed?: (t: FakeTransport) => void
}

/** A turn that starts command `w1` and goes on, to its end, when `go` is called. */
function runsCommand(steps: CommandSteps = {}) {
  const reported = gate()
  const go = gate()
  const script = async (t: FakeTransport): Promise<'end_turn'> => {
    t.update(toolCall('exec-1', { status: 'in_progress' }))
    t.asyncTask(spawnedBy('w1', 'exec-1'))
    steps.reported?.(t)
    reported.open()
    await go.wait
    steps.resumed?.(t)
    t.update(text('done'))
    return 'end_turn'
  }
  return { script, reported: reported.wait, go: go.open }
}

// codex-acp reports every command still running as a background terminal, even one its turn
// is waiting on. Background work is what the CLI left running: past its call, or its turn.
describe('CliSession background work: commands the CLI waits on', () => {
  it('leaves out a command while its call runs, and forgets it once it ends there', async () => {
    // codex-acp's order: the task's end, then its call's.
    const turn = runsCommand({
      resumed: (t) => {
        t.asyncTask(ended('w1'))
        t.update(toolUpdate('exec-1', { status: 'completed' }))
      },
    })
    const { session } = setupWith({}, turn.script)
    const reading = collect(session.stream({ messages: [user('1', 'find it')] }))
    await turn.reported
    expect(listed(session)).toEqual([])
    expect(session.runningBackgroundCount).toBe(0)
    turn.go()
    await reading
    expect(listed(session)).toEqual([])
  })

  it('lists a command whose call returns while it runs on', async () => {
    const turn = runsCommand({
      reported: (t) => {
        t.update(toolUpdate('exec-1', { status: 'completed' }))
      },
    })
    const { session } = setupWith({}, turn.script)
    const reading = collect(session.stream({ messages: [user('1', 'build in the background')] }))
    await turn.reported
    expect(listed(session)).toEqual(['w1'])
    turn.go()
    await reading
  })

  it('lists a command whose call returned before it was reported', async () => {
    const reported = gate()
    const go = gate()
    const { session } = setupWith({}, async (t) => {
      t.update(toolCall('bash-1', { status: 'in_progress' }))
      t.update(toolUpdate('bash-1', { status: 'completed' }))
      t.asyncTask(spawnedBy('b1', 'bash-1'))
      reported.open()
      await go.wait
      return 'end_turn' as const
    })
    const reading = collect(session.stream({ messages: [user('1', 'build in the background')] }))
    await reported.wait
    expect(listed(session)).toEqual(['b1'])
    go.open()
    await reading
  })

  it('lists a command its turn left running', async () => {
    const turn = runsCommand()
    const { session } = setupWith({}, turn.script)
    turn.go()
    await collect(session.stream({ messages: [user('1', 'start the server')] }))
    expect(listed(session)).toEqual(['w1'])
    expect(session.runningBackgroundCount).toBe(1)
  })
})

/** Like Codex: a build goes to the background on call `exec-1`, and the turn ends. */
function quietBuild(t: FakeTransport): 'end_turn' {
  t.asyncTask(spawnedBy('b1', 'exec-1'))
  t.update(text('started'))
  return 'end_turn'
}

/** Like Codex once the build ends: its output, its end, then its exit code, all outside a turn. */
function quietBuildEnds(fake: FakeTransport): void {
  fake.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'exec-1',
    _meta: { terminal_output_delta: { data: 'BUILD_OK\n', terminal_id: 'exec-1' } },
  })
  fake.asyncTask(ended('b1'))
  fake.update({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'exec-1',
    status: 'completed',
    _meta: { terminal_exit: { exit_code: 0, signal: null, terminal_id: 'exec-1' } },
  })
}

// Codex leaves a finished command's result unread until the user writes again; the plugin
// does not write on the user's behalf.
describe('CliSession background work: a CLI that stays idle', () => {
  it('sends nothing of its own once the command ends', async () => {
    const onAutonomousTurn = vi.fn()
    const { fake, session } = setupWith({ onAutonomousTurn }, quietBuild)
    await collect(session.stream({ messages: [user('1', 'build, then publish')] }))
    quietBuildEnds(fake)
    expect(session.backgroundTasks[0]?.state).toBe('completed')
    expect(fake.prompts).toHaveLength(1)
    expect(onAutonomousTurn).not.toHaveBeenCalled()
  })

  it('keeps a command ending during a later turn out of that turn', async () => {
    const hold = gate()
    const { fake, session } = setupWith({}, quietBuild, async (t) => {
      await hold.wait
      t.update(text('answer'))
      return 'end_turn' as const
    })
    await collect(session.stream({ messages: [user('1', 'build, then publish')] }))
    const reading = collect(session.stream({ messages: [user('1', 'go'), assistant(), user('2', 'next')] }))
    await vi.waitFor(() => {
      expect(fake.prompts).toHaveLength(2)
    })
    quietBuildEnds(fake)
    hold.open()
    const chunks = await reading
    expect(textOf(chunks)).toBe('answer')
    expect(chunks.some((chunk) => chunk.type === 'block-end' && chunk.block.type === 'tool-call')).toBe(false)
  })
})
