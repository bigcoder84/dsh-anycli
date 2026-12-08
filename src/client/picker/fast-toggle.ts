/**
 * The fast-mode bolt's state, read from the CLI's own values. CLIs spell the two ends
 * differently, Codex `on` and `off`, Grok Build `true` and `false`, and the bolt sends back
 * whichever the CLI reported.
 * @module dsh-anycli/client/picker/fast-toggle
 */

import { fastModeEnds, isFastModeOn } from '../../constants.ts'
import type { ModeReply } from '../mode-api.ts'

/** What the bolt shows, and the value a click sends. */
export interface FastToggle {
  /** On, counting a pick the CLI has not taken yet. */
  readonly on: boolean
  /** A pick is waiting for the next message. */
  readonly pending: boolean
  /** The value that turns it the other way, as the CLI spells it. */
  readonly next: string
}

/**
 * Read the bolt from the route's answer.
 * @param reply - what the mode route last answered, if anything.
 * @returns the bolt, or undefined while the model has no fast mode it can switch.
 */
export function fastToggle(reply: ModeReply | undefined): FastToggle | undefined {
  const speed = reply?.speed
  if (speed === undefined) return undefined
  const ends = fastModeEnds(speed.options.map((option) => option.value))
  if (ends === undefined) return undefined
  const on = isFastModeOn(reply?.speedPending ?? speed.current)
  return { on, pending: reply?.speedPending !== undefined, next: on ? ends.off : ends.on }
}
