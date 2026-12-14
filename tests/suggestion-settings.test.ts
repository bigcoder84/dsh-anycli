import { describe, expect, it, vi } from 'vitest'
import {
  SUGGESTION_OFF_ENV,
  SuggestionSettings,
  formatSuggestionSettings,
  parseSuggestionSettings,
} from '../src/suggestion-settings.ts'

describe('parseSuggestionSettings', () => {
  it('reads what was saved', () => {
    expect(parseSuggestionSettings(formatSuggestionSettings(false))).toBe(false)
    expect(parseSuggestionSettings(formatSuggestionSettings(true))).toBe(true)
  })

  it.each([
    ['no file', undefined],
    ['a torn file', '{"version":1,'],
    ['another version', JSON.stringify({ version: 2, enabled: false })],
    ['a value that is not a switch', JSON.stringify({ version: 1, enabled: 'no' })],
  ])('keeps suggestions on for %s', (_name, text) => {
    expect(parseSuggestionSettings(text)).toBe(true)
  })
})

describe('SuggestionSettings', () => {
  it('saves a change before it applies', async () => {
    const persist = vi.fn(() => Promise.resolve())
    const settings = new SuggestionSettings(true, persist)
    await settings.set(false)
    expect(persist).toHaveBeenCalledWith(formatSuggestionSettings(false))
    expect(settings.enabled).toBe(false)
  })

  it('keeps the old value when the save fails', async () => {
    const settings = new SuggestionSettings(true, () => Promise.reject(new Error('disk full')))
    await expect(settings.set(false)).rejects.toThrow('disk full')
    expect(settings.enabled).toBe(true)
  })

  it('leaves a CLI’s environment alone while suggestions are on', () => {
    const env = { CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: 'true', FOO: '1' }
    expect(new SuggestionSettings(true, vi.fn()).envFor(env)).toBe(env)
  })

  it('tells a CLI started while suggestions are off not to predict', () => {
    expect(new SuggestionSettings(false, vi.fn()).envFor({ FOO: '1' })).toEqual({ FOO: '1', ...SUGGESTION_OFF_ENV })
  })
})
