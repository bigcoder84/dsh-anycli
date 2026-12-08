/**
 * Reads Grok Build's status line as ACP's `usage_update`. Grok Build sends no `usage_update`;
 * a client that takes its `x.ai/statusLine` extension gets `_x.ai/session_notification`s
 * instead, whose `session_status` update carries the context window's size and, once a turn
 * has run, the tokens in it. Turned into the standard update, the figures reach the same
 * context meter as every other CLI's.
 * @module dsh-anycli/status-line
 */

import type { SessionUpdate } from '@agentclientprotocol/sdk'

/** The method Grok Build sends its session notifications under, the status line among them. */
export const STATUS_LINE_NOTIFICATION = '_x.ai/session_notification'

const STATUS_KIND = 'session_status'

/** A status line read as ACP's update, for the session it came from. */
export interface StatusLineUsage {
  readonly sessionId?: string
  readonly update: SessionUpdate
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

/**
 * Read one of Grok Build's session notifications, checked as nothing else validates it.
 * @param params - the notification's params, as the CLI sent them.
 * @returns the context figures as a `usage_update`, or undefined for any other notification,
 *   and for a status that does not say yet how many tokens the context holds.
 */
export function readStatusLine(params: unknown): StatusLineUsage | undefined {
  if (!isRecord(params) || !isRecord(params.update) || params.update.sessionUpdate !== STATUS_KIND) return undefined
  const window = params.update.context_window
  if (!isRecord(window) || !isCount(window.context_tokens) || !isCount(window.context_window_size)) return undefined
  const update: SessionUpdate = {
    sessionUpdate: 'usage_update',
    used: window.context_tokens,
    size: window.context_window_size,
  }
  return typeof params.sessionId === 'string' ? { sessionId: params.sessionId, update } : { update }
}
