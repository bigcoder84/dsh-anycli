/**
 * Whether DSH's 插件 page offers a newer version of this plugin. The page asks the host's plugin
 * manager, so this asks the same one and picks by the same rule; asking anyone else (GitHub, npm
 * itself) announces versions the page cannot install, because the user's registry may be a mirror
 * that lags behind. A copy installed from a local directory has nothing to update from and is
 * never checked.
 * @module dsh-anycli/client/update-check
 */

import { PACKAGE_NAME } from './plugin-page.ts'

/** The installed copy as the plugin manager lists it, narrowed to what is read here. */
export interface InstalledBundle {
  readonly name: string
  readonly version?: string
  /** How the 插件 page updates it; absent when it cannot, as for a local directory. */
  readonly update?: 'registry' | 'git'
}

/** One version newer than the installed one, as the user's registry lists it. */
export interface ListedVersion {
  readonly version: string
  readonly prerelease: boolean
  /** Whether it declares a DSH bundle; one that does not cannot replace this plugin. */
  readonly bundle: boolean
  readonly deprecated?: string
  /** Present when it does not accept the running DSH version. */
  readonly incompatible?: unknown
}

/** Newer versions, newest first, or a refusal when no registry gave a usable answer. */
type VersionList =
  { readonly status: 'listed'; readonly versions: readonly ListedVersion[] } | { readonly status: 'refused' }

type RemoteAnswer<T> = { readonly ok: true; readonly value: T } | { readonly ok: false }

/** The host's plugin manager, narrowed to the two reads made here. */
export interface PluginManager {
  listBundles(options: { readonly names: readonly string[] }): Promise<RemoteAnswer<readonly InstalledBundle[]>>
  listVersions(name: string, options: Readonly<Record<string, never>>): Promise<RemoteAnswer<VersionList>>
}

/** A version the 插件 page offers to install over the current one. */
export interface AvailableUpdate {
  /** Without a leading `v`, e.g. `1.0.6`. */
  readonly version: string
  /** Its release page, which carries the notes. */
  readonly url: string
}

/** What the plugin manager says about this plugin; empty when it could not be asked. */
export interface PluginStatus {
  /** The version the 插件 page shows. */
  readonly installed?: string
  readonly update?: AvailableUpdate
}

export type ReadPluginStatus = () => Promise<PluginStatus>

// The release workflow publishes to npm and creates this page from the same tag.
const RELEASE_PAGE_PREFIX = 'https://github.com/bigcoder84/dsh-anycli/releases/tag/v'

/** The same choice the 插件 page makes for its 更新 button, so the two never disagree. */
function offeredVersion(list: VersionList): string | undefined {
  if (list.status !== 'listed') return undefined
  return list.versions.find(
    (version) =>
      version.bundle && version.incompatible === undefined && version.deprecated === undefined && !version.prerelease,
  )?.version
}

/**
 * Ask the plugin manager which version is installed and whether a newer one can be installed.
 * @param manager - the host's plugin manager.
 * @returns the status; without `update` when there is none or the registry could not be read.
 */
export async function readPluginStatus(manager: PluginManager): Promise<PluginStatus> {
  try {
    const bundles = await manager.listBundles({ names: [PACKAGE_NAME] })
    const own = bundles.ok ? bundles.value.find((bundle) => bundle.name === PACKAGE_NAME) : undefined
    if (own?.version === undefined) return {}
    const installed = own.version
    if (own.update !== 'registry') return { installed }
    const answer = await manager.listVersions(PACKAGE_NAME, {})
    const version = answer.ok ? offeredVersion(answer.value) : undefined
    return version === undefined
      ? { installed }
      : { installed, update: { version, url: `${RELEASE_PAGE_PREFIX}${version}` } }
  } catch (_error: unknown) {
    // The host went away mid-call: nothing the user can act on here, and the next check asks again.
    return {}
  }
}

/** Reads the plugin's status through whichever plugin manager is up. */
export interface PluginUpdates {
  /** Use this plugin manager until the returned function is called. */
  attach(manager: PluginManager): () => void
  /** Empty while no plugin manager is attached. */
  readonly read: ReadPluginStatus
}

/** @returns a reader with no plugin manager attached yet. */
export function createPluginUpdates(): PluginUpdates {
  let manager: PluginManager | undefined
  return {
    attach: (next) => {
      manager = next
      return () => {
        manager = undefined
      }
    },
    read: () => (manager === undefined ? Promise.resolve({}) : readPluginStatus(manager)),
  }
}

/** The parts of the harness's client context this needs. */
export interface PluginManagerContext {
  inject(
    deps: ['remote', 'remote.pluginManager'],
    apply: (child: {
      readonly remote?: { readonly pluginManager?: PluginManager }
      effect(run: () => () => void, label?: string): void
    }) => void,
  ): void
}

/**
 * Run something for as long as the host's plugin manager is up. It arrives after this plugin and
 * can come and go with the connection.
 * @param ctx - the plugin's client context.
 * @param run - started with the plugin manager; returns what stops it.
 */
export function followPluginManager(ctx: PluginManagerContext, run: (manager: PluginManager) => () => void): void {
  ctx.inject(['remote', 'remote.pluginManager'], (child) => {
    child.effect(() => {
      const manager = child.remote?.pluginManager
      return manager === undefined ? () => undefined : run(manager)
    }, 'anycli: plugin manager')
  })
}
