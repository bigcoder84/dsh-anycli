import { describe, expect, it } from 'vitest'
import type { AsyncTaskUpdate } from '../../src/async-tasks.ts'
import { BackgroundTasks } from '../../src/session/background-tasks.ts'

const spawned = (id: string, taskType = 'shell', name = `task ${id}`): AsyncTaskUpdate => ({
  kind: 'spawned',
  id,
  name,
  taskType,
  canStop: true,
})
const state = (
  id: string,
  value: 'running' | 'completed' | 'failed' | 'stopped',
  summary?: string,
): AsyncTaskUpdate => ({
  kind: 'state',
  id,
  state: value,
  ...(summary === undefined ? {} : { summary }),
})

function clock(): { now: () => number; advance: (ms: number) => void } {
  let at = 1000
  return {
    now: () => at,
    advance: (ms) => {
      at += ms
    },
  }
}

describe('BackgroundTasks', () => {
  it('follows a command from start to end', () => {
    const time = clock()
    const tasks = new BackgroundTasks(time.now)
    expect(tasks.apply(spawned('b1', 'shell', 'npm run build'))).toBeUndefined()
    time.advance(500)
    expect(tasks.apply({ kind: 'progress', id: 'b1', description: 'building' })).toBeUndefined()
    expect(tasks.apply(state('b1', 'failed', 'exit 1'))).toEqual({ type: 'finished', taskId: 'b1', state: 'failed' })
    expect(tasks.list).toEqual([
      {
        id: 'b1',
        name: 'npm run build',
        taskType: 'shell',
        description: 'building',
        state: 'failed',
        canStop: true,
        startedAt: 1000,
        endedAt: 1500,
        summary: 'exit 1',
      },
    ])
  })

  it('keeps the tool call that started a task, and signals its end only once', () => {
    const tasks = new BackgroundTasks()
    tasks.apply({ kind: 'spawned', id: 'b1', name: 'build', taskType: 'shell', canStop: true, toolCallId: 'exec-1' })
    expect(tasks.list[0]?.toolCallId).toBe('exec-1')
    expect(tasks.apply(state('b1', 'completed'))).toEqual({ type: 'finished', taskId: 'b1', state: 'completed' })
    expect(tasks.apply(state('b1', 'completed'))).toBeUndefined()
  })

  it('signals the turn the CLI starts after a task ends, naming that task', () => {
    const tasks = new BackgroundTasks()
    tasks.apply(spawned('b1', 'shell', 'npm run build'))
    tasks.apply(state('b1', 'completed'))
    expect(tasks.apply(spawned('turn-1', 'turn', 'Claude is working'))).toEqual({
      type: 'started',
      taskId: 'turn-1',
      reason: '后台任务「npm run build」已完成',
    })
    expect(tasks.apply(state('turn-1', 'completed'))).toEqual({ type: 'ended', taskId: 'turn-1', state: 'completed' })
    // Settled once; a repeat says nothing new.
    expect(tasks.apply(state('turn-1', 'completed'))).toBeUndefined()
  })

  it('names a failed or stopped task, and has a reason with no task behind it', () => {
    const tasks = new BackgroundTasks()
    tasks.apply(spawned('b1', 'shell', 'deploy'))
    tasks.apply(state('b1', 'stopped'))
    expect(tasks.apply(spawned('turn-1', 'turn'))).toMatchObject({ reason: '后台任务「deploy」已停止' })
    tasks.apply(state('turn-1', 'completed'))
    // The task that explained one turn does not explain the next.
    expect(tasks.apply(spawned('turn-2', 'turn'))).toMatchObject({ reason: '后台任务有新动态' })
    tasks.apply(spawned('b2', 'monitor', 'tail'))
    tasks.apply(state('b2', 'failed'))
    expect(tasks.apply(spawned('turn-3', 'turn'))).toMatchObject({ reason: '后台任务「tail」失败' })
  })

  it('takes a repeated spawn as the same task', () => {
    const tasks = new BackgroundTasks()
    tasks.apply(spawned('turn-1', 'turn'))
    expect(tasks.apply(spawned('turn-1', 'turn', 'renamed'))).toBeUndefined()
    expect(tasks.list.map((task) => task.name)).toEqual(['renamed'])
  })

  it('ignores updates for tasks it never saw, and a state that is still running', () => {
    const tasks = new BackgroundTasks()
    expect(tasks.apply(state('ghost', 'completed'))).toBeUndefined()
    tasks.apply({ kind: 'progress', id: 'ghost', name: 'x' })
    expect(tasks.list).toEqual([])
    tasks.apply(spawned('b1'))
    expect(tasks.apply(state('b1', 'running'))).toBeUndefined()
    expect(tasks.list[0]).not.toHaveProperty('endedAt')
  })

  it('stops everything still running when the CLI goes away', () => {
    const time = clock()
    const tasks = new BackgroundTasks(time.now)
    tasks.apply(spawned('b1'))
    tasks.apply(spawned('b2'))
    tasks.apply(state('b2', 'completed'))
    time.advance(10)
    tasks.stopAll()
    expect(tasks.list.map(({ id, state: value, endedAt }) => ({ id, value, endedAt }))).toEqual([
      { id: 'b1', value: 'stopped', endedAt: 1010 },
      { id: 'b2', value: 'completed', endedAt: 1000 },
    ])
  })

  it('keeps only the newest finished tasks, and every running one', () => {
    const time = clock()
    const tasks = new BackgroundTasks(time.now)
    tasks.apply(spawned('live'))
    for (let index = 0; index < 25; index += 1) {
      tasks.apply(spawned(`done-${index}`))
      time.advance(1)
      tasks.apply(state(`done-${index}`, 'completed'))
    }
    const ids = tasks.list.map((task) => task.id)
    expect(ids).toHaveLength(21)
    expect(ids[0]).toBe('live')
    expect(ids).not.toContain('done-4')
    expect(ids).toContain('done-5')
  })

  describe('a command its turn waits on', () => {
    const onCall = (id: string, toolCallId: string): AsyncTaskUpdate => ({
      kind: 'spawned',
      id,
      name: `task ${id}`,
      taskType: 'shell',
      canStop: true,
      toolCallId,
    })
    const ids = (tasks: BackgroundTasks): readonly string[] => tasks.list.map((task) => task.id)

    it('stays out of the list until its call returns', () => {
      const tasks = new BackgroundTasks()
      tasks.apply(onCall('w1', 'exec-1'), true)
      tasks.apply(onCall('w2', 'exec-2'), true)
      expect(ids(tasks)).toEqual([])
      expect(tasks.all.map((task) => task.id)).toEqual(['w1', 'w2'])
      expect(tasks.apply(state('w1', 'running'))).toBeUndefined()
      tasks.callReturned('exec-1')
      expect(ids(tasks)).toEqual(['w1'])
    })

    it('is forgotten, with nothing to tell, when it ends first', () => {
      const tasks = new BackgroundTasks()
      tasks.apply(onCall('w1', 'exec-1'), true)
      expect(tasks.apply(state('w1', 'completed'))).toBeUndefined()
      expect(tasks.all).toEqual([])
      // The CLI's turn then starts on its own; no task of the user's is why.
      expect(tasks.apply(spawned('turn-1', 'turn'))).toEqual({
        type: 'started',
        taskId: 'turn-1',
        reason: '后台任务有新动态',
      })
    })

    it('is background work once the turn ends, and stays so when announced again', () => {
      const tasks = new BackgroundTasks()
      tasks.apply(onCall('w1', 'exec-1'), true)
      tasks.releaseAll()
      tasks.apply(onCall('w1', 'exec-1'), true)
      expect(ids(tasks)).toEqual(['w1'])
      expect(tasks.apply(state('w1', 'completed'))).toEqual({ type: 'finished', taskId: 'w1', state: 'completed' })
    })

    it('never holds back a turn the CLI starts', () => {
      const tasks = new BackgroundTasks()
      expect(tasks.apply(spawned('turn-1', 'turn'), true)?.type).toBe('started')
      expect(ids(tasks)).toEqual(['turn-1'])
    })
  })
})
