/**
 * Stand-ins for the harness's `connection` service as the plugin's web routes see it. They offer
 * `admit` and nothing else, as DSH 0.2.3 does: it dropped `requestRejection`, and a route that
 * still called it threw before answering.
 */

/** How the harness turns a request away; 503 is a credential check that failed. */
export type Rejection = 401 | 403 | 503

type Admission =
  { readonly peer: { readonly principal: { readonly kind: string } } } | { readonly rejection: Rejection }

/**
 * @param rejection - the status to refuse with, or undefined to admit the owner.
 * @returns what `admit` answers.
 */
export const admissionFor = (rejection: Rejection | undefined): Admission =>
  rejection === undefined ? { peer: { principal: { kind: 'owner' } } } : { rejection }

/**
 * @param rejection - the status to refuse with, or undefined to admit the owner.
 * @returns a connection answering every request the same way.
 */
export const connectionFor = (rejection?: Rejection): { admit(): Admission } => ({
  admit: () => admissionFor(rejection),
})

/**
 * @param kind - the principal the connection admits.
 * @returns a connection admitting everyone as that principal, such as a share viewer.
 */
export const admittingAs = (kind: string): { admit(): Admission } => ({
  admit: () => ({ peer: { principal: { kind } } }),
})
