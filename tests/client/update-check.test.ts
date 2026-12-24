import { describe, expect, it, vi } from 'vitest'
import { PACKAGE_NAME } from '../../src/client/plugin-page.ts'
import { createPluginUpdates, followPluginManager, readPluginStatus } from '../../src/client/update-check.ts'
import type {
  InstalledBundle,
  ListedVersion,
  PluginManager,
  PluginManagerContext,
} from '../../src/client/update-check.ts'

const NPM: InstalledBundle = { name: PACKAGE_NAME, version: '1.0.4', update: 'registry' }
const pageOf = (version: string): string => `https://github.com/bigcoder84/dsh-anycli/releases/tag/v${version}`
const listed = (version: string, over: Partial<ListedVersion> = {}): ListedVersion => ({
  version,
  prerelease: false,
  bundle: true,
  ...over,
})

/** DSH's plugin manager holding one copy of this plugin, whose registry lists `versions` above it. */
function managerWith(bundle: InstalledBundle | undefined, versions: readonly ListedVersion[] = []) {
  return {
    listBundles: vi.fn<PluginManager['listBundles']>(async () => ({
      ok: true,
      value: bundle === undefined ? [] : [bundle],
    })),
    listVersions: vi.fn<PluginManager['listVersions']>(async () => ({
      ok: true,
      value: { status: 'listed', versions },
    })),
  }
}

describe('readPluginStatus', () => {
  it('offers the version the 插件 page offers for a copy installed from npm', async () => {
    const manager = managerWith(NPM, [listed('1.0.6'), listed('1.0.5')])
    await expect(readPluginStatus(manager)).resolves.toEqual({
      installed: '1.0.4',
      update: { version: '1.0.6', url: pageOf('1.0.6') },
    })
    expect(manager.listBundles).toHaveBeenCalledWith({ names: [PACKAGE_NAME] })
    expect(manager.listVersions).toHaveBeenCalledWith(PACKAGE_NAME, {})
  })

  it('never looks for versions of a copy installed from a local directory', async () => {
    const manager = managerWith({ name: PACKAGE_NAME, version: '1.0.5' }, [listed('1.0.6')])
    await expect(readPluginStatus(manager)).resolves.toEqual({ installed: '1.0.5' })
    expect(manager.listVersions).not.toHaveBeenCalled()
  })

  it('leaves a copy pinned to a Git commit alone, which has no versions to list', async () => {
    const manager = managerWith({ ...NPM, update: 'git' }, [listed('1.0.6')])
    await expect(readPluginStatus(manager)).resolves.toEqual({ installed: '1.0.4' })
    expect(manager.listVersions).not.toHaveBeenCalled()
  })

  // A mirror can lag behind npm, and GitHub has the release first; the page then has nothing to offer.
  it('offers nothing while the registry has no newer version', async () => {
    await expect(readPluginStatus(managerWith(NPM))).resolves.toEqual({ installed: '1.0.4' })
  })

  it('passes over versions the 插件 page does not offer to install', async () => {
    const skipped = [
      listed('2.0.0', { incompatible: { runtimeVersion: '0.3.0' } }),
      listed('1.1.0-beta.1', { prerelease: true }),
      listed('1.0.8', { deprecated: 'broken' }),
      listed('1.0.7', { bundle: false }),
    ]
    await expect(readPluginStatus(managerWith(NPM, skipped))).resolves.toEqual({ installed: '1.0.4' })
    await expect(readPluginStatus(managerWith(NPM, [...skipped, listed('1.0.5')]))).resolves.toMatchObject({
      update: { version: '1.0.5' },
    })
  })

  it('offers nothing when the registry cannot be read', async () => {
    const refused = managerWith(NPM)
    refused.listVersions.mockResolvedValueOnce({ ok: true, value: { status: 'refused' } })
    await expect(readPluginStatus(refused)).resolves.toEqual({ installed: '1.0.4' })
    refused.listVersions.mockResolvedValueOnce({ ok: false })
    await expect(readPluginStatus(refused)).resolves.toEqual({ installed: '1.0.4' })
  })

  it('knows nothing when the plugin manager does not list the plugin or does not answer', async () => {
    await expect(readPluginStatus(managerWith(undefined))).resolves.toEqual({})
    await expect(readPluginStatus(managerWith({ name: PACKAGE_NAME }))).resolves.toEqual({})
    const failing = managerWith(NPM)
    failing.listBundles.mockResolvedValueOnce({ ok: false })
    await expect(readPluginStatus(failing)).resolves.toEqual({})
    failing.listBundles.mockRejectedValueOnce(new Error('disconnected'))
    await expect(readPluginStatus(failing)).resolves.toEqual({})
  })
})

describe('createPluginUpdates', () => {
  it('reads through the plugin manager only while it is attached', async () => {
    const updates = createPluginUpdates()
    await expect(updates.read()).resolves.toEqual({})
    const detach = updates.attach(managerWith(NPM))
    await expect(updates.read()).resolves.toEqual({ installed: '1.0.4' })
    detach()
    await expect(updates.read()).resolves.toEqual({})
  })
})

describe('followPluginManager', () => {
  function context(manager: PluginManager | undefined) {
    const effects: (() => void)[] = []
    const inject = vi.fn<PluginManagerContext['inject']>((_deps, apply) => {
      apply({
        ...(manager === undefined ? {} : { remote: { pluginManager: manager } }),
        effect: (run) => {
          effects.push(run())
        },
      })
    })
    return { inject, effects }
  }

  it('runs while the plugin manager is up, and stops with it', () => {
    const manager = managerWith(NPM)
    const ctx = context(manager)
    const stop = vi.fn()
    const run = vi.fn(() => stop)
    followPluginManager(ctx, run)
    expect(ctx.inject.mock.calls[0]?.[0]).toEqual(['remote', 'remote.pluginManager'])
    expect(run).toHaveBeenCalledWith(manager)
    for (const dispose of ctx.effects) dispose()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('does nothing when the service carries no plugin manager', () => {
    const run = vi.fn(() => () => undefined)
    const ctx = context(undefined)
    followPluginManager(ctx, run)
    expect(run).not.toHaveBeenCalled()
    for (const dispose of ctx.effects) dispose()
  })
})
