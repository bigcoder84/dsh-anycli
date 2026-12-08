/**
 * The settings page's download button: whether each CLI is ready to start, and getting it there
 * when someone clicks. A CLI may need two things, from the same button: its pinned npx package,
 * and a program on the PATH (the CLI itself, or the one its adapter starts), which its configured
 * shell command installs. Once both are in place it reads the CLI's model list in the background,
 * so the model menu has it before anyone picks the CLI.
 *
 * Nothing here runs on its own except the version check of those programs when the page opens,
 * which starts no CLI session and fetches nothing.
 * @module dsh-anycli/cli-setup/cli-setup
 */

import { cliRoute } from '../constants.ts'
import type { CliAgentConfig } from '../session-registry.ts'
import { NOT_FOUND } from './setup-commands.ts'
import type { InstallState, StepFailure } from './setup-commands.ts'

/** Whether a CLI is ready to start: `unknown` when the plugin cannot see npx's cache. */
export type SetupState = 'checking' | 'ready' | 'missing' | 'outdated' | 'unknown'
/** What a running job is doing. */
export type SetupStep = 'check' | 'install' | 'download'
/** What the settings page can ask for one CLI. */
export type SetupAction = 'download' | 'cancel'

/** One CLI as the settings page shows it. */
export interface SetupEntry {
  readonly id: string
  readonly state: SetupState
  /** Whether the download button has something to do. */
  readonly downloadable: boolean
  readonly running?: { readonly step: SetupStep; readonly elapsedMs: number } | undefined
  readonly failure?: StepFailure | undefined
}

/** What the setup needs from the plugin. */
export interface CliSetupDeps {
  readonly agents: readonly CliAgentConfig[]
  /** The pinned package an npx CLI runs, if it pins one. */
  readonly npxSpec: (agent: CliAgentConfig) => string | undefined
  /** Whether npx holds that package; undefined when the cache cannot be read. */
  readonly npxCached: (agent: CliAgentConfig) => boolean | undefined
  readonly download: (agent: CliAgentConfig, signal: AbortSignal) => Promise<StepFailure | undefined>
  readonly install: (agent: CliAgentConfig, signal: AbortSignal) => Promise<StepFailure | undefined>
  readonly check: (agent: CliAgentConfig, program: string, signal: AbortSignal) => Promise<InstallState>
  /** Reads the login shell's PATH again, which an installer may just have extended. */
  readonly refreshPath: (signal: AbortSignal) => Promise<void>
  /** Starts reading the CLI's model list for the menu, without waiting for it. */
  readonly prepareModels: (provider: string) => void
  readonly now: () => number
  readonly warn: (message: string) => void
}

interface Job {
  readonly step: SetupStep
  readonly startedAt: number
  readonly controller: AbortController
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * The program a CLI needs on the PATH. Read from the configuration alone, so it holds for a CLI
 * someone configures themselves.
 * @param agent - the CLI's configuration.
 * @returns the configured one, else the CLI's own command unless that is npx.
 */
export function programOf(agent: CliAgentConfig): string | undefined {
  const check = agent.install?.check ?? ''
  if (check !== '') return check
  return agent.command === 'npx' ? undefined : agent.command
}

/** The settings page's view of every configured CLI, and the downloads it starts. */
export class CliSetup {
  private jobs: ReadonlyMap<string, Job> = new Map()
  private failures: ReadonlyMap<string, StepFailure> = new Map()
  private installs: ReadonlyMap<string, InstallState> = new Map()

  constructor(private readonly deps: CliSetupDeps) {}

  /** @returns one entry per configured CLI, in configuration order. */
  list(): readonly SetupEntry[] {
    return this.deps.agents.map((agent) => this.entryOf(agent))
  }

  /**
   * Check the programs the CLIs need again, as the page does each time it opens: one may have
   * been installed in a terminal since. A CLI that is busy keeps its job.
   */
  async detect(): Promise<void> {
    await Promise.all(
      this.deps.agents.flatMap((agent) => {
        const program = programOf(agent)
        return program === undefined
          ? []
          : [this.run(cliRoute(agent.id), 'check', (s) => this.check(agent, program, s))]
      }),
    )
  }

  /**
   * Start or stop one CLI's download. Starting one that is already running does nothing.
   * @param provider - a configured CLI route.
   * @param action - what to do.
   * @returns false for a route no configured CLI has.
   */
  act(provider: string, action: SetupAction): boolean {
    const agent = this.deps.agents.find((candidate) => cliRoute(candidate.id) === provider)
    if (agent === undefined) return false
    if (action === 'cancel') this.jobs.get(provider)?.controller.abort()
    else void this.run(provider, 'download', (signal) => this.fetch(agent, signal))
    return true
  }

