/**
 * Subagents a CLI runs in sessions of their own, each found by the call that started it, as
 * Grok Build runs them. The parent's turn has a call for the subagent, and the subagent's own
 * session opens with its task: a user message whose `_meta.taskCallId` names that call. From
 * then on the session's calls join that call's card, as calls tagged with a parent do, while
 * the rest it reports — its thinking, its working notes — stays out of the parent's turn: the
 * parent's call ends with the subagent's result.
 * @module dsh-anycli/session/task-sessions
 */

import type { SessionUpdate } from '@agentclientprotocol/sdk'

/** The call it was started by, from a session's opening message, if it says. */
function taskCallOf(update: SessionUpdate): string | undefined {
  if (update.sessionUpdate !== 'user_message_chunk') return undefined
  const call: unknown = update._meta?.taskCallId
  return typeof call === 'string' && call !== '' ? call : undefined
}

/** The subagent sessions of one CLI session, by the parent's call each works for. */
export class TaskSessions {
  /** The parent's call each subagent session works for, by the session's id. */
  private calls: ReadonlyMap<string, string> = new Map()

  /**
   * The call a session's update belongs under. A session says once, in its opening message,
   * which call started it; that is remembered for what it sends after.
   * @param sessionId - the session the update came in.
   * @param update - the update.
   * @returns the parent's call id, or undefined for a session that is no such subagent's.
   */
  callFor(sessionId: string | undefined, update: SessionUpdate): string | undefined {
    const known = this.callOf(sessionId)
    if (known !== undefined || sessionId === undefined) return known
    const call = taskCallOf(update)
    if (call !== undefined) this.calls = new Map([...this.calls, [sessionId, call]])
    return call
  }

  /**
   * @param sessionId - a session a question came in.
   * @returns the parent's call its subagent works for, if it is a known subagent's session.
   */
  callOf(sessionId: string | undefined): string | undefined {
    return sessionId === undefined ? undefined : this.calls.get(sessionId)
  }
}
