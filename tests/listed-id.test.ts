import { describe, expect, it } from 'vitest'
import { listedId } from '../src/constants.ts'

// The rows claude-agent-acp 0.119.1 reports, the default one named by its description.
const CLAUDE = [
  { value: 'default', name: 'Opus 5.6' },
  { value: 'opus', name: 'Opus 5.6' },
  { value: 'fable', name: 'Fable 5.2' },
  { value: 'haiku', name: 'Haiku 5.5' },
  { value: 'claude-fable-5', name: 'Fable 5' },
]

describe('listedId', () => {
  it('keeps an id the CLI lists', () => {
    expect(listedId(CLAUDE, 'claude-fable-5')).toBe('claude-fable-5')
    expect(listedId(CLAUDE, 'default')).toBe('default')
  })

  it.each([
    ['claude-fable-5-2', 'fable'],
    ['anthropic/claude-fable-5.2', 'fable'],
    ['claude-haiku-5-5-20261001', 'haiku'],
    ['claude-opus-5-6', 'opus'],
  ])('finds the row that now stands for %s', (model, row) => {
    expect(listedId(CLAUDE, model)).toBe(row)
  })

  it.each([
    ['another version', 'claude-opus-5-5'],
    ['a version that only starts the same', 'claude-fable-5-3'],
    ['a longer version', 'claude-fable-5-2-1'],
    ['a version that only ends the same', 'claude-fable-6-5-2'],
    ['a variant', 'claude-fable-5-2[1m]'],
    ['a family alone', 'claude-fable'],
  ])('leaves %s alone', (_case, model) => {
    expect(listedId(CLAUDE, model)).toBe(model)
  })

  it('needs a version in the name, as a plain word is no proof of the same model', () => {
    expect(listedId([{ value: 's', name: 'Small' }], 'extra-small')).toBe('extra-small')
  })

  it('needs a word in the name, as a bare number is none either', () => {
    expect(listedId([{ value: 'q', name: '千问 3.5' }], 'other-3-5')).toBe('other-3-5')
  })

  it('does not choose between two rows of one name', () => {
    const tiers = [
      { value: 'free', name: 'Hy 4' },
      { value: 'paid', name: 'Hy 4' },
    ]
    expect(listedId(tiers, 'tencent-hy-4')).toBe('tencent-hy-4')
  })
})