  private async check(agent: CliAgentConfig, program: string, signal: AbortSignal): Promise<InstallState> {
    const state = await this.deps.check(agent, program, signal).catch((error: unknown) => {
      this.deps.warn(`anycli: could not check ${program}: ${messageOf(error)}`)
      return NOT_FOUND
    })
    this.installs = new Map([...this.installs, [cliRoute(agent.id), state]])
    return state
  }

  /** Install the program if it is missing, download the package if it is missing, then read models. */
  private async fetch(agent: CliAgentConfig, signal: AbortSignal): Promise<void> {
    const provider = cliRoute(agent.id)
    const program = programOf(agent)
    if (program !== undefined && !this.programReady(provider)) {
      if (!(await this.installProgram(agent, program, signal))) return
    }
    if (agent.command === 'npx' && this.deps.npxCached(agent) !== true) {
      this.moveTo(provider, 'download')
      if (!this.passed(provider, await this.deps.download(agent, signal), signal)) return
    }
    this.deps.prepareModels(provider)
  }

  /** @returns whether the program is now in place, in a version that will do. */
  private async installProgram(agent: CliAgentConfig, program: string, signal: AbortSignal): Promise<boolean> {
    const provider = cliRoute(agent.id)
    this.moveTo(provider, 'install')
    if (!this.passed(provider, await this.deps.install(agent, signal), signal)) return false
    // An installer that adds its directory to the shell's rc files leaves the PATH read at start behind.
    await this.deps.refreshPath(signal)
    const state = await this.check(agent, program, signal)
    if (!state.found)
      this.fail(provider, { message: `安装完成，但还是找不到 ${program}，请重启 DSH 后再看`, detail: '' })
    else if (!state.versionOk) this.fail(provider, { message: `安装完成，但 ${program} 的版本还是不对`, detail: '' })
    return state.found && state.versionOk
  }

  /**
   * Record a failed step. A cancelled step is no failure: the user stopped it.
   * @returns whether the step went through and the job should go on.
   */
  private passed(provider: string, failure: StepFailure | undefined, signal: AbortSignal): boolean {
    if (signal.aborted) return false
    if (failure !== undefined) this.fail(provider, failure)
    return failure === undefined
  }

  private programReady(provider: string): boolean {
    const state = this.installs.get(provider)
    return state !== undefined && state.found && state.versionOk
  }

  /** Runs a job unless one is running. A download clears the last failure; a check leaves it. */
  private async run<T>(provider: string, step: SetupStep, work: (signal: AbortSignal) => Promise<T>): Promise<void> {
    if (this.jobs.has(provider)) return
    const controller = new AbortController()
    this.jobs = new Map([...this.jobs, [provider, { step, startedAt: this.deps.now(), controller }]])
    if (step !== 'check') this.failures = new Map([...this.failures].filter(([id]) => id !== provider))
    try {
      await work(controller.signal)
    } catch (error: unknown) {
      if (!controller.signal.aborted) this.fail(provider, { message: messageOf(error), detail: '' })
    } finally {
      this.jobs = new Map([...this.jobs].filter(([id]) => id !== provider))
    }
  }

  private moveTo(provider: string, step: SetupStep): void {
    const job = this.jobs.get(provider)
    if (job !== undefined) this.jobs = new Map([...this.jobs, [provider, { ...job, step }]])
  }

  private fail(provider: string, failure: StepFailure): void {
    this.failures = new Map([...this.failures, [provider, failure]])
  }

  private stateOf(agent: CliAgentConfig, provider: string): SetupState {
    if (programOf(agent) !== undefined) {
      const installed = this.installs.get(provider)
      if (installed === undefined) return 'checking'
      if (!installed.found) return 'missing'
      if (!installed.versionOk) return 'outdated'
    }
    if (agent.command !== 'npx') return 'ready'
    const cached = this.deps.npxCached(agent)
    return cached === undefined ? 'unknown' : cached ? 'ready' : 'missing'
  }

  /** The button does something only for a part it can fetch: a configured installer, a pinned package. */
  private downloadable(agent: CliAgentConfig, provider: string, state: SetupState): boolean {
    if (state === 'ready' || state === 'checking') return false
    const program = programOf(agent)
    const needsProgram = program !== undefined && !this.programReady(provider)
    if (needsProgram && (agent.install?.command ?? '') === '') return false
    const needsPackage = agent.command === 'npx' && this.deps.npxCached(agent) !== true
    if (needsPackage && this.deps.npxSpec(agent) === undefined) return false
    return needsProgram || needsPackage
  }

  private entryOf(agent: CliAgentConfig): SetupEntry {
    const provider = cliRoute(agent.id)
    const job = this.jobs.get(provider)
    const state = this.stateOf(agent, provider)
    return {
      id: provider,
      state,
      downloadable: this.downloadable(agent, provider, state),
      running: job === undefined ? undefined : { step: job.step, elapsedMs: this.deps.now() - job.startedAt },
      failure: this.failures.get(provider),
    }
  }
}
