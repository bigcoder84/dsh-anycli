/**
 * Errors this plugin raises with codes of its own. DSH's `LlmError` constructor takes only DSH's
 * built-in codes; a provider with its own raises them through `LlmError.fromFailure`.
 * @module dsh-anycli/cli-error
 */

import { LlmError } from '@deepseek-ai/dsh-llm'

/** What failed on the CLI's side, for the log and for telling failures apart. */
export type CliFailureCode =
  | 'CLI_EFFORT_FAILED'
  | 'CLI_MODE_FAILED'
  | 'CLI_MODEL_FAILED'
  | 'CLI_PROMPT_FAILED'
  | 'CLI_SPEED_FAILED'
  | 'CLI_START_FAILED'
  | 'CLI_SWITCH_FAILED'
  | 'CLI_WRONG_PRESET'

/**
 * @param message - what went wrong, in the words the user sees.
 * @param code - which of the plugin's failures this is.
 * @param options - the cause, if another error led here.
 * @returns the error to throw to the harness.
 */
export function cliError(message: string, code: CliFailureCode, options?: ErrorOptions): LlmError {
  return LlmError.fromFailure({ message, code }, options)
}
