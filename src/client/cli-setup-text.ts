/**
 * What the CLI list says about a CLI's download and which button it offers, worked out from the
 * plugin's report alone, so the row stays plain markup. A ready CLI says so and offers nothing.
 * @module dsh-anycli/client/cli-setup-text
 */

import type { CliSetupEntry, SetupStep } from './cli-setup-api.ts'

/** How a status reads: ready, needs a look, failed, in progress, or plain. */
type Tone = 'ok' | 'warn' | 'bad' | 'run' | 'muted'

export interface StatusText {
  readonly tone: Tone
  readonly text: string
  /** The whole story, for a tooltip, when the text is cut short. */
  readonly detail?: string | undefined
}

/** One icon button: what it sends, the icon it shows, and the words behind it for a tooltip. */
export interface RowButton {
  readonly action: 'download' | 'cancel'
  readonly icon: 'download' | 'retry' | 'cancel'
  readonly label: string
}

const RUNNING: Readonly<Record<SetupStep, string>> = {
  check: '正在检测…',
  install: '正在安装…',
  download: '正在下载…',
}
const SECONDS_PER_MINUTE = 60

/**
 * @param ms - elapsed milliseconds.
 * @returns minutes and seconds, such as `1:05`.
 */
export function elapsedText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1_000))
  return `${String(Math.floor(seconds / SECONDS_PER_MINUTE))}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`
}

/**
 * @param entry - one CLI's state.
 * @returns the short status beside its name.
 */
export function statusOf(entry: CliSetupEntry): StatusText {
  if (entry.running !== undefined) {
    const { step, elapsedMs } = entry.running
    // A check is quick and runs on every visit; a clock would only flicker.
    return { tone: 'run', text: step === 'check' ? RUNNING.check : `${RUNNING[step]} ${elapsedText(elapsedMs)}` }
  }
  if (entry.failure !== undefined) {
    const { message, detail } = entry.failure
    return { tone: 'bad', text: `下载失败：${message}`, detail: detail === '' ? message : detail }
  }
  switch (entry.state) {
    case 'ready':
      return { tone: 'ok', text: '已就绪' }
    case 'checking':
      return { tone: 'muted', text: RUNNING.check }
    case 'outdated':
      return { tone: 'warn', text: '版本不对，需要重新下载' }
    case 'unknown':
      return { tone: 'muted', text: '看不出是否已下载' }
    case 'missing':
      return { tone: 'muted', text: entry.downloadable ? '未下载' : '未安装' }
  }
}

/**
 * @param entry - one CLI's state.
 * @returns its one button, or undefined when there is nothing to do.
 */
export function buttonOf(entry: CliSetupEntry): RowButton | undefined {
  if (entry.running !== undefined)
    return entry.running.step === 'check' ? undefined : { action: 'cancel', icon: 'cancel', label: '取消' }
  if (!entry.downloadable) return undefined
  return entry.failure === undefined
    ? { action: 'download', icon: 'download', label: '下载' }
    : { action: 'download', icon: 'retry', label: '重试' }
}
