import { describe, expect, it } from 'vitest'
import { addTokens, readPromptTokens, readTurnTokens } from '../../src/session/token-usage.ts'

describe('readTurnTokens', () => {
  it('reads the counters ACP names', () => {
    expect(
      readTurnTokens({
        totalTokens: 135,
        inputTokens: 10,
        outputTokens: 20,
        cachedReadTokens: 100,
        cachedWriteTokens: 5,
      }),
    ).toEqual({ input: 10, cachedRead: 100, cachedWrite: 5, output: 20 })
  })

  it('counts a missing or broken cache counter as zero', () => {
    expect(readTurnTokens({ inputTokens: 1, outputTokens: 2, cachedReadTokens: null, cachedWriteTokens: -1 })).toEqual({
      input: 1,
      cachedRead: 0,
      cachedWrite: 0,
      output: 2,
    })
  })

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['no input count', { outputTokens: 2 }],
    ['a count that is not a number', { inputTokens: '1', outputTokens: 2 }],
  ])('reads %s as no figures', (_name, usage) => {
    expect(readTurnTokens(usage)).toBeUndefined()
  })
})

/** As Grok Build 2.0.15 reports a turn: in the answer's `_meta`, input counting the whole prompt. */
const grokMeta = (fields: object = {}) => ({
  sessionId: 's',
  usage: {
    inputTokens: 43277,
    outputTokens: 22,
    totalTokens: 43299,
    cachedReadTokens: 42496,
    cacheCreationTokens: 0,
    reasoningTokens: 15,
    ...fields,
  },
})

describe('readPromptTokens', () => {
  it("prefers ACP's own usage", () => {
    expect(readPromptTokens({ inputTokens: 10, outputTokens: 20 }, grokMeta())).toEqual({
      input: 10,
      cachedRead: 0,
      cachedWrite: 0,
      output: 20,
    })
  })

  // Grok Build's input is the whole prompt; the meter counts the uncached part as input.
  it("reads Grok Build's usage from the answer's _meta, taking the cached part out of the input", () => {
    expect(readPromptTokens(undefined, grokMeta())).toEqual({
      input: 781,
      cachedRead: 42496,
      cachedWrite: 0,
      output: 22,
    })
    expect(readPromptTokens(null, grokMeta({ cacheCreationTokens: 81 }))).toEqual({
      input: 700,
      cachedRead: 42496,
      cachedWrite: 81,
      output: 22,
    })
  })

  it('never counts input below zero', () => {
    expect(readPromptTokens(undefined, grokMeta({ inputTokens: 10 }))?.input).toBe(0)
  })

  it.each([
    ['no _meta', undefined],
    ['a _meta without usage', { sessionId: 's' }],
    ['a usage without counts', { usage: { inputTokens: 'many' } }],
  ])('reads %s as no figures', (_name, meta) => {
    expect(readPromptTokens(undefined, meta)).toBeUndefined()
  })
})

describe('addTokens', () => {
  const one = { input: 1, cachedRead: 2, cachedWrite: 3, output: 4 }

  it('adds each counter', () => {
    expect(addTokens(one, one)).toEqual({ input: 2, cachedRead: 4, cachedWrite: 6, output: 8 })
  })

  it('takes either side alone when the other is missing', () => {
    expect(addTokens(undefined, one)).toBe(one)
    expect(addTokens(one, undefined)).toBe(one)
    expect(addTokens(undefined, undefined)).toBeUndefined()
  })
})
