/**
 * The background work of one CLI session, as its `asyncTasks` updates report it: commands
 * and monitors running past the turn that started them, and the turns the CLI starts on
 * its own when one of them finishes. The composer's task bar reads the list; the session
 * reads the turn signals to take such a turn into the harness. A command its turn still
 * waits on is reported too (codex-acp reports every command still running); it stays out
 * of the list until the CLI leaves it running, and is forgotten if it ends first.
 * @module dsh-anycli/session/background-tasks
 */

import { AUTONOMOUS_TURN_TYPE } from '../async-tasks.ts'
import type { AsyncTaskState, AsyncTaskUpdate } from '../async-tasks.ts'

/** One task as the task bar shows it. */
export interface BackgroundTask {
  readonly id: string
  readonly name: string
  /** `shell`, `monitor`, `turn`, or another type the CLI names. */
  readonly taskType: string
  readonly description?: string
  readonly state: AsyncTaskState
  readonly canStop: boolean
  /** Epoch milliseconds. */
  readonly startedAt: number
  readonly endedAt?: number
  readonly summary?: string
  /** The tool call that started it, whose later updates carry its output. */
  readonly toolCallId?: string
}

/**
 * What an update means for the CLI's turns: a turn of its own started or ended, or a task
 * of any other kind finished, which may call for a turn the CLI does not start itself.
 */
export type TurnSignal =
  | { readonly type: 'started'; readonly taskId: string; readonly reason: string }
  | { readonly type: 'ended'; readonly taskId: string; readonly state: AsyncTaskState }
  | { readonly type: 'finished'; readonly taskId: string; readonly state: AsyncTaskState }

/** Finished tasks kept for the task bar; the oldest go first. */
const KEPT_FINISHED = 20

const STATE_WORDS: Readonly<Record<AsyncTaskState, string>> = {
  running: '仍在运行',
  completed: '已完成',
  failed: '失败',
  stopped: '已停止',
}

const isTurn = (task: BackgroundTask): boolean => task.taskType === AUTONOMOUS_TURN_TYPE

/** Every finished task beyond the newest {@link KEPT_FINISHED} is dropped. */
function trimmed(tasks: readonly BackgroundTask[]): readonly BackgroundTask[] {
  const finished = tasks.filter((task) => task.state !== 'running')
  if (finished.length <= KEPT_FINISHED) return tasks
  const dropped = new Set(
    [...finished]
      .sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0))
      .slice(0, finished.length - KEPT_FINISHED)
      .map((task) => task.id),
  )
  return tasks.filter((task) => !dropped.has(task.id))
}

/** The background tasks of one CLI session. */
export class BackgroundTasks {
  private tasks: readonly BackgroundTask[] = []
  /** Ids of running tasks whose call the CLI still waits on: work of its turn, not background. */
  private awaited: ReadonlySet<string> = new Set()
  /** The last task that ended, which usually is why the CLI starts a turn next. */
  private lastEnded: BackgroundTask | undefined

  constructor(private readonly now: () => number = Date.now) {}

  /** The background work: every task but those the CLI's turn still waits on, oldest first. */
  get list(): readonly BackgroundTask[] {
    return this.tasks.filter((task) => !this.awaited.has(task.id))
  }

  /** Every task, those the CLI still waits on included. */
  get all(): readonly BackgroundTask[] {
    return this.tasks
  }

  /**
   * Take in one update.
   * @param update - the update, checked.
   * @param awaited - for a spawn, whether the CLI's turn waits on the call that started it.
   * @returns what it means for the CLI's turns, if anything.
   */
  apply(update: AsyncTaskUpdate, awaited = false): TurnSignal | undefined {
    switch (update.kind) {
      case 'spawned':
        return this.spawn(update, awaited)
      case 'progress':
        this.patch(update.id, (task) => ({
          ...task,
          ...(update.name === undefined ? {} : { name: update.name }),
          ...(update.description === undefined ? {} : { description: update.description }),
        }))
        return undefined
      case 'state':
        return this.settle(update)
    }
  }

  /**
   * The call that started a task returned; a task still running from it runs on its own.
   * @param toolCallId - the call.
   */
  callReturned(toolCallId: string): void {
    const released = new Set(this.tasks.filter((task) => task.toolCallId === toolCallId).map((task) => task.id))
    this.awaited = new Set([...this.awaited].filter((id) => !released.has(id)))
  }

  /** The turn ended: whatever it left running runs on its own. */
  releaseAll(): void {
    this.awaited = new Set()
  }

  /** The CLI is gone, and its background work with it. */
  stopAll(): void {
    const at = this.now()
    this.tasks = this.tasks.map((task) =>
      task.state === 'running' ? { ...task, state: 'stopped', endedAt: at } : task,
    )
  }

  private spawn(update: Extract<AsyncTaskUpdate, { kind: 'spawned' }>, awaited: boolean): TurnSignal | undefined {
    const task: BackgroundTask = {
      id: update.id,
      name: update.name,
      taskType: update.taskType,
      ...(update.description === undefined ? {} : { description: update.description }),
      state: 'running',
      canStop: update.canStop,
      startedAt: this.now(),
      ...(update.toolCallId === undefined ? {} : { toolCallId: update.toolCallId }),
    }
    // A repeated spawn re-announces a task; it keeps its place in the list.
    const known = this.tasks.some((existing) => existing.id === task.id)
    this.tasks = trimmed(
      known ? this.tasks.map((existing) => (existing.id === task.id ? task : existing)) : [...this.tasks, task],
    )
    if (awaited && !known && !isTurn(task)) this.awaited = new Set([...this.awaited, task.id])
    if (!isTurn(task) || known) return undefined
    return { type: 'started', taskId: task.id, reason: this.reasonForTurn() }
  }

  private settle(update: Extract<AsyncTaskUpdate, { kind: 'state' }>): TurnSignal | undefined {
    const before = this.tasks.find((task) => task.id === update.id)
    if (before === undefined) return undefined
    if (this.awaited.has(before.id)) {
      this.settleAwaited(before.id, update.state)
      return undefined
    }
    const settled: BackgroundTask = {
      ...before,
      state: update.state,
      ...(update.state === 'running' ? {} : { endedAt: this.now() }),
      ...(update.summary === undefined ? {} : { summary: update.summary }),
    }
    this.tasks = trimmed(this.tasks.map((task) => (task.id === update.id ? settled : task)))
    if (update.state === 'running' || before.state !== 'running') return undefined
    if (!isTurn(settled)) {
      this.lastEnded = settled
      return { type: 'finished', taskId: settled.id, state: update.state }
    }
    return { type: 'ended', taskId: settled.id, state: update.state }
  }

  /** A task its turn waited on to the end was never background work: it is forgotten, untold. */
  private settleAwaited(id: string, state: AsyncTaskState): void {
    if (state === 'running') return
    this.tasks = this.tasks.filter((task) => task.id !== id)
    this.awaited = new Set([...this.awaited].filter((awaitedId) => awaitedId !== id))
  }

  private patch(id: string, change: (task: BackgroundTask) => BackgroundTask): void {
    this.tasks = this.tasks.map((task) => (task.id === id ? change(task) : task))
  }

  /** Why the CLI went back to work, in the user's words; the CLI's own reason is English. */
  private reasonForTurn(): string {
    const ended = this.lastEnded
    this.lastEnded = undefined
    return ended === undefined ? '后台任务有新动态' : `后台任务「${ended.name}」${STATE_WORDS[ended.state]}`
  }
}
