/**
 * Grok Build's always-approve, offered as an ordinary ACP mode option. Claude Code and Codex
 * report their permission modes as a `category: "mode"` config option, which the picker lists
 * and switches with no code of its own. Grok Build reports none: its ACP modes Agent / Plan /
 * Ask are ways of working (Ask answers without running tools), not approval settings. What it
 * has instead, written in its own ACP docs, is a private session field: `_meta.yoloMode` on
 * `session/new`, `session/load` and `session/resume` turns always-approve on or off. The
 * transport uses this module to stand in for the mode option Grok does not report, so the
 * rest of the plugin sees a CLI with two modes, ask and always-approve.
 *
 * What Grok Build 2.0.15 was seen to do, and why the transport works the way it does:
 * - It declares no support for the field. A CLI whose `initialize` answer carries `x.ai/`
 *   extensions speaks xAI's dialect; no other CLI uses that prefix. The option is offered by
 *   that behaviour, not by the CLI's configured name, so a Grok set up under another id gets it.
 * - Without the field a session's state is left to the user's Grok config, which other ACP
 *   clients found can say always-approve (pingdotgg/t3code#29692, on Grok Build 1.0.x). Every
 *   session the plugin opens or reattaches sends the field, ask unless switched, so the picker
 *   never shows ask while Grok runs without asking.
 * - `session/resume` with the field switches a live session without replaying it, without a
 *   model call, and keeps its model, reasoning level and fast mode. Sent while a turn runs it
 *   is accepted and ignored, so a change waits for the turn to end; see {@link changesBetweenTurns}.
 * - The state comes back only as `yolo` on the `_x.ai/sessions/changed` rows Grok sends when a
 *   turn starts or ends. Those are read so the picker shows what Grok actually runs with.
 * - `_meta.autoMode` (Grok's classifier review) is left out: `autoMode: false` does not turn
 *   it off, and Grok never reports whether it is on.
 * @module dsh-anycli/always-approve
 */

import type { SessionConfigOption, SessionUpdate } from '@agentclientprotocol/sdk'

/** The id of the mode option standing in for Grok's always-approve; never sent to the CLI. */
export const ALWAYS_APPROVE_CONFIG_ID = '_x.ai/yoloMode'
/** The method Grok Build announces a session's state under, `yolo` among it. */
export const SESSIONS_CHANGED_NOTIFICATION = '_x.ai/sessions/changed'

/** Mode values. `yolo` is also what marks the picker's button as running without approvals. */
const ASK = 'ask'
const ALWAYS = 'yolo'
const XAI_EXTENSION_PREFIX = 'x.ai/'

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const namesXaiExtension = (meta: unknown): boolean =>
  isRecord(meta) && Object.keys(meta).some((key) => key.startsWith(XAI_EXTENSION_PREFIX))

/** The parts of an `initialize` answer that can name extensions. */
export interface InitializeAnswer {
  readonly _meta?: unknown
  readonly agentCapabilities?: { readonly _meta?: unknown } | null
}

/**
 * Tell whether a CLI speaks xAI's ACP extensions, which is what offers always-approve. Grok
 * Build names them both in the answer's `_meta` and in its capabilities' `_meta`.
 * @param answer - the CLI's `initialize` answer.
 * @returns true when either names an `x.ai/` extension.
 */
export function speaksXaiExtensions({ _meta, agentCapabilities }: InitializeAnswer): boolean {
  return namesXaiExtension(_meta) || namesXaiExtension(agentCapabilities?._meta)
}

/**
 * The mode option for one state of always-approve.
 * @param on - whether always-approve is on.
 * @returns a select option in ACP's mode category.
 */
export function alwaysApproveOption(on: boolean): SessionConfigOption {
  return {
    id: ALWAYS_APPROVE_CONFIG_ID,
    name: '审批',
    category: 'mode',
    type: 'select',
    currentValue: on ? ALWAYS : ASK,
    options: [
      { value: ASK, name: '询问' },
      { value: ALWAYS, name: '始终批准' },
    ],
  }
}

/**
 * The session field that sets always-approve.
 * @param on - whether always-approve is to be on.
 * @returns the `_meta` to send with a session request.
 */
const alwaysApproveMeta = (on: boolean): { readonly yoloMode: boolean } => ({ yoloMode: on })

/**
 * Read a mode value as the state it sets.
 * @param value - a value of the option, as the picker sends it back.
 * @returns whether it turns always-approve on.
 */
const turnsAlwaysApproveOn = (value: string): boolean => value === ALWAYS

