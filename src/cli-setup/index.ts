/**
 * The settings page's download button. `index.ts` hands in what the plugin already has (the
 * configured CLIs, how it starts a command, its login PATH and model catalog), and this wires
 * the download, the install and the version check onto it.
 * @module dsh-anycli/cli-setup
 */

import { isNpxCached, pinnedNpxSpec } from '../npx-cache.ts'
import type { CliCommand } from '../npx-cache.ts'
import type { CliAgentConfig } from '../session-registry.ts'
import { CliSetup } from './cli-setup.ts'
import { runCommand } from './run-command.ts'
import type { Spawn } from './run-command.ts'
import {
  DOWNLOAD_TIMEOUT_MS,
  downloadArgv,
  installArgv,
  readInstallState,
  stepFailure,
  VERSION_TIMEOUT_MS,
  versionArgv,
} from './setup-commands.ts'

export { CliSetup } from './cli-setup.ts'
export { registerCliSetupRoute } from './setup-route.ts'

const NO_SHELL = 'Windows 上请按这个 CLI 的官方说明手动安装'

/** What the plugin lends the setup. */
export interface SetupWiring {
  readonly agents: readonly CliAgentConfig[]
  readonly spawn: Spawn
  readonly platform: NodeJS.Platform
  /** Gives a command the environment and the Windows adjustments the CLI itself starts with. */
  readonly prepare: (argv: readonly string[], agent: CliAgentConfig) => CliCommand
  /** The directory commands run in, created when missing. */
  readonly cwd: () => Promise<string>
  /** npm's `_npx` directory, or undefined where it cannot be read. */
  readonly npxCache: string | undefined
  readonly refreshPath: (signal: AbortSignal) => Promise<void>
  readonly prepareModels: (provider: string) => void
  readonly warn: (message: string) => void
}

/**
 * @param wiring - what the plugin lends.
 * @returns the setup the settings page's route serves.
 */
export function createCliSetup(wiring: SetupWiring): CliSetup {
  const run = async (argv: readonly string[], agent: CliAgentConfig, timeoutMs: number, signal: AbortSignal) =>
    runCommand(wiring.spawn, { ...wiring.prepare(argv, agent), cwd: await wiring.cwd(), timeoutMs, signal })
  const argvOf = (agent: CliAgentConfig): readonly string[] => [agent.command, ...agent.args]
  return new CliSetup({
    agents: wiring.agents,
    npxSpec: (agent) => pinnedNpxSpec(argvOf(agent)),
    npxCached: (agent) => isNpxCached(argvOf(agent), wiring.npxCache),
    download: async (agent, signal) => {
      const spec = pinnedNpxSpec(argvOf(agent))
      return spec === undefined
        ? undefined
        : stepFailure(await run(downloadArgv(spec), agent, DOWNLOAD_TIMEOUT_MS, signal))
    },
    install: async (agent, signal) => {
      const argv = installArgv(agent.install?.command ?? '', wiring.platform)
      if (argv === undefined) return { message: NO_SHELL, detail: '' }
      return stepFailure(await run(argv, agent, DOWNLOAD_TIMEOUT_MS, signal))
    },
    check: async (agent, program, signal) => {
      const result = await run(versionArgv(program), agent, VERSION_TIMEOUT_MS, signal).catch(
        // A program that cannot start is one that is not installed, which is the answer.
        () => undefined,
      )
      return readInstallState(result, agent.install?.version ?? '')
    },
    refreshPath: wiring.refreshPath,
    prepareModels: wiring.prepareModels,
    now: () => Date.now(),
    warn: wiring.warn,
  })
}
