/**
 * Who may call the plugin's own web routes. Every request is put to the harness's `connection`
 * service first: its Host/Origin fence stops cross-site and DNS-rebinding callers, and its
 * credential check stops anyone who is not the signed-in browser. Only the owner gets through;
 * a share viewer, say, may watch a session but must not drive git or the CLIs.
 *
 * `admit` is the one check every supported harness offers. DSH 0.2.2 leaves authentication to
 * each route and wraps `admit` as `requestRejection`; 0.2.3 admits requests in its web server
 * before a route runs and dropped `requestRejection`. Asking `admit` again there is redundant
 * but gives the same answer, since both run the same fence and credential providers.
 * @module dsh-anycli/route-auth
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendJson } from './route-json.ts'

/** How the harness turns a request away; 503 is a credential check that failed rather than refused. */
type Rejection = 401 | 403 | 503

/** The part of the harness's `connection` service the routes use. */
export interface RouteConnection {
  admit(request: {
    readonly headers: IncomingMessage['headers']
  }): { readonly peer: { readonly principal: { readonly kind: string } } } | { readonly rejection: Rejection }
}

const UNAUTHORIZED = '未授权'
const CHECK_FAILED = '暂时无法校验登录状态，请稍后重试'

function rejectionOf(connection: RouteConnection, req: IncomingMessage): Rejection | undefined {
  const admission = connection.admit(req)
  if ('rejection' in admission) return admission.rejection
  return admission.peer.principal.kind === 'owner' ? undefined : 403
}

/**
 * Answer a request the connection does not admit for the owner.
 * @param connection - the harness's trust check.
 * @param req - the request.
 * @param res - its response, answered only when the request is refused.
 * @returns true when the request was refused and answered.
 */
export function refuseUnadmitted(connection: RouteConnection, req: IncomingMessage, res: ServerResponse): boolean {
  const rejection = rejectionOf(connection, req)
  if (rejection === undefined) return false
  sendJson(res, rejection, { success: false, error: rejection === 503 ? CHECK_FAILED : UNAUTHORIZED })
  return true
}
