/**
 * Runs one command to completion through the harness's subprocess service and collects its
 * output. A download, an install or a version check goes the way the CLIs start, so it
 * happens in the same execution world with the same environment.
 * @module dsh-anycli/cli-setup/run-command
 */

import type { SubprocessHandle, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'

/** Starts a child process; the harness's `ctx.subprocess.spawn` in production. */
export type Spawn = (spec: SubprocessSpawnSpec) => SubprocessHandle

/** One command and how long it may take. */
export interface CommandSpec {
  readonly argv: readonly string[]
  readonly env: Readonly<Record<string, string>>
  readonly cwd: string
  readonly timeoutMs: number
  /** Ends the command early, such as a cancelled download. */
  readonly signal?: AbortSignal | undefined
}

/** What a finished command reported. */
export interface CommandResult {
  readonly exitCode: number | null
  readonly stdout: string
  readonly stderr: string
  /** True when it ran out of time rather than ending by itself. */
  readonly timedOut: boolean
}

/** Version lines and an installer's error report are short; a progress-bar flood only needs its tail. */
const OUTPUT_MAX_BYTES = 64 * 1024
const GRACE_MS = 2_000

/**
 * Run a command and wait for it to end. A non-zero exit is reported, not thrown.
 * @param spawn - the subprocess service's spawn.
 * @param spec - the command, its environment and deadline.
 * @returns the exit code and the collected output.
 * @throws when the command cannot be started at all, such as a program not on the PATH.
 */
export async function runCommand(spawn: Spawn, spec: CommandSpec): Promise<CommandResult> {
  const deadline = AbortSignal.timeout(spec.timeoutMs)
  const signal = spec.signal === undefined ? deadline : AbortSignal.any([deadline, spec.signal])
  const child = spawn({
    argv: spec.argv,
    cwd: spec.cwd,
    env: { ...spec.env },
    graceMs: GRACE_MS,
    signal,
    stdio: { stdin: 'ignore', stdout: { maxBytes: OUTPUT_MAX_BYTES }, stderr: { maxBytes: OUTPUT_MAX_BYTES } },
  })
  const outcome = await child.done
  return {
    exitCode: outcome.exitCode,
    stdout: child.collected.stdout?.readFrom(0).text ?? '',
    stderr: child.collected.stderr?.readFrom(0).text ?? '',
    timedOut: deadline.aborted,
  }
}
