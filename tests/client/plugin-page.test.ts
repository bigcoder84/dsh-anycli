import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { PACKAGE_NAME, registerPluginPage } from '../../src/client/plugin-page.ts'
import type { PluginPageContext } from '../../src/client/plugin-page.ts'

/** A context that hands over `pluginNavigation` when `up` is called, and takes it back on `down`. */
function host() {
  const openBundle = vi.fn<(packageName: string) => void>()
  const disposers: (() => void)[] = []
  let apply: Parameters<PluginPageContext['inject']>[1] | undefined
  const ctx: PluginPageContext = {
    inject: (_deps, next) => {
      apply = next
    },
  }
  return {
    ctx,
    openBundle,
    up: () => {
      apply?.({ pluginNavigation: { openBundle }, effect: (run) => disposers.push(run()) })
    },
    down: () => {
      for (const dispose of disposers.splice(0)) dispose()
    },
  }
}

describe('registerPluginPage', () => {
  it("opens this plugin's page while the plugin manager is up", () => {
    const h = host()
    const open = registerPluginPage(h.ctx)
    expect(open()).toBe(false)
    h.up()
    expect(open()).toBe(true)
    expect(h.openBundle).toHaveBeenCalledWith(PACKAGE_NAME)
    h.down()
    expect(open()).toBe(false)
    expect(h.openBundle).toHaveBeenCalledOnce()
  })

  it('names the package the 插件 panel lists the plugin under', () => {
    const manifest: unknown = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
    const name = typeof manifest === 'object' && manifest !== null && 'name' in manifest ? manifest.name : undefined
    expect(PACKAGE_NAME).toBe(name)
  })
})
