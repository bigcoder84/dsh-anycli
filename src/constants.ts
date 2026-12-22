/**
 * Shared names.
 * @module dsh-anycli/constants
 */

/**
 * The only tool a CLI session calls in the harness. The name is deliberately not
 * one the harness ships, so a CLI call can never reach a real tool body and run a
 * command the CLI already ran.
 */
export const CLI_TOOL_NAME = 'cli_tool'

/** Every CLI's provider route starts with this; the rest is its configured id. */
export const CLI_ROUTE_PREFIX = 'cli-'

/**
 * Name a CLI's provider route.
 * @param id - the configured agent id.
 * @returns its route.
 */
export const cliRoute = (id: string): string => `${CLI_ROUTE_PREFIX}${id}`

/**
 * Whether a provider route is a CLI's rather than one of the harness's own.
 * @param provider - a provider route, or nothing before one is chosen.
 * @returns true for a CLI route.
 */
export const isCliRoute = (provider: string | undefined): boolean => provider?.startsWith(CLI_ROUTE_PREFIX) ?? false

/** A one-line menu row has room for a short numeric label, not a sentence of marketing copy. */
const MAX_COMPACT_DESCRIPTION = 20
/** A decimal point is not prose punctuation: it belongs to a cost multiplier like x0.00. */
const PROSE_PUNCTUATION = /[,;:!?，。；：！？]/

/**
 * The part of a model's description the menu shows beside its name: a compact label such as
 * CodeBuddy's `x0.29 credits`, which tells apart tiers that share a name. Sentences about what
 * a model is good at are left out. The server side decides with the same rule whether such
 * labels can tell same-named rows apart, so a row never relies on text the menu hides.
 * @param description - what the CLI said about the model.
 * @returns the label to show, or undefined when there is none worth showing.
 */
export function compactDescription(description: string | undefined): string | undefined {
  const text = description?.trim() ?? ''
  if (text.length === 0 || text.length > MAX_COMPACT_DESCRIPTION) return undefined
  return PROSE_PUNCTUATION.test(text) || !/\d/.test(text) ? undefined : text
}

/** Model id meaning whatever the CLI itself is set to. */
export const DEFAULT_MODEL_ID = 'default'

/**
 * Follows the name of the model the CLI is set to, on the row standing for that setting. The
 * harness shows it as it is; the plugin's picker marks that row by its place instead.
 */
export const DEFAULT_MODEL_SUFFIX = '（默认）'

/** What tells a listed model apart here. */
interface ListedModel {
  readonly value: string
  readonly name: string
}

/** Vendor words may lead an id, but no digits: those would belong to the version. */
const LEADING_WORDS = '(?:[a-z]+-)*'
/** Only a release date may follow; anything else names a variant or a longer version. */
const RELEASE_DATE = '(?:-\\d{8})?'

const slugOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-|-$/gu, '')

/**
 * Whether an id spells out a display name: `claude-fable-5-2` does "Fable 5.2". The name has to
 * hold a word and a version, as either alone could belong to a different model.
 */
function spellsName(id: string, name: string): boolean {
  const slug = slugOf(name)
  if (!/[a-z]/u.test(slug) || !/\d/u.test(slug)) return false
  return new RegExp(`^${LEADING_WORDS}${slug}${RELEASE_DATE}$`, 'u').test(slugOf(id))
}

/**
 * The id a CLI lists a model under now. A session keeps the id its user picked, while a newer
 * CLI may list that very model under another one: claude-agent-acp 0.101 listed Fable 5.2 as
 * `claude-fable-5-2`, and 0.119 lists it as `fable`. Asked for the old id it switches and answers
 * with the new one, which reads like a switch that did not happen, and the picker has no row by
 * the old id. The server side and the picker find the row by the same rule.
 * @param listed - the CLI's rows.
 * @param model - the id a user picked, perhaps from an older version's list.
 * @returns the id itself while it is listed or when no single row is that model, so the CLI
 *   gets to judge it; the row's id otherwise.
 */
export function listedId(listed: readonly ListedModel[], model: string): string {
  if (listed.some(({ value }) => value === model)) return model
  const rows = listed.filter(({ value, name }) => value !== DEFAULT_MODEL_ID && spellsName(model, name))
  const [row] = rows
  return row !== undefined && rows.length === 1 ? row.value : model
}

