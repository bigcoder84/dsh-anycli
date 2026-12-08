/**
 * A CLI's fast mode on one CLI session, and the value the user picked. It belongs to the
 * active model: Codex and Grok Build report it only while that model has a fast tier, and
 * drop it from a full report once the model has none.
 * @module dsh-anycli/session/speed-state
 */

import { fastModeEnds, isFastModeOn } from '../constants.ts'
import { readModelList, readSpeedList } from '../model-options.ts'
import type { CliSpeedList } from '../model-options.ts'
import { ChoiceState } from './choice-state.ts'
import type { ChoiceKind, ChoiceRefusal } from './choice-state.ts'
import type { ConfigOptions, ModelTarget } from './model-state.ts'

const turned = (value: string): string => (isFastModeOn(value) ? '开启' : '关闭')
const NO_FAST_TIER = '当前模型不支持快速模式'

/**
 * A report that carries the model option is a full one, so a fast mode missing from it is
 * gone; a report without the model option may describe only what changed.
 */
export const SPEED_KIND: ChoiceKind = {
  read: (options, known) => readSpeedList(options) ?? (readModelList(options) === undefined ? known : undefined),
  code: 'CLI_SPEED_FAILED',
  words: {
    unread: '还没有读到这个 CLI 的快速模式，请稍后再试。',
    unknown: (value) => `这个 CLI 没有报告快速模式选项 ${value}。`,
    notOffered: NO_FAST_TIER,
    refused: (label, value) => `${label} 无法${turned(value)}快速模式`,
    runsWith: ({ value }) =>
      `这条消息按 CLI 当前的设置（快速模式${turned(value)}）发送，可以用输入框旁的「快速」开关重新切换。`,
  },
}

/** The value that turns a fast mode off, as the CLI spells it. */
const offOf = (list: CliSpeedList | undefined): string | undefined =>
  list === undefined ? undefined : fastModeEnds(list.options.map((option) => option.value))?.off

/** The fast-mode side of one CLI session. */
export class SpeedState extends ChoiceState {
  /** Whether the user picked a value for this session, before it started or since. */
  private picked: boolean

  /**
   * @param known - what the CLI reported ahead of any session, which a probe reads.
   * @param report - passes on the options the CLI answers a change with.
   * @param initial - a value picked before this session existed, sent with its first step.
   */
  constructor(
    known: (() => CliSpeedList | undefined) | undefined,
    report: (options: ConfigOptions) => void,
    initial?: string,
  ) {
    super(SPEED_KIND, known, report, initial)
    this.picked = initial !== undefined
  }

  override choose(value: string): void {
    super.choose(value)
    this.picked = true
  }

  /**
   * Make the first message run with the fast mode the composer showed before this session
   * existed, unless the user picked one. The CLI may have come up on another: Grok Build
   * carries its fast mode across a model switch, so a session it starts with fast mode on runs
   * the selected model fast while the bolt showed it off. Called once the model is switched,
   * so the CLI's report is for the model the message runs on. No bolt counts as off: fast mode,
   * which uses more, must never run unseen.
   * @param shown - what the bolt showed, or undefined when it showed none.
   */
  keepShown(shown: CliSpeedList | undefined): void {
    if (this.picked) return
    const value = shown?.current ?? offOf(this.current())
    if (value !== undefined) this.hold(value)
  }

  /**
   * Apply a pick at the start of a turn; see {@link ChoiceState.settle}. The model has been
   * applied by then, and one without a fast tier runs at normal speed. A pick to turn fast
   * mode on is refused rather than kept: kept, it would turn fast mode on unasked once a later
   * turn moved to a model that has a fast tier.
   * @param where - the session to change.
   * @param signal - cancellation for the wait; a cancelled wait still throws.
   * @returns the refusal to report, or undefined when the pick went through or there was none.
   */
  override async settle(where: ModelTarget, signal: AbortSignal | undefined): Promise<ChoiceRefusal | undefined> {
    if (this.current() !== undefined) return super.settle(where, signal)
    const value = this.dropPick()
    if (value === undefined || !isFastModeOn(value)) return undefined
    const refused = SPEED_KIND.words.refused(where.label, value)
    return { value, notice: `（${refused}：${NO_FAST_TIER}。这条消息按普通速度发送。）\n\n` }
  }
}
