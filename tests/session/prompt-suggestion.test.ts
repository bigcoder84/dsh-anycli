import { describe, expect, it } from 'vitest'
import { MAX_SUGGESTION_CHARS, PromptSuggestions, readPromptSuggestion } from '../../src/session/prompt-suggestion.ts'

const published = (...texts: unknown[]) => ({ promptSuggestions: { suggestions: texts.map((text) => ({ text })) } })

// The shape both claude-agent-acp and codex-acp were seen sending under the AIR profile.
describe('readPromptSuggestion', () => {
  it('reads the text the adapter published', () => {
    expect(readPromptSuggestion(published('yes, add the tests'))).toBe('yes, add the tests')
  })

  it('takes the first text that says something', () => {
    expect(readPromptSuggestion(published('  ', 'Commit it.'))).toBe('Commit it.')
  })

  it('folds the text into one line', () => {
    expect(readPromptSuggestion(published('  fix it\n\nthen  rerun  '))).toBe('fix it then rerun')
  })

  it.each([
    ['an empty list', published()],
    ['only blank texts', published('   ', '\n')],
    ['texts that are not strings', published(3, null)],
  ])('reads %s as a clear', (_name, meta) => {
    expect(readPromptSuggestion(meta)).toBeNull()
  })

  it('drops a suggestion the composer would run as a command', () => {
    expect(readPromptSuggestion(published('/compact'))).toBeNull()
  })

  it('drops a suggestion longer than any message a user would take whole', () => {
    expect(readPromptSuggestion(published('a'.repeat(MAX_SUGGESTION_CHARS + 1)))).toBeNull()
    expect(readPromptSuggestion(published('a'.repeat(MAX_SUGGESTION_CHARS)))).toHaveLength(MAX_SUGGESTION_CHARS)
  })

  it.each([
    ['no meta', undefined],
    ['a title update', { codex: { threadStatus: { type: 'idle' } } }],
    ['a malformed value', { promptSuggestions: 'yes' }],
    ['a value without a list', { promptSuggestions: { suggestions: 'yes' } }],
  ])('ignores %s', (_name, meta) => {
    expect(readPromptSuggestion(meta)).toBeUndefined()
  })
})

describe('PromptSuggestions', () => {
  it('holds nothing until the CLI publishes', () => {
    expect(new PromptSuggestions().latest).toBeUndefined()
  })

  it('keeps the latest suggestion, each with an id of its own', () => {
    const suggestions = new PromptSuggestions()
    suggestions.observe(published('yes'))
    const first = suggestions.latest
    suggestions.observe(published('yes'))
    expect(suggestions.latest?.text).toBe('yes')
    expect(suggestions.latest?.id).not.toBe(first?.id)
  })

  it('forgets the suggestion when the CLI clears it', () => {
    const suggestions = new PromptSuggestions()
    suggestions.observe(published('yes'))
    suggestions.observe(published())
    expect(suggestions.latest).toBeUndefined()
  })

  it('keeps the suggestion through an update about something else', () => {
    const suggestions = new PromptSuggestions()
    suggestions.observe(published('yes'))
    suggestions.observe({ codex: { threadStatus: { type: 'idle' } } })
    expect(suggestions.latest?.text).toBe('yes')
  })

  it('forgets the suggestion when told to', () => {
    const suggestions = new PromptSuggestions()
    suggestions.observe(published('yes'))
    suggestions.clear()
    expect(suggestions.latest).toBeUndefined()
  })
})
