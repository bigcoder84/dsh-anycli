/**
 * The composer's ghost text in the browser: the next message a CLI predicts, shown in the empty
 * composer and taken with Tab, and the settings row that switches it. This is the package's
 * entry for the rest of the client; it reaches the Node half only through the route named in
 * src/constants.ts.
 * @module dsh-anycli/client/suggestion
 */

import { CliSuggestionGhost } from './ghost.tsx'
import type { GhostInjected } from './ghost.tsx'
import { GHOST_STYLES } from './ghost-styles.ts'
import type { SuggestionApi } from './suggestion-api.ts'
import { SUGGESTION_ROW_STYLES } from './suggestion-row.tsx'
import type { SuggestionSwitch } from './suggestion-switch.ts'

export { createSuggestionApi } from './suggestion-api.ts'
export type { SuggestionApi } from './suggestion-api.ts'
export { createSuggestionSwitch } from './suggestion-switch.ts'
export type { SuggestionSwitch } from './suggestion-switch.ts'
export { SuggestionRow } from './suggestion-row.tsx'

export const SUGGESTION_STYLES = `${GHOST_STYLES}${SUGGESTION_ROW_STYLES}`

/** Inside the composer card, the only session slot that sits within it. */
const OVERLAY_SLOT = 'conversation.input.overlay'

/** The parts of the harness's client context the ghost text uses. */
export interface SuggestionContext {
  slots: {
    inject(name: string, add: () => unknown): void
    register(options: { name: string; id: string; inject(sessionId: string): unknown }, component: unknown): unknown
  }
}

/**
 * Put the ghost text in every session's composer; it shows only on a CLI that predicts.
 * @param ctx - the plugin's client context.
 * @param face - the session's model directory and facts.
 * @param suggestions - the suggestion route.
 * @param suggestionSwitch - the switch, so the ghost goes the moment it is turned off.
 */
export function registerSuggestions(
  ctx: SuggestionContext,
  face: (sessionId: string) => Pick<GhostInjected, 'directory' | 'session'>,
  suggestions: SuggestionApi,
  suggestionSwitch: SuggestionSwitch,
): void {
  ctx.slots.inject(OVERLAY_SLOT, () =>
    ctx.slots.register(
      {
        name: OVERLAY_SLOT,
        id: 'dsh-anycli.suggestion-ghost',
        inject: (sessionId): GhostInjected => ({ ...face(sessionId), suggestions, suggestionSwitch }),
      },
      CliSuggestionGhost,
    ),
  )
}
