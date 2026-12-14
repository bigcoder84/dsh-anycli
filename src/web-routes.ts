/**
 * The plugin's routes on the harness's web server: the 变更 panel's git routes, the composer's
 * (modes, context meter, background tasks, ghost text), the settings page's (CLI switches, CLI
 * setup, commit message) and the quota rings'. Taken as optional dependencies: a harness
 * without a web server (a headless run) still gets the CLIs, just not these backends.
 * @module dsh-anycli/web-routes
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-subprocess'
import { registerBackgroundRoutes } from './background-route.ts'
import { registerCliSetupRoute } from './cli-setup/index.ts'
import type { CliSetup } from './cli-setup/index.ts'
import type { CliSwitchBridge } from './cli-switch-bridge.ts'
import { registerCliSwitchRoute } from './cli-switch-routes.ts'
import { registerCommitMessageRoute } from './commit/commit-route.ts'
import type { CommitRouteDeps } from './commit/commit-route.ts'
import { registerContextRoute } from './context-route.ts'
import { gitHandler, registerGitRoutes } from './git/git-routes.ts'
import type { GitWebServer } from './git/git-routes.ts'
import type { HomeFile } from './home-file.ts'
import { modeRoutes } from './mode-bridge.ts'
import { registerModeRoute } from './mode-routes.ts'
import type { CliModelCatalog } from './model-catalog.ts'
import type { RouteConnection } from './route-auth.ts'
import type { CliSessionRegistry } from './session-registry.ts'
import { registerSuggestionRoute } from './suggestion-route.ts'
import type { SuggestionSettings } from './suggestion-settings.ts'
import { registerUsageRoutes } from './usage/index.ts'
import type { UsageConnection } from './usage/index.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** The harness's web server and its trust checks, narrowed to what the routes use. */
    webServer: GitWebServer
    connection: RouteConnection & UsageConnection
  }
}

const USAGE_SETTINGS_FILE = 'provider-usage.json'

/** What the routes serve, owned by the plugin's service. */
export interface WebRouteDeps {
  readonly registry: CliSessionRegistry
  readonly catalog: CliModelCatalog
  readonly switches: CliSwitchBridge
  readonly setup: CliSetup
  readonly suggestions: SuggestionSettings
  /** One of the plugin's small settings files in its home. */
  readonly readHomeFile: (name: string) => HomeFile
  readonly commitRouteDeps: (child: Context) => CommitRouteDeps
}

type Registration = readonly [label: string, register: () => () => void]

/** In the order they were added, which is the order they register in. */
function routesOf(child: Context, deps: WebRouteDeps): readonly Registration[] {
  const { webServer, connection } = child
  const { registry, catalog, suggestions } = deps
  const warn = (message: string): void => child.logger.warn(message)
  const git = gitHandler((spec) => child.subprocess.spawn(spec), connection, warn)
  const usage = (): (() => void) => {
    const { text, readFailed, file } = deps.readHomeFile(USAGE_SETTINGS_FILE)
    const settings = { text, readFailed, write: (next: string) => file.write(next) }
    return registerUsageRoutes(webServer, connection, { settings, warn })
  }
  return [
    ['anycli: git routes', () => registerGitRoutes(webServer, git)],
    ['anycli: mode route', () => registerModeRoute(webServer, modeRoutes({ registry, catalog }), connection, warn)],
    ['anycli: CLI switch route', () => registerCliSwitchRoute(webServer, deps.switches, connection, warn)],
    ['anycli: CLI setup route', () => registerCliSetupRoute(webServer, deps.setup, connection, warn)],
    [
      'anycli: commit message route',
      () => registerCommitMessageRoute(webServer, deps.commitRouteDeps(child), connection),
    ],
    ['anycli: context route', () => registerContextRoute(webServer, registry, connection)],
    ['anycli: background routes', () => registerBackgroundRoutes(webServer, registry, connection)],
    [
      'anycli: suggestion route',
      () => registerSuggestionRoute(webServer, { sessions: registry, settings: suggestions, warn }, connection),
    ],
    ['anycli: usage routes', usage],
  ]
}

/**
 * Serve every route once the harness provides a web server, each as an effect of its own so
 * the routes come and go with the server.
 * @param ctx - the plugin's context.
 * @param deps - what the routes serve.
 */
export function serveWebRoutes(ctx: Context, deps: WebRouteDeps): void {
  ctx.inject(['webServer', 'connection'], (child) => {
    for (const [label, register] of routesOf(child, deps)) child.effect(register, label)
  })
}
