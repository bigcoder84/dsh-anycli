/**
 * When the ghost text asks the plugin for a session's suggestion. A CLI publishes it after its
 * turn's prompt response (Claude within a second, Codex up to ~15s later), so once a turn ends
 * the hook keeps asking for a while; a session that merely comes into view is asked once.
 * Nothing is asked while a turn runs: the suggestion answers the turn before it.
 * @module dsh-anycli/client/suggestion/use-suggestion
 */

import { useEffect, useRef, useState } from 'react'
import type { Suggestion, SuggestionApi } from './suggestion-api.ts'

/** Between reads while a just-ended turn's prediction may still be on its way. */
export const SUGGESTION_POLL_MS = 1500
/** Twice the slowest prediction seen (Codex, ~15s); a turn quiet this long predicted nothing. */
export const SUGGESTION_WAIT_MS = 30_000

/**
 * Read until a suggestion arrives or the wait is over.
 * @param read - asks the plugin once.
 * @param waitMs - how long to keep asking after the first read; 0 asks once.
 * @param found - told of the suggestion.
 * @returns stops asking.
 */
export function pollSuggestion(
  read: () => Promise<Suggestion | null>,
  waitMs: number,
  found: (suggestion: Suggestion) => void,
): () => void {
  const deadline = Date.now() + waitMs
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const again = (): void => {
    if (!stopped && Date.now() < deadline) timer = setTimeout(attempt, SUGGESTION_POLL_MS)
  }
  function attempt(): void {
    read().then((suggestion) => {
      if (stopped) return
      if (suggestion === null) again()
      else found(suggestion)
    }, again)
  }
  attempt()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

/**
 * Follow the suggestion of a session's CLI.
 * @param api - the suggestion route.
 * @param sessionId - the harness session.
 * @param provider - the CLI route it is on; undefined off a CLI or while suggestions are off.
 * @param running - whether a turn is under way.
 * @returns the suggestion for the last turn, or null.
 */
export function useSuggestion(
  api: SuggestionApi,
  sessionId: string,
  provider: string | undefined,
  running: boolean,
): Suggestion | null {
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const wasRunning = useRef(running)
  useEffect(() => {
    const justEnded = wasRunning.current && !running
    wasRunning.current = running
    setSuggestion(null)
    if (provider === undefined || running) return undefined
    return pollSuggestion(() => api.read(sessionId, provider), justEnded ? SUGGESTION_WAIT_MS : 0, setSuggestion)
  }, [api, sessionId, provider, running])
  return suggestion
}
