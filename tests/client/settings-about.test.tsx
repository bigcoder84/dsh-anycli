// @vitest-environment jsdom
/// <reference lib="dom" />

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PluginStatus } from '../../src/client/update-check.ts'
import { PLUGIN_VERSION, SETTINGS_ABOUT_STYLES, SettingsAbout } from '../../src/client/settings-about.tsx'

afterEach(() => {
  cleanup()
})

/** The repository's web page, from package.json's `repository.url` (`git+https://….git`). */
function packageRepositoryPage(): string {
  // Vitest runs from the repository root; under jsdom import.meta.url is not a file: URL.
  const manifest: unknown = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))
  const repository: unknown =
    typeof manifest === 'object' && manifest !== null && 'repository' in manifest ? manifest.repository : undefined
  const url: unknown =
    typeof repository === 'object' && repository !== null && 'url' in repository ? repository.url : undefined
  if (typeof url !== 'string') throw new Error('package.json: repository.url must be a string')
  return url.replace(/^git\+/, '').replace(/\.git$/, '')
}

describe('SettingsAbout', () => {
  it('shows the version, outside the build as a development build', () => {
    // Only the client build defines the version; tests run the source directly.
    expect(PLUGIN_VERSION).toBe('开发版')
    const { container } = render(<SettingsAbout />)
    expect(screen.getByText('开发版').parentElement?.textContent).toBe('版本开发版')
    expect(container.querySelectorAll('.dsh-anycli-about-pill')).toHaveLength(2)
    expect(SETTINGS_ABOUT_STYLES).toContain('.dsh-anycli-about')
  })

  // The pill is this plugin's own repository, the one package.json publishes to npm.
  it("links to this plugin's repository in a new window", () => {
    render(<SettingsAbout />)
    const link = screen.getByRole('link', { name: 'GitHub' })
    expect(packageRepositoryPage()).toBe('https://github.com/bigcoder84/dsh-anycli')
    expect(link.getAttribute('href')).toBe(packageRepositoryPage())
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
  })

  it('shows the version the 插件 page shows, which a stale local build would not', async () => {
    render(<SettingsAbout readStatus={() => Promise.resolve({ installed: '1.0.5' })} />)
    expect((await screen.findByText('v1.0.5')).parentElement?.textContent).toBe('版本v1.0.5')
    expect(screen.queryByRole('link', { name: /有新版本/ })).toBeNull()
  })

  it('turns the version pill into a link to a newer version', async () => {
    const url = 'https://github.com/bigcoder84/dsh-anycli/releases/tag/v1.0.6'
    const status = { installed: '1.0.5', update: { version: '1.0.6', url } }
    const { container } = render(<SettingsAbout readStatus={() => Promise.resolve(status)} />)
    const link = await screen.findByRole('link', { name: '有新版本 v1.0.6，查看更新说明' })
    expect(link.getAttribute('href')).toBe(url)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
    expect(link.getAttribute('title')).toBeNull()
    expect(link.textContent).toBe('版本v1.0.5↑ v1.0.6')
    expect(container.querySelectorAll('.dsh-anycli-about-pill')).toHaveLength(2)
  })

  it('keeps its own version while the plugin manager has not answered', async () => {
    const readStatus = vi.fn(() => Promise.resolve({}))
    render(<SettingsAbout readStatus={readStatus} />)
    await waitFor(() => {
      expect(readStatus).toHaveBeenCalled()
    })
    expect(screen.queryByRole('link', { name: /有新版本/ })).toBeNull()
    expect(screen.getByText('开发版').parentElement?.tagName).toBe('SPAN')
  })

  it('ignores an answer that arrives after the page closed', async () => {
    let resolve: (value: PluginStatus) => void = () => undefined
    const pending = new Promise<PluginStatus>((done) => {
      resolve = done
    })
    const { unmount } = render(<SettingsAbout readStatus={() => pending} />)
    unmount()
    resolve({ installed: '1.0.5' })
    await expect(pending).resolves.toEqual({ installed: '1.0.5' })
  })
})
