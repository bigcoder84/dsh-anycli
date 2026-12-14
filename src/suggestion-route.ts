/**
 * The composer's ghost text route, under `/dsh-anycli/suggestion`: the next message a session's
 * CLI predicts (see session/prompt-suggestion.ts), and the settings page's switch for it (see
 * suggestion-settings.ts). One body shape per request: `{ sessionId, provider }` reads the
 * suggestion, `{ enabled }` saves the switch, and `{}` reads the switch. Like the other routes,
 * it serves only requests the harness's `connection` admits for the owner.
 * @module dsh-anycli/suggestion-route
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { SUGGESTION_ROUTE } from './constants.ts'
import { BodyTooLarge, isObject, isText, messageOf, readJson, sendJson } from './route-json.ts'
import { refuseUnadmitted } from './route-auth.ts'
import type { RouteConnection, RouteHandler } from './route-auth.ts'
import type { PromptSuggestion } from './session/prompt-suggestion.ts'

/** A body is two ids or a switch; anything larger is not a request this route takes. */
const MAX_BODY_BYTES = 4 * 1024
const MALFORMED = '请求格式不正确'
const SAVE_FAILED = '保存设置失败，请查看日志'

/** What the route reads and changes. */
export interface SuggestionRouteDeps {
  readonly sessions: { promptSuggestionFor(sessionId: string, provider: string): PromptSuggestion | undefined }
  readonly settings: { readonly enabled: boolean; set(enabled: boolean): Promise<void> }
  readonly warn: (message: string) => void
}

/** The parts of the harness's `webServer` service this module uses. */
interface SuggestionWebServer {
  register(route: { kind: 'prefix'; path: string; handler: RouteHandler }): () => void
}

type Request =
  | { readonly kind: 'switch' }
  | { readonly kind: 'save'; readonly enabled: boolean }
  | { readonly kind: 'suggestion'; readonly sessionId: string; readonly provider: string }

function requestOf(body: unknown): Request | undefined {
  if (!isObject(body) || Array.isArray(body)) return undefined
  if (body.enabled !== undefined)
    return typeof body.enabled === 'boolean' ? { kind: 'save', enabled: body.enabled } : undefined
  if (body.sessionId === undefined && body.provider === undefined) return { kind: 'switch' }
  return isText(body.sessionId) && isText(body.provider)
    ? { kind: 'suggestion', sessionId: body.sessionId, provider: body.provider }
    : undefined
}

async function readRequest(req: IncomingMessage, res: ServerResponse): Promise<Request | undefined> {
  try {
    const request = requestOf(await readJson(req, MAX_BODY_BYTES))
    if (request === undefined) sendJson(res, 400, { success: false, error: MALFORMED })
    return request
  } catch (error: unknown) {
    const tooLarge = error instanceof BodyTooLarge
    sendJson(res, tooLarge ? 413 : 400, { success: false, error: tooLarge ? '请求内容过大' : MALFORMED })
    return undefined
  }
}

/** While the switch is off, a CLI still running from before may predict; it is not shown. */
function suggestionOf(deps: SuggestionRouteDeps, sessionId: string, provider: string): PromptSuggestion | null {
  if (!deps.settings.enabled) return null
  return deps.sessions.promptSuggestionFor(sessionId, provider) ?? null
}

async function answer(deps: SuggestionRouteDeps, request: Request, res: ServerResponse): Promise<void> {
  if (request.kind === 'suggestion') {
    const suggestion = suggestionOf(deps, request.sessionId, request.provider)
    sendJson(res, 200, { success: true, data: { enabled: deps.settings.enabled, suggestion } })
    return
  }
  if (request.kind === 'save') await deps.settings.set(request.enabled)
  sendJson(res, 200, { success: true, data: { enabled: deps.settings.enabled } })
}

/**
 * Build the handler for the suggestion route.
 * @param deps - the sessions' suggestions, the switch, and the log.
 * @param connection - the harness's trust check.
 * @returns the request handler.
 */
export function suggestionHandler(deps: SuggestionRouteDeps, connection: RouteConnection): RouteHandler {
  return async (req, res, peer) => {
    if (refuseUnadmitted(connection, req, res, peer)) return
    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: '只支持 POST' }, { allow: 'POST' })
      return
    }
    const request = await readRequest(req, res)
    if (request === undefined) return
    try {
      await answer(deps, request, res)
    } catch (error: unknown) {
      deps.warn(`anycli: could not save the suggestion switch: ${messageOf(error)}`)
      sendJson(res, 500, { success: false, error: SAVE_FAILED })
    }
  }
}

/**
 * Serve the suggestion route on the harness's web server.
 * @param server - the harness's web server.
 * @param deps - the sessions' suggestions, the switch, and the log.
 * @param connection - the harness's trust check.
 * @returns a disposer that unregisters the route.
 */
export function registerSuggestionRoute(
  server: SuggestionWebServer,
  deps: SuggestionRouteDeps,
  connection: RouteConnection,
): () => void {
  return server.register({ kind: 'prefix', path: SUGGESTION_ROUTE, handler: suggestionHandler(deps, connection) })
}
