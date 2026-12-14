/**
 * The next message a CLI predicts the user will send, which the composer shows as ghost text.
 * claude-agent-acp and codex-acp publish it only to a client under the JetBrains AIR profile,
 * which this plugin declares (see client-extensions.ts). ACP has no field for it, so it comes
 * as a `session_info_update` whose `_meta.promptSuggestions` is `{ suggestions: [{ text }] }`,
 * after the turn's prompt response (Claude within a second, Codex up to ~15s later), and as
 * an empty list once the next prompt starts. Other CLIs send none.
 * @module dsh-anycli/session/prompt-suggestion
 */

import { randomUUID } from 'node:crypto'

/** The `_meta` key both adapters publish under; it names no vendor. */
const META_KEY = 'promptSuggestions'
/** Far above what the adapters write (Codex caps at 240); anything longer is not a message to take whole. */
export const MAX_SUGGESTION_CHARS = 2000

/** One predicted message. */
export interface PromptSuggestion {
  readonly text: string
  /** New for every suggestion, so the composer can tell a repeat from one the user already took. */
  readonly id: string
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/**
 * Read the suggestion an update's `_meta` publishes.
 * @param meta - the `_meta` of a `session_info_update`.
 * @returns the text; null when the update clears the suggestion or holds none worth showing;
 * undefined when it says nothing about suggestions (titles and thread status come the same way).
 */
export function readPromptSuggestion(meta: unknown): string | null | undefined {
  const value = isObject(meta) ? meta[META_KEY] : undefined
  if (!isObject(value) || !Array.isArray(value.suggestions)) return undefined
  const text = (value.suggestions as readonly unknown[])
    .map((entry) => (isObject(entry) && typeof entry.text === 'string' ? entry.text.replace(/\s+/gu, ' ').trim() : ''))
    .find((candidate) => candidate !== '')
  // A leading slash is the composer's command trigger: a taken suggestion must stay a message.
  if (text === undefined || text.startsWith('/') || text.length > MAX_SUGGESTION_CHARS) return null
  return text
}

/** The latest suggestion of one CLI session. */
export class PromptSuggestions {
  private current: PromptSuggestion | undefined

  /** The suggestion the CLI last published for the turn that ended; undefined when there is none. */
  get latest(): PromptSuggestion | undefined {
    return this.current
  }

  /**
   * Take a `session_info_update`'s `_meta`; an update about something else changes nothing.
   * @param meta - the update's `_meta`, as the CLI sent it.
   */
  observe(meta: unknown): void {
    const text = readPromptSuggestion(meta)
    if (text === undefined) return
    this.current = text === null ? undefined : { text, id: randomUUID() }
  }

  /** Forget the suggestion: the user moved on, even with a CLI that never clears its own. */
  clear(): void {
    this.current = undefined
  }
}
