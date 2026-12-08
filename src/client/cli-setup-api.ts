/**
 * The browser side of the CLI setup route: reads whether each CLI is ready, checks the installed
 * programs again, and starts or stops a download.
 * @module dsh-anycli/client/cli-setup-api
 */

import { CLI_SETUP_ROUTE } from '../constants.ts'
import type { PostJson } from './mode-api.ts'

/** Whether a CLI is ready to start: `unknown` when the plugin cannot see npx's cache. */
type SetupState = 'checking' | 'ready' | 'missing' | 'outdated' | 'unknown'
/** What a running job is doing. */
export type SetupStep = 'check' | 'install' | 'download'

/** One CLI as the plugin reports it. */
export interface CliSetupEntry {
  readonly id: string
  readonly state: SetupState
  /** Whether the download button has something to do. */
  readonly downloadable: boolean
  readonly running?: { readonly step: SetupStep; readonly elapsedMs: number } | undefined
  readonly failure?: { readonly message: string; readonly detail: string } | undefined
}

/** What the settings page calls; each answers with every CLI's state after the request. */
export interface CliSetupApi {
  read(): Promise<readonly CliSetupEntry[]>
  /** Check the installed programs again; the answer comes before the check ends. */
  detect(): Promise<readonly CliSetupEntry[]>
  act(provider: string, action: 'download' | 'cancel'): Promise<readonly CliSetupEntry[]>
}

const FAILED = '读取 CLI 下载状态失败'
const BAD_REPLY = 'CLI 下载状态接口返回了无法识别的结果'
const STEPS: ReadonlySet<string> = new Set<SetupStep>(['check', 'install', 'download'])
const STATES: ReadonlySet<string> = new Set<SetupState>(['checking', 'ready', 'missing', 'outdated', 'unknown'])

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isString = (value: unknown): value is string => typeof value === 'string'

function runningOf(value: unknown): CliSetupEntry['running'] {
  if (!isObject(value) || !isString(value.step) || !STEPS.has(value.step)) return undefined
  if (typeof value.elapsedMs !== 'number') return undefined
  return { step: value.step as SetupStep, elapsedMs: value.elapsedMs }
}

function failureOf(value: unknown): CliSetupEntry['failure'] {
  if (!isObject(value) || !isString(value.message)) return undefined
  return { message: value.message, detail: isString(value.detail) ? value.detail : '' }
}

/** A row the page cannot read is left out rather than drawn half-known. */
function entryOf(value: unknown): readonly CliSetupEntry[] {
  if (!isObject(value) || !isString(value.id) || !isString(value.state) || !STATES.has(value.state)) return []
  return [
    {
      id: value.id,
      state: value.state as SetupState,
      downloadable: value.downloadable === true,
      running: runningOf(value.running),
      failure: failureOf(value.failure),
    },
  ]
}

function entriesOf(body: unknown, status: number): readonly CliSetupEntry[] {
  if (!isObject(body)) throw new Error(`${FAILED}（HTTP ${String(status)}）`)
  if (body.success !== true) throw new Error(isString(body.error) ? body.error : `${FAILED}（HTTP ${String(status)}）`)
  const data = isObject(body.data) ? body.data : {}
  if (!Array.isArray(data.clis)) throw new Error(BAD_REPLY)
  return (data.clis as readonly unknown[]).flatMap(entryOf)
}

/** A failing answer may carry no JSON at all, such as a proxy's error page. */
async function bodyOf(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown
  } catch {
    // Only the status is left to report, which entriesOf does.
    return undefined
  }
}

/**
 * @param post - the fetch to post with.
 * @returns the page's three calls.
 */
export function createCliSetupApi(post: PostJson): CliSetupApi {
  const send = async (body: Record<string, unknown>): Promise<readonly CliSetupEntry[]> => {
    const response = await post(CLI_SETUP_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return entriesOf(await bodyOf(response), response.status)
  }
  return {
    read: () => send({}),
    detect: () => send({ action: 'detect' }),
    act: (provider, action) => send({ provider, action }),
  }
}
