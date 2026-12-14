/**
 * The browser side of the suggestion route: the next message a session's CLI predicts, and the
 * switch that turns predictions on and off.
 * @module dsh-anycli/client/suggestion/suggestion-api
 */

import { SUGGESTION_ROUTE } from '../../constants.ts'
import type { PostJson } from '../mode-api.ts'

/** One predicted message; a new id means a new prediction, even with the same words. */
export interface Suggestion {
  readonly id: string
  readonly text: string
}

/** What the ghost text and the settings row call. */
export interface SuggestionApi {
  /** @returns the suggestion the session's CLI made after its last turn, or null. */
  read(sessionId: string, provider: string): Promise<Suggestion | null>
  /** @returns whether suggestions are on. */
  readSwitch(): Promise<boolean>
  /** @returns whether suggestions are on, once the plugin has saved the change. */
  saveSwitch(enabled: boolean): Promise<boolean>
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** A failing answer may carry no JSON at all, such as a proxy's error page. */
async function bodyOf(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown
  } catch {
    // Only the status is left to report, which dataOf does.
    return undefined
  }
}

async function dataOf(post: PostJson, body: object): Promise<Record<string, unknown>> {
  const response = await post(SUGGESTION_ROUTE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const answer = await bodyOf(response)
  if (isObject(answer) && answer.success === true && isObject(answer.data)) return answer.data
  const reason = isObject(answer) && typeof answer.error === 'string' ? answer.error : undefined
  throw new Error(reason ?? `读取输入建议失败（HTTP ${String(response.status)}）`)
}

function suggestionOf(value: unknown): Suggestion | null {
  if (!isObject(value) || typeof value.id !== 'string' || typeof value.text !== 'string') return null
  return value.id !== '' && value.text !== '' ? { id: value.id, text: value.text } : null
}

async function switchOf(post: PostJson, body: object): Promise<boolean> {
  const { enabled } = await dataOf(post, body)
  if (typeof enabled !== 'boolean') throw new Error('读取输入建议设置失败（HTTP 200）')
  return enabled
}

/**
 * @param post - the fetch to post with.
 * @returns the route's calls.
 */
export function createSuggestionApi(post: PostJson): SuggestionApi {
  return {
    read: async (sessionId, provider) => suggestionOf((await dataOf(post, { sessionId, provider })).suggestion),
    readSwitch: () => switchOf(post, {}),
    saveSwitch: (enabled) => switchOf(post, { enabled }),
  }
}
