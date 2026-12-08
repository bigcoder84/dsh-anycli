import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCliSetup, isBusy } from '../../src/client/cli-setup.ts'
import type { CliSetupApi, CliSetupEntry } from '../../src/client/cli-setup-api.ts'

const IDLE: CliSetupEntry = { id: 'cli-claude', state: 'missing', downloadable: true }
const RUNNING: CliSetupEntry = { ...IDLE, running: { step: 'download', elapsedMs: 0 } }
const CHECKING: CliSetupEntry = { ...IDLE, state: 'checking' }

function api(replies: readonly (readonly CliSetupEntry[])[]) {
  let index = 0
  const next = () => Promise.resolve(replies[Math.min(index++, replies.length - 1)] ?? [])
  return { read: vi.fn(next), detect: vi.fn(next), act: vi.fn(next) } satisfies CliSetupApi
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('isBusy', () => {
  it('is true while a job runs or a program is being checked', () => {
    expect(isBusy([IDLE])).toBe(false)
    expect(isBusy([RUNNING])).toBe(true)
    expect(isBusy([CHECKING])).toBe(true)
  })
})

describe('createCliSetup', () => {
  it('checks when the page opens, reads while something runs, and stops once it settles', async () => {
    const backend = api([[CHECKING], [RUNNING], [IDLE]])
    const store = createCliSetup(backend)
    const listener = vi.fn()
    store.subscribe(listener)
    store.watch()
    await vi.advanceTimersByTimeAsync(0)
    expect(backend.detect).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().entries).toEqual([CHECKING])
    await vi.advanceTimersByTimeAsync(2_000)
    expect(store.getSnapshot().entries).toEqual([IDLE])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(backend.read).toHaveBeenCalledTimes(2)
    expect(listener).toHaveBeenCalled()
  })

  it('stops reading when the page closes', async () => {
    const backend = api([[RUNNING]])
    const store = createCliSetup(backend)
    const stop = store.watch()
    await vi.advanceTimersByTimeAsync(0)
    stop()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(backend.read).not.toHaveBeenCalled()
  })

  it('sends an action and keeps its answer, reading nothing more while nobody watches', async () => {
    const backend = api([[RUNNING]])
    const store = createCliSetup(backend)
    store.act('cli-claude', 'download')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(backend.act).toHaveBeenCalledWith('cli-claude', 'download')
    expect(store.getSnapshot().entries).toEqual([RUNNING])
    expect(backend.read).not.toHaveBeenCalled()
  })

  it('keeps why a request failed until the next one succeeds', async () => {
    const backend: CliSetupApi = {
      read: vi.fn(() => Promise.resolve([IDLE])),
      detect: vi.fn(() => Promise.reject(new Error('HTTP 502'))),
      act: vi.fn(() => Promise.resolve([IDLE])),
    }
    const store = createCliSetup(backend)
    store.watch()
    await vi.advanceTimersByTimeAsync(0)
    expect(store.getSnapshot().failure).toBe('HTTP 502')
    store.act('cli-claude', 'download')
    await vi.advanceTimersByTimeAsync(0)
    expect(store.getSnapshot()).toEqual({ entries: [IDLE], failure: undefined })
  })

  it('lets a listener unsubscribe', async () => {
    const store = createCliSetup(api([[IDLE]]))
    const listener = vi.fn()
    store.subscribe(listener)()
    store.watch()
    await vi.advanceTimersByTimeAsync(0)
    expect(listener).not.toHaveBeenCalled()
  })
})
