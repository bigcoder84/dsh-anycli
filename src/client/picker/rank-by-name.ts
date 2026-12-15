/**
 * How the picker's search orders the model rows: the query has to appear in a row's name as
 * an ordered subsequence, ignoring case; names that start with it come first, then the closer
 * matches, then the catalog's own order.
 *
 * The harness used to export this as `rankByName`, and 0.3.0 dropped it from ui-primitives.
 * Calling the missing export threw on the first character typed, and the harness then put its
 * own model menu back in place of the crashed picker. The ranking lives here now so the search
 * no longer rests on a helper the harness is free to remove. Adapted from
 * `packages/client/ui-primitives/src/rank-by-name.ts` in DeepSeek Harness (THIRD_PARTY_NOTICES.md).
 * @module dsh-anycli/client/picker/rank-by-name
 */

const NO_MATCH = Number.NEGATIVE_INFINITY
/** Extra weight for a match at the start of the name or right after a separator. */
const BOUNDARY_BONUS = 8
/** Extra weight for a match right after the previous one. */
const ADJACENT_BONUS = 4
const SEPARATORS: ReadonlySet<string> = new Set(['-', '_'])

interface Ranked<T> {
  readonly item: T
  readonly index: number
  readonly prefix: boolean
  readonly score: number
}

function matchBonus(name: string, index: number): number {
  return 1 + (index === 0 || SEPARATORS.has(name.charAt(index - 1)) ? BOUNDARY_BONUS : 0)
}

/** Where the query's first character can sit, each spot paying for the characters it skips. */
function firstRow(name: string, char: string): readonly number[] {
  return Array.from({ length: name.length }, (_, index) =>
    name.charAt(index) === char ? matchBonus(name, index) - index : NO_MATCH,
  )
}

function runningMax(values: readonly number[]): readonly number[] {
  let best = NO_MATCH
  return values.map((value) => {
    best = Math.max(best, value)
    return best
  })
}

/**
 * The best score for each spot of the next query character, from the row before it: right
 * after the previous match earns the adjacency bonus, a gap costs its width. `NO_MATCH` stays
 * `-Infinity` through every sum, so a dead end never needs a check of its own.
 */
function nextRow(name: string, char: string, previous: readonly number[]): readonly number[] {
  // A gapped step from spot j to spot i costs i - j: add j here, and only i is left to subtract.
  const gapped = runningMax(previous.map((score, index) => score + index))
  return previous.map((_, index) => {
    if (name.charAt(index) !== char) return NO_MATCH
    const bonus = matchBonus(name, index)
    const adjacent = (previous[index - 1] ?? NO_MATCH) + bonus + ADJACENT_BONUS
    const gap = (gapped[index - 2] ?? NO_MATCH) + bonus + 1 - index
    return Math.max(adjacent, gap)
  })
}

/** The strongest alignment of `query` inside `name`, or undefined when it is not a subsequence. */
function alignmentScore(name: string, query: string): number | undefined {
  if (query.length > name.length) return undefined
  const last = query
    .slice(1)
    .split('')
    .reduce((row, char) => nextRow(name, char, row), firstRow(name, query.charAt(0)))
  const best = Math.max(...last)
  return best === NO_MATCH ? undefined : best
}

function byRank<T>(left: Ranked<T>, right: Ranked<T>): number {
  return Number(right.prefix) - Number(left.prefix) || right.score - left.score || left.index - right.index
}

/**
 * Rank named items by a search query.
 * @param items - the candidates in the order the catalog lists them.
 * @param rawQuery - what was typed, matched case-insensitively.
 * @returns the items that match, best first; the input list itself for an empty query.
 */
export function rankByName<T extends { readonly name: string }>(items: readonly T[], rawQuery: string): readonly T[] {
  const query = rawQuery.toLowerCase()
  if (query === '') return items
  return items
    .flatMap((item, index): Ranked<T>[] => {
      const name = item.name.toLowerCase()
      const score = alignmentScore(name, query)
      return score === undefined ? [] : [{ item, index, prefix: name.startsWith(query), score }]
    })
    .toSorted(byRank)
    .map(({ item }) => item)
}
