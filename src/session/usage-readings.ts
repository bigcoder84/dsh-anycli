/**
 * What a CLI session has said about its usage: how full its context is, from ACP's
 * `usage_update`, and the tokens its turns have spent, from each prompt response's `usage`
 * or, for a CLI that sends none, its `_meta.usage`.
 * Both are only read by the composer's meters, never passed to the harness's accounting.
 * @module dsh-anycli/session/usage-readings
 */

import { readContextUsage } from './context-usage.ts'
import type { ContextUsage } from './context-usage.ts'
import { addTokens, readPromptTokens } from './token-usage.ts'
import type { TokenUsage } from './token-usage.ts'

export type { ContextUsage } from './context-usage.ts'
export type { TokenUsage } from './token-usage.ts'

/** The latest context figures and the running token sum of one CLI process. */
export class UsageReadings {
  private context: ContextUsage | undefined
  private tokens: TokenUsage | undefined

  /** How full the CLI last said its context is; undefined until it says so. */
  get contextUsage(): ContextUsage | undefined {
    return this.context
  }

  /** Tokens this process's turns have spent; undefined until a turn reports any. */
  get tokenUsage(): TokenUsage | undefined {
    return this.tokens
  }

  /**
   * Take a `usage_update`. It arrives in a turn or after it; the latest figure that can be
   * shown wins.
   * @param update - the update as the CLI sent it.
   */
  observeContext(update: { readonly used?: unknown; readonly size?: unknown }): void {
    this.context = readContextUsage(update) ?? this.context
  }

  /**
   * Add a finished turn's `usage`. A cancelled turn has spent its tokens too, so it counts
   * whether or not anyone reads the turn.
   * @param usage - the prompt response's `usage`, as the CLI sent it.
   * @param meta - the prompt response's `_meta`, which holds Grok Build's usage instead.
   */
  addTurn(usage: unknown, meta?: unknown): void {
    this.tokens = addTokens(this.tokens, readPromptTokens(usage, meta))
  }
}
