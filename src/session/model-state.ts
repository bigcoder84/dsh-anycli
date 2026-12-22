/**
 * What is known about a CLI session's model, and switching it to the harness's choice.
 * @module dsh-anycli/session/model-state
 */

import { LlmError } from '@deepseek-ai/dsh-llm'
import { abortable } from '../abortable.ts'
import { DEFAULT_MODEL_ID, listedId } from '../constants.ts'
import { readModelList } from '../model-options.ts'
import type { CliModelList } from '../model-options.ts'
import type { AcpTransport } from '../transport.ts'
import { errorMessage } from './outcomes.ts'

/** Used when a CLI reports no model option, as some do when resuming. */
const CONVENTIONAL_MODEL_OPTION_ID = 'model'

/** Configuration options as a CLI reports them. */
export type ConfigOptions = Parameters<typeof readModelList>[0]

/** Where a model switch is sent. */
export interface ModelTarget {
  readonly transport: AcpTransport
  readonly acpSessionId: string
  /** CLI display name used in user-facing messages. */
  readonly label: string
}

/** The model side of one CLI session. */
export class ModelState {
  /** The model option as this session last reported it in full. */
  private reported: CliModelList | undefined
  /** The model a new session started on, which the `default` selection stands for. */
  private cliDefault: string | undefined
  /** The CLI's model as far as is known; unset while a change is unconfirmed. */
  private active: string | undefined

  /**
   * @param knownModels - what the CLI reported ahead of any session.
   * @param onOptions - told every set of options the CLI reports, which carry more than the
   *   model, and whether they describe a session the CLI has just created.
   */
  constructor(
    private readonly knownModels?: () => CliModelList | undefined,
    private readonly onOptions?: (options: ConfigOptions, isNewSession: boolean) => void,
  ) {}

  /**
   * Only a new session says what `default` stands for: a resumed one reports the model it
   * was left on, which may be one the user chose.
   */
  adopt(options: ConfigOptions, isNewSession: boolean): void {
    const list = readModelList(options)
    this.reported = list
    this.active = list?.current
    if (isNewSession) this.cliDefault = list?.current
    this.onOptions?.(options, isNewSession)
  }

  /** The CLI reported a change of its own. */
  observe(options: ConfigOptions): void {
    const list = readModelList(options)
    this.reported = list ?? this.reported
    this.active = list?.current ?? this.active
    this.onOptions?.(options, false)
  }

  /**
   * Switch the CLI to the harness's selection, unless it is already there.
   * @param model - the selected model; omitted or `default` means the CLI's own.
   * @param where - the session to switch.
   * @param signal - cancellation for the wait.
   */
  async apply(model: string | undefined, where: ModelTarget, signal: AbortSignal | undefined): Promise<void> {
    const known = this.knownModels?.()
    const chosen = model === undefined || model === DEFAULT_MODEL_ID ? (this.cliDefault ?? known?.current) : model
    if (chosen === undefined) return
    // The session's own report goes first: what is known ahead of it may be an older version's.
    const list = this.reported ?? known
    const target = list === undefined ? chosen : listedId(list.options, chosen)
    if (target === this.active) return
    const optionId = list?.configId ?? CONVENTIONAL_MODEL_OPTION_ID
    // The CLI may still carry out a request this side stops waiting for, so from here
    // its model is unknown until confirmed. The next step will then always set it.
    this.active = undefined
    try {
      const options = await abortable(where.transport.setConfigOption(where.acpSessionId, optionId, target), signal)
      // A new model can bring other reasoning levels, reported in the same answer.
      this.onOptions?.(options, false)
      const confirmed = readModelList(options)?.current
      if (confirmed !== undefined && confirmed !== target) throw new Error(`CLI 仍在使用 ${confirmed}`)
      this.active = target
    } catch (error: unknown) {
      if (signal?.aborted === true) throw error
      throw new LlmError(`${where.label} 无法切换到模型 ${target}：${errorMessage(error)}`, 'CLI_MODEL_FAILED', {
        cause: error,
      })
    }
  }
}