/**
 * Tell whether a mode option only changes between turns. Grok accepts a switch sent during a
 * turn and then ignores it, so a pick made then is held for the next message.
 * @param configId - the id of the session's mode option, if it has one.
 * @returns true for the stand-in for Grok's always-approve.
 */
export const changesBetweenTurns = (configId: string | undefined): boolean => configId === ALWAYS_APPROVE_CONFIG_ID

/** One session's always-approve, as Grok reported it. */
export interface AlwaysApproveReport {
  readonly sessionId: string
  /** The report as a partial `config_option_update`, which leaves the session's other options as they are. */
  readonly update: SessionUpdate
}

/**
 * Read one `_x.ai/sessions/changed` notification, checked as nothing else validates it. Rows
 * may name sessions of other clients of the same Grok, so the caller keeps its own.
 * @param params - the notification's params.
 * @returns a report for each row that says whether always-approve is on.
 */
export function readAlwaysApproveReports(params: unknown): readonly AlwaysApproveReport[] {
  if (!isRecord(params) || !Array.isArray(params.upserted)) return []
  return (params.upserted as readonly unknown[]).flatMap((row): AlwaysApproveReport[] => {
    if (!isRecord(row) || typeof row.sessionId !== 'string' || typeof row.yolo !== 'boolean') return []
    const update: SessionUpdate = {
      sessionUpdate: 'config_option_update',
      configOptions: [alwaysApproveOption(row.yolo)],
    }
    return [{ sessionId: row.sessionId, update }]
  })
}

/** Options as a CLI reports them. */
type Options = readonly SessionConfigOption[] | null | undefined

/** A `session/resume` that switches always-approve. */
export interface AlwaysApproveSwitch {
  readonly sessionId: string
  readonly cwd: string
  readonly mcpServers: []
  readonly _meta: { readonly yoloMode: boolean }
}

/** One connection's side of always-approve: whether the CLI takes it, and its sessions. */
export class AlwaysApproveSessions {
  private offered = false
  /** The sessions this connection opened, by id, with the folder each works in. */
  private cwds: ReadonlyMap<string, string> = new Map()

  /**
   * Take in the CLI's `initialize` answer.
   * @param answer - the answer.
   */
  noteInitialize(answer: InitializeAnswer): void {
    this.offered = speaksXaiExtensions(answer)
  }

  /**
   * What a request opening or reattaching a session carries.
   * @returns ask for a CLI that takes always-approve, otherwise nothing.
   */
  openMeta(): { readonly _meta?: { readonly yoloMode: boolean } } {
    return this.offered ? { _meta: alwaysApproveMeta(false) } : {}
  }

  /**
   * A session was opened or reattached with {@link openMeta}.
   * @param sessionId - the session.
   * @param cwd - the folder it works in, which switching it again needs.
   * @param options - the options the CLI reported.
   * @returns those options, with always-approve off for a CLI that takes it.
   */
  opened(sessionId: string, cwd: string, options: Options): Options {
    if (!this.offered) return options
    this.cwds = new Map([...this.cwds, [sessionId, cwd]])
    return [...(options ?? []), alwaysApproveOption(false)]
  }

  /**
   * Tell whether a config change is for always-approve.
   * @param configId - the option being changed.
   * @returns true when it must go out as a {@link switchRequest} instead.
   */
  owns(configId: string): boolean {
    return this.offered && configId === ALWAYS_APPROVE_CONFIG_ID
  }

  /**
   * The request switching a session.
   * @param sessionId - a session this connection opened.
   * @param value - the mode value picked.
   * @returns the `session/resume` params.
   * @throws when this connection did not open that session.
   */
  switchRequest(sessionId: string, value: string): AlwaysApproveSwitch {
    const cwd = this.cwds.get(sessionId)
    if (cwd === undefined) throw new Error(`没有打开过会话 ${sessionId}`)
    return { sessionId, cwd, mcpServers: [], _meta: alwaysApproveMeta(turnsAlwaysApproveOn(value)) }
  }

  /**
   * The answer to a {@link switchRequest}, read as the answer to a config change.
   * @param value - the mode value picked.
   * @param options - the options the CLI reported with it.
   * @returns those options, with always-approve as switched.
   */
  switched(value: string, options: Options): readonly SessionConfigOption[] {
    return [...(options ?? []), alwaysApproveOption(turnsAlwaysApproveOn(value))]
  }

  /**
   * Read one `_x.ai/sessions/changed` notification.
   * @param params - its params.
   * @returns the reports about sessions this connection opened.
   */
  reports(params: unknown): readonly AlwaysApproveReport[] {
    return readAlwaysApproveReports(params).filter(({ sessionId }) => this.cwds.has(sessionId))
  }
}
