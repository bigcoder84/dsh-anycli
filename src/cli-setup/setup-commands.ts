/**
 * The commands behind the download button, and what their output says. A pinned npx package is
 * fetched with `npx -p <spec>` running node on nothing: npx keys its cache by the spec, so this
 * fills the very slot `npx <spec>` reads and the plugin's start from the cache picks it up. A
 * program the CLI needs on the PATH is installed with the shell command its configuration names,
 * and checked by asking it for its version, the way the plugin would start it.
 * @module dsh-anycli/cli-setup/setup-commands
 */

import type { CommandResult } from './run-command.ts'

/** Claude's adapter, about 400MB, took 100 seconds here; a slow line needs many times that. */
const DOWNLOAD_TIMEOUT_MINUTES = 15
export const DOWNLOAD_TIMEOUT_MS = DOWNLOAD_TIMEOUT_MINUTES * 60_000
/** A version answer is instant; a program that hangs on `--version` is not waited on for long. */
export const VERSION_TIMEOUT_MS = 10_000

const TIMED_OUT = `超过 ${String(DOWNLOAD_TIMEOUT_MINUTES)} 分钟还没完成，请检查网络后重试`
const NPM_ERROR = /^npm (?:ERR!|error)\s*/
/** Where npm points at its log, which says nothing about the cause. */
const NPM_LOG_POINTER = /complete log of this run/i
const REASON_LINES = 3
/** Enough of stderr to see the whole report, not a progress-bar flood. */
const DETAIL_MAX_CHARS = 4_000
/** What a shell reports for a program it cannot find. */
const COMMAND_NOT_FOUND = 127

/** Why a step failed: a short reason for the status line, and the output behind it. */
export interface StepFailure {
  readonly message: string
  readonly detail: string
}

/** Whether the program a CLI needs is on the PATH, in a version that will do. */
export interface InstallState {
  readonly found: boolean
  readonly versionOk: boolean
}

export const NOT_FOUND: InstallState = { found: false, versionOk: false }

/**
 * @param spec - the pinned package, such as `pi-acp@0.0.34`.
 * @returns the argv that downloads it and starts nothing.
 */
export function downloadArgv(spec: string): readonly string[] {
  return ['npx', '-y', '-p', spec, 'node', '-e', '']
}

/**
 * @param command - the configured install command, a shell line that may pipe a script.
 * @param platform - the current platform.
 * @returns the argv that runs it, or undefined on Windows, where these scripts do not run.
 */
export function installArgv(command: string, platform: NodeJS.Platform): readonly string[] | undefined {
  return platform === 'win32' ? undefined : ['/bin/sh', '-c', command]
}

/**
 * @param program - the program the CLI needs.
 * @returns the argv that asks it for its version.
 */
export function versionArgv(program: string): readonly string[] {
  return [program, '--version']
}

function reasonLines(stderr: string): readonly string[] {
  const lines = stderr
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
  const npm = lines
    .filter((line) => NPM_ERROR.test(line))
    .map((line) => line.replace(NPM_ERROR, ''))
    .filter((line) => line !== '' && !NPM_LOG_POINTER.test(line))
  // npm leads with the cause; anything else is most likely to say it last.
  return npm.length > 0 ? npm.slice(0, REASON_LINES) : lines.slice(-REASON_LINES)
}

/**
 * Read why a download or an install failed.
 * @param result - what the command reported.
 * @returns undefined for a command that succeeded; otherwise its reason and the stderr behind it.
 */
export function stepFailure(result: CommandResult): StepFailure | undefined {
  if (!result.timedOut && result.exitCode === 0) return undefined
  const detail = result.stderr.trim().slice(-DETAIL_MAX_CHARS)
  if (result.timedOut) return { message: TIMED_OUT, detail }
  const lines = reasonLines(result.stderr)
  return { message: lines.length > 0 ? lines.join('；') : `退出码 ${String(result.exitCode)}`, detail }
}

function matches(pattern: string, text: string): boolean {
  if (pattern === '') return true
  try {
    return new RegExp(pattern).test(text)
  } catch {
    // A pattern that does not compile is a configuration slip, not a reason to call the CLI unusable.
    return true
  }
}

/**
 * Read what a version check found.
 * @param result - what `<program> --version` reported; undefined when it could not start at all.
 * @param pattern - what its output must match; empty takes any version.
 * @returns whether the program is there and whether its version will do.
 */
export function readInstallState(result: CommandResult | undefined, pattern: string): InstallState {
  if (result === undefined || result.exitCode === COMMAND_NOT_FOUND) return NOT_FOUND
  // A program without --version still runs; only a pattern can turn its answer down.
  return { found: true, versionOk: matches(pattern, `${result.stdout}\n${result.stderr}`) }
}
