/**
 * The settings page's CLI setup route, under `/dsh-anycli/cli-setup`. Every request answers
 * with each CLI's state after it; one that starts work returns at once, and the page reads
 * again while anything runs. Like the other routes, it serves only requests the harness's
 * `connection` admits for the owner.
 * @module dsh-anycli/cli-setup/setup-route
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { CLI_SETUP_ROUTE } from '../constants.ts'
import { refuseUnadmitted } from '../route-auth.ts'
import type { RouteConnection, RouteHandler } from '../route-auth.ts'
import { BodyTooLarge, isObject, isText, messageOf, readJson, sendJson } from '../route-json.ts'
import type { SetupAction, SetupEntry } from './cli-setup.ts'

/** What the route reads from and starts in the setup. */
export interface SetupRoutes {
  list(): readonly SetupEntry[]
  act(provider: string, action: SetupAction): boolean
  detect(): Promise<void>
}

/** The parts of the harness's `webServer` service this module uses. */
interface SetupWebServer {
  register(route: { kind: 'prefix'; path: string; handler: RouteHandler }): () => void
}

/** A body names one action on one CLI; anything larger is not a request this route takes. */
const MAX_BODY_BYTES = 4 * 1024
const BAD_REQUEST = '请求格式不正确'
const UNKNOWN_CLI = '没有这个 CLI'
const UNEXPECTED = '读取 CLI 下载状态失败，请查看日志'
const ACTIONS: ReadonlySet<string> = new Set<SetupAction>(['download', 'cancel'])

type Request =
  | { readonly kind: 'list' }
  | { readonly kind: 'detect' }
  | { readonly kind: 'act'; readonly provider: string; readonly action: SetupAction }

const isAction = (value: unknown): value is SetupAction => typeof value === 'string' && ACTIONS.has(value)

/** Read the one body shape each request takes. */
function requestOf(body: unknown): Request | undefined {
  if (!isObject(body) || Array.isArray(body)) return undefined
  if (body.action === undefined) return { kind: 'list' }
  if (body.action === 'detect') return { kind: 'detect' }
  if (!isAction(body.action) || !isText(body.provider)) return undefined
  return { kind: 'act', provider: body.provider, action: body.action }
}

async function readRequest(req: IncomingMessage, res: ServerResponse): Promise<Request | undefined> {
  try {
    const request = requestOf(await readJson(req, MAX_BODY_BYTES))
    if (request === undefined) sendJson(res, 400, { success: false, error: BAD_REQUEST })
    return request
  } catch (error: unknown) {
    const tooLarge = error instanceof BodyTooLarge
    sendJson(res, tooLarge ? 413 : 400, { success: false, error: tooLarge ? '请求内容过大' : BAD_REQUEST })
    return undefined
  }
}

/** @returns false for a CLI the setup does not know. */
function apply(routes: SetupRoutes, request: Request, warn: (message: string) => void): boolean {
  if (request.kind === 'act') return routes.act(request.provider, request.action)
  if (request.kind === 'detect') {
    // The page reads again while the check runs, so the answer need not wait for it.
    routes.detect().catch((error: unknown) => {
      warn(`anycli: CLI check failed: ${messageOf(error)}`)
    })
  }
  return true
}

/**
 * Build the handler for the CLI setup route.
 * @param routes - the setup.
 * @param connection - the harness's trust check.
 * @param warn - logs failures that are not the user's doing.
 * @returns the request handler.
 */
export function cliSetupHandler(
  routes: SetupRoutes,
  connection: RouteConnection,
  warn: (message: string) => void,
): RouteHandler {
  return async (req, res, peer) => {
    if (refuseUnadmitted(connection, req, res, peer)) return
    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: '只支持 POST' }, { allow: 'POST' })
      return
    }
    const request = await readRequest(req, res)
    if (request === undefined) return
    try {
      if (!apply(routes, request, warn)) {
        sendJson(res, 404, { success: false, error: UNKNOWN_CLI })
        return
      }
      sendJson(res, 200, { success: true, data: { clis: routes.list() } })
    } catch (error: unknown) {
      warn(`anycli: CLI setup failed: ${messageOf(error)}`)
      sendJson(res, 500, { success: false, error: UNEXPECTED })
    }
  }
}

/**
 * Serve the CLI setup route on the harness's web server.
 * @param server - the harness's web server.
 * @param routes - the setup.
 * @param connection - the harness's trust check.
 * @param warn - logs failures that are not the user's doing.
 * @returns a disposer that unregisters the route.
 */
export function registerCliSetupRoute(
  server: SetupWebServer,
  routes: SetupRoutes,
  connection: RouteConnection,
  warn: (message: string) => void,
): () => void {
  return server.register({ kind: 'prefix', path: CLI_SETUP_ROUTE, handler: cliSetupHandler(routes, connection, warn) })
}
