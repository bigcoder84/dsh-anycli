import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../../../src/client/suggestion/suggestion-api.ts'
import {
  SUGGESTION_POLL_MS,
  SUGGESTION_WAIT_MS,
  pollSuggestion,
} from '../../../src/client/suggestion/use-suggestion.ts'

const NEXT: Suggestion = { id: 's-1', text: 'go' }

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

// A CLI publishes its prediction after the turn ended, Codex up to ~15s later.
describe('pollSuggestion', () => {
  it('asks again until the suggestion arrives, then stops', async () => {
    const answers: (Suggestion | null)[] = [null, null, NEXT]
    const read = vi.fn(() => Promise.resolve(answers.shift() ?? null))
    const found = vi.fn()
    pollSuggestion(read, SUGGESTION_WAIT_MS, found)
    await vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 5)
    expect(found).toHaveBeenCalledWith(NEXT)
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('asks once when there is nothing to wait for', async () => {
    const read = vi.fn(() => Promise.resolve(null))
    pollSuggestion(read, 0, vi.fn())
    await vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 5)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('gives up once the wait is over', async () => {
    const read = vi.fn(() => Promise.resolve(null))
    pollSuggestion(read, SUGGESTION_WAIT_MS, vi.fn())
    await vi.advanceTimersByTimeAsync(SUGGESTION_WAIT_MS * 2)
    const asked = read.mock.calls.length
    expect(asked).toBeLessThanOrEqual(Math.ceil(SUGGESTION_WAIT_MS / SUGGESTION_POLL_MS) + 1)
    await vi.advanceTimersByTimeAsync(SUGGESTION_WAIT_MS)
    expect(read).toHaveBeenCalledTimes(asked)
  })

  it('treats a failed read like an empty one', async () => {
    const answers = [Promise.reject(new Error('offline')), Promise.resolve(NEXT)]
    const found = vi.fn()
    pollSuggestion(() => answers.shift() ?? Promise.resolve(null), SUGGESTION_WAIT_MS, found)
    await vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 2)
    expect(found).toHaveBeenCalledWith(NEXT)
  })

  it('stops asking, and ignores an answer still on its way, once stopped', async () => {
    let answer: (value: Suggestion | null) => void = () => undefined
    const read = vi.fn(
      () =>
        new Promise<Suggestion | null>((resolve) => {
          answer = resolve
        }),
    )
    const found = vi.fn()
    const stop = pollSuggestion(read, SUGGESTION_WAIT_MS, found)
    stop()
    answer(NEXT)
    await vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 3)
    expect(found).not.toHaveBeenCalled()
    expect(read).toHaveBeenCalledTimes(1)
  })
})
