/**
 * The tokens a CLI session has spent, summed over its turns from the `usage` each ACP prompt
 * response carries. Kept apart from the harness's token accounting for the reason
 * read-step gives: a CLI turn of many model requests reports one figure.
 *
 * The figures follow the adapters this plugin ships (Claude and Codex): `inputTokens` leaves
 * out the cached tokens, which come as `cachedReadTokens` and `cachedWriteTokens`. ACP itself
 * does not say whether input includes them, so a CLI that counts them twice would read high.
 * Grok Build leaves ACP's `usage` out and puts its own in the answer's `_meta.usage`, where
 * `inputTokens` is the whole prompt, cached part included, and cache writes are
 * `cacheCreationTokens`; that one is read apart, so its cache is not counted twice.
 * @module dsh-anycli/session/token-usage
 */

/** Tokens spent, by kind. Input is the part read neither from nor into the cache. */
export interface TokenUsage {
  readonly input: number
  readonly cachedRead: number
  readonly cachedWrite: number
  readonly output: number
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
/** The cache counters are optional in ACP; a CLI without a cache reports none. */
const countOrZero = (value: unknown): number => (isCount(value) ? value : 0)

/**
 * Read one turn's `usage`, checked as the SDK does not validate it.
 * @param usage - the prompt response's `usage`, as the CLI sent it.
 * @returns the figures, or undefined when the CLI reported none it could be read from.
 */
export function readTurnTokens(usage: unknown): TokenUsage | undefined {
  if (!isObject(usage) || !isCount(usage.inputTokens) || !isCount(usage.outputTokens)) return undefined
  return {
    input: usage.inputTokens,
    cachedRead: countOrZero(usage.cachedReadTokens),
    cachedWrite: countOrZero(usage.cachedWriteTokens),
    output: usage.outputTokens,
  }
}

/**
 * Read Grok Build's `_meta.usage`, whose input is the whole prompt.
 * @param usage - the usage under the answer's `_meta`, as the CLI sent it.
 * @returns the figures, with input left as the uncached part, or undefined when there are none.
 */
function readWholePromptTokens(usage: unknown): TokenUsage | undefined {
  if (!isObject(usage) || !isCount(usage.inputTokens) || !isCount(usage.outputTokens)) return undefined
  const cachedRead = countOrZero(usage.cachedReadTokens)
  const cachedWrite = countOrZero(usage.cacheCreationTokens)
  return {
    input: Math.max(0, usage.inputTokens - cachedRead - cachedWrite),
    cachedRead,
    cachedWrite,
    output: usage.outputTokens,
  }
}

/**
 * Read a turn's tokens from the prompt response: ACP's own `usage` when the CLI sends it,
 * otherwise the `_meta.usage` Grok Build sends in its place.
 * @param usage - the prompt response's `usage`, as the CLI sent it.
 * @param meta - the prompt response's `_meta`, as the CLI sent it.
 * @returns the figures, or undefined when the CLI reported none it could be read from.
 */
export function readPromptTokens(usage: unknown, meta: unknown): TokenUsage | undefined {
  return readTurnTokens(usage) ?? readWholePromptTokens(isObject(meta) ? meta.usage : undefined)
}

/**
 * Sum two tallies, either of which may be missing.
 * @param a - one tally.
 * @param b - the other.
 * @returns the sum, or undefined when both are missing.
 */
export function addTokens(a: TokenUsage | undefined, b: TokenUsage | undefined): TokenUsage | undefined {
  if (a === undefined) return b
  if (b === undefined) return a
  return {
    input: a.input + b.input,
    cachedRead: a.cachedRead + b.cachedRead,
    cachedWrite: a.cachedWrite + b.cachedWrite,
    output: a.output + b.output,
  }
}
