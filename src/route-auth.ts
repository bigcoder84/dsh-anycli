/**
 * Who may call the plugin's own web routes: only the owner. A share viewer, say, may watch a
 * session but must not drive git or the CLIs.
 *
 * The supported harnesses decide who is asking in two ways. DSH 0.2.3 authenticates every route
 * in its web server before the route runs (routes default to `auth: 'required'`) and hands the
 * admitted Peer to the handler as its third argument. It cannot be asked again from here: its
 * `connection.admit` reads the `connection.authentication` service, and cordis refuses that to
 * a plugin that did not inject it, which a plugin cannot do on 0.2.2, where that service does not
 * exist. DSH 0.2.2 hands the route no Peer and leaves authentication to it, so the route asks
 * `connection.admit`: its Host/Origin fence stops cross-site and DNS-rebinding callers, and its
 * credential check stops anyone who is not the signed-in browser.
 * @module dsh-anycli/route-auth
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendJson } from './route-json.ts'

/** How the harness turns a request away; 503 is a credential check that failed rather than refused. */
type Rejection = 401 | 403 | 503

/** A party the harness admitted. */
export interface AdmittedPeer {
  readonly principal: { readonly kind: string }
}

/** The part of DSH 0.2.2's `connection` service the routes use. */
export interface RouteConnection {
  admit(request: {
    readonly headers: IncomingMessage['headers']
  }): { readonly peer: AdmittedPeer } | { readonly rejection: Rejection }
}

/** A route handler as the harness calls it; DSH 0.2.3 passes the Peer it admitted. */
export type RouteHandler = (req: IncomingMessage, res: ServerResponse, peer?: AdmittedPeer) => Promise<void>

const UNAUTHORIZED = '未授权'
const CHECK_FAILED = '暂时无法校验登录状态，请稍后重试'

const ownerOnly = (peer: AdmittedPeer): Rejection | undefined => (peer.principal.kind === 'owner' ? undefined : 403)

function rejectionOf(
  connection: RouteConnection,
  req: IncomingMessage,
  peer: AdmittedPeer | undefined,
): Rejection | undefined {
  if (peer !== undefined) return ownerOnly(peer)
  const admission = connection.admit(req)
  return 'rejection' in admission ? admission.rejection : ownerOnly(admission.peer)
}

/**
 * Answer a request that is not the owner's.
 * @param connection - the harness's trust check, asked only when no Peer was handed over.
 * @param req - the request.
 * @param res - its response, answered only when the request is refused.
 * @param peer - the Peer DSH 0.2.3's web server admitted; 0.2.2 passes none.
 * @returns true when the request was refused and answered.
 */
export function refuseUnadmitted(
  connection: RouteConnection,
  req: IncomingMessage,
  res: ServerResponse,
  peer?: AdmittedPeer,
): boolean {
  const rejection = rejectionOf(connection, req, peer)
  if (rejection === undefined) return false
  sendJson(res, rejection, { success: false, error: rejection === 503 ? CHECK_FAILED : UNAUTHORIZED })
  return true
}
