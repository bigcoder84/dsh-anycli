import { describe, expect, it, vi } from 'vitest'
import {
  LAST_MODES_STORAGE_KEY,
  LAST_SELECTIONS_STORAGE_KEY,
  createLastSelections,
  parseLastModes,
  parseLastSelections,
} from '../../src/client/last-selections.ts'
import type { LastSelectionsStorage } from '../../src/client/last-selections.ts'

function memoryStorage(initial: Readonly<Record<string, string>> = {}) {
  let items = initial
  const storage: LastSelectionsStorage & { read(key: string): string | undefined } = {
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => {
      items = { ...items, [key]: value }
    },
    read: (key) => items[key],
  }
  return storage
}

const LUNA = { provider: 'cli-codex', model: 'gpt-6-luna', reasoningEffort: 'low' }

describe('parseLastSelections', () => {
  it('keeps well-formed selections and drops the rest', () => {
    const raw = JSON.stringify({
      'cli-codex': LUNA,
      'cli-claude': { provider: 'cli-claude', model: 'opus' },
      broken: { provider: 'cli-x' },
      effort: { provider: 'cli-x', model: 'm', reasoningEffort: 3 },
    })
    expect(parseLastSelections(raw)).toEqual({
      'cli-codex': LUNA,
      'cli-claude': { provider: 'cli-claude', model: 'opus' },
      effort: { provider: 'cli-x', model: 'm' },
    })
  })

  it('reads nothing from a missing or corrupt entry', () => {
    expect(parseLastSelections(null)).toEqual({})
    expect(parseLastSelections('{nope')).toEqual({})
    expect(parseLastSelections('[]')).toEqual({})
  })
})

describe('createLastSelections', () => {
  it('remembers the last selection of each entry and keeps it for the next load', () => {
    const storage = memoryStorage()
    const selections = createLastSelections(storage)
    selections.remember('cli-codex', LUNA)
    selections.remember('deepseek-official', { provider: 'deepseek-account', model: 'deepseek-v4' })
    expect(selections.get('cli-codex')).toEqual(LUNA)
    const reloaded = createLastSelections(storage)
    expect(reloaded.get('deepseek-official')).toEqual({ provider: 'deepseek-account', model: 'deepseek-v4' })
    expect(parseLastSelections(storage.read(LAST_SELECTIONS_STORAGE_KEY) ?? null)).toEqual({
      'cli-codex': LUNA,
      'deepseek-official': { provider: 'deepseek-account', model: 'deepseek-v4' },
    })
  })

  // A session re-renders often with the same selection; only a change is written.
  it('writes nothing when the selection is the one it already has', () => {
    const storage = memoryStorage()
    const setItem = vi.spyOn(storage, 'setItem')
    const selections = createLastSelections(storage)
    selections.remember('cli-codex', LUNA)
    selections.remember('cli-codex', { ...LUNA })
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('drops a level that is no longer chosen', () => {
    const selections = createLastSelections(memoryStorage())
    selections.remember('cli-codex', LUNA)
    selections.remember('cli-codex', { provider: 'cli-codex', model: 'gpt-6-luna' })
    expect(selections.get('cli-codex')).toEqual({ provider: 'cli-codex', model: 'gpt-6-luna' })
  })

  it('keeps working when storage throws', () => {
    const selections = createLastSelections({
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    selections.remember('cli-codex', LUNA)
    expect(selections.get('cli-codex')).toEqual(LUNA)
  })
})

// The mode last picked for each CLI, which a new session of that CLI starts on.
describe('the CLI modes it remembers', () => {
  it('keeps one mode per CLI, across a reload', () => {
    const storage = memoryStorage()
    const first = createLastSelections(storage)
    first.rememberMode('cli-grok', 'yolo')
    first.rememberMode('cli-claude', 'acceptEdits')
    first.rememberMode('cli-grok', 'ask')
    const reloaded = createLastSelections(storage)
    expect(reloaded.modeFor('cli-grok')).toBe('ask')
    expect(reloaded.modeFor('cli-claude')).toBe('acceptEdits')
    expect(reloaded.modeFor('cli-codex')).toBeUndefined()
    expect(JSON.parse(storage.read(LAST_MODES_STORAGE_KEY) ?? '{}')).toEqual({
      'cli-grok': 'ask',
      'cli-claude': 'acceptEdits',
    })
  })

  it('writes nothing when the mode is the one it already has', () => {
    const storage = memoryStorage()
    const setItem = vi.spyOn(storage, 'setItem')
    const selections = createLastSelections(storage)
    selections.rememberMode('cli-grok', 'yolo')
    selections.rememberMode('cli-grok', 'yolo')
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('reads only well-formed modes', () => {
    expect(parseLastModes(null)).toEqual({})
    expect(parseLastModes('not json')).toEqual({})
    expect(parseLastModes('["yolo"]')).toEqual({})
    expect(parseLastModes(JSON.stringify({ 'cli-grok': 'yolo', bad: 3, empty: '' }))).toEqual({ 'cli-grok': 'yolo' })
  })

  it('keeps working when storage throws', () => {
    const selections = createLastSelections({
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    selections.rememberMode('cli-grok', 'yolo')
    expect(selections.modeFor('cli-grok')).toBe('yolo')
  })
})