/** Path prefix of the 变更 panel's git routes; the browser posts to `<prefix>/<operation>`. */
export const GIT_ROUTE_PREFIX = '/dsh-anycli/git'

/**
 * The route the composer's mode control posts to. It only lists the modes a CLI reported
 * and sends the chosen id back to that CLI, unchanged.
 */
export const MODE_ROUTE_PREFIX = '/dsh-anycli/modes'

/** The two values of a CLI's fast mode, spelled as that CLI spells them. */
export interface FastModeEnds {
  readonly on: string
  readonly off: string
}

/**
 * How CLIs spell the two ends of their fast mode: codex-acp `on` and `off`, Grok Build the
 * strings `true` and `false`. ACP has no fast mode of its own, so the composer, which shows
 * it as one toggle, must know both ends by value. Values go back exactly as the CLI sent them.
 */
const FAST_MODE_SPELLINGS: readonly FastModeEnds[] = [
  { on: 'on', off: 'off' },
  { on: 'true', off: 'false' },
]

/**
 * Find which of a fast mode's values turn it on and off.
 * @param values - the values the CLI offers.
 * @returns both ends, or undefined when the values hold no known pair.
 */
export function fastModeEnds(values: readonly string[]): FastModeEnds | undefined {
  return FAST_MODE_SPELLINGS.find(({ on, off }) => values.includes(on) && values.includes(off))
}

/**
 * Whether a fast-mode value turns it on. No spelling uses another's `on` as its `off`, so the
 * value alone decides.
 * @param value - a value as the CLI reported it, or nothing.
 * @returns true for any spelling of on.
 */
export const isFastModeOn = (value: string | undefined): boolean => FAST_MODE_SPELLINGS.some(({ on }) => on === value)

/**
 * The route the settings page's CLI list posts to: it lists every configured CLI with its
 * switch, and switches one on or off.
 */
export const CLI_SWITCH_ROUTE = '/dsh-anycli/clis'

/**
 * The route the settings page's CLI list posts to for getting CLIs ready: it reports whether
 * each one is ready, and starts or stops its download.
 */
export const CLI_SETUP_ROUTE = '/dsh-anycli/cli-setup'

/** The route the composer's context meter reads: how full a CLI session says its context is. */
export const CONTEXT_ROUTE = '/dsh-anycli/context'

/**
 * The route of the composer's ghost text: the next message a session's CLI predicts, and the
 * switch that turns predictions on and off.
 */
export const SUGGESTION_ROUTE = '/dsh-anycli/suggestion'

/**
 * Prefix of the background task routes: the composer's task bar and the session list call
 * `<prefix>/<operation>`, one of {@link BACKGROUND_OPERATIONS}.
 */
export const BACKGROUND_ROUTE_PREFIX = '/dsh-anycli/background'

/** The background task operations under {@link BACKGROUND_ROUTE_PREFIX}. */
export const BACKGROUND_OPERATIONS = {
  /** POST `{ sessionId, provider }`: the tasks of that session's CLI. */
  list: 'list',
  /** POST `{ sessionId, provider, taskId }`: stop one of them. */
  stop: 'stop',
  /** GET: how many tasks are running in each session, by session id. */
  running: 'running',
} as const

/** The route the 变更 panel's AI button posts to: a commit message for the selected files. */
export const COMMIT_MESSAGE_ROUTE = '/dsh-anycli/commit-message'

/**
 * Prefix of the quota rings' routes; the browser calls `<prefix>/<operation>`, where the
 * operation is one of {@link USAGE_OPERATIONS}. The quota rings' Node and browser halves
 * share nothing else.
 */
export const USAGE_ROUTE_PREFIX = '/dsh-anycli/usage'

/** The quota rings' operations under {@link USAGE_ROUTE_PREFIX}. */
export const USAGE_OPERATIONS = {
  /** GET `?providers=claude,codex`: one snapshot per provider asked for. */
  snapshot: 'snapshot',
  /** POST `{ creditId, idempotencyKey }`: spend one banked Codex reset. */
  codexReset: 'codex-reset',
  /** GET the egress rules and the auto-detect switch; POST one rule or the switch. */
  egressRules: 'egress-rules',
  /** POST `{ provider }`: probe that provider's website egress again. */
  egressRefresh: 'egress-refresh',
} as const
