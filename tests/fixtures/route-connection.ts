/**
 * Stand-ins for the harness's `connection` service and the Peer its web server admits, as the
 * plugin's web routes meet them on each DSH the plugin supports:
 *
 * - DSH 0.2.2 leaves authentication to each route and hands it no Peer; `connection.admit` is the
 *   check ({@link connectionFor}, {@link admittingAs}).
 * - DSH 0.2.3 authenticates every route in its web server and hands the admitted Peer to the
 *   handler as its third argument ({@link peerAs}). Its `connection.admit` cannot be called from
 *   a plugin: it reads the `connection.authentication` service, which cordis refuses to a context
 *   that did not inject it ({@link connectionOn023}).
 */

/** How the harness turns a request away; 503 is a credential check that failed. */
export type Rejection = 401 | 403 | 503

interface Peer {
  readonly principal: { readonly kind: string }
}

type Admission = { readonly peer: Peer } | { readonly rejection: Rejection }

/** What cordis throws when DSH 0.2.3's `admit` runs on a plugin's behalf. */
const INJECT_REFUSAL = 'cannot get property "connection.authentication" without inject'

/**
 * @param kind - the principal.
 * @returns a Peer as the harness admits it.
 */
export const peerAs = (kind = 'owner'): Peer => ({ principal: { kind } })

/**
 * @param rejection - the status to refuse with, or undefined to admit the owner.
 * @returns what DSH 0.2.2's `admit` answers.
 */
export const admissionFor = (rejection: Rejection | undefined): Admission =>
  rejection === undefined ? { peer: peerAs() } : { rejection }

/**
 * @param rejection - the status to refuse with, or undefined to admit the owner.
 * @returns a DSH 0.2.2 connection answering every request the same way.
 */
export const connectionFor = (rejection?: Rejection): { admit(): Admission } => ({
  admit: () => admissionFor(rejection),
})

/**
 * @param kind - the principal the connection admits.
 * @returns a DSH 0.2.2 connection admitting everyone as that principal, such as a share viewer.
 */
export const admittingAs = (kind: string): { admit(): Admission } => ({ admit: () => ({ peer: peerAs(kind) }) })

/** @returns DSH 0.2.3's connection as a plugin sees it. */
export const connectionOn023 = (): { admit(): Admission } => ({
  admit: () => {
    throw new Error(INJECT_REFUSAL)
  },
})
