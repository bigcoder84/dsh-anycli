// @vitest-environment jsdom
/// <reference lib="dom" />

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCliPrefs } from '../../src/client/cli-prefs.ts'
import type { CliPrefsStorage } from '../../src/client/cli-prefs.ts'
import { CliPrefsSection } from '../../src/client/cli-prefs-section.tsx'
import type { CliSetupApi, CliSetupEntry } from '../../src/client/cli-setup-api.ts'
import { createCliSetup } from '../../src/client/cli-setup.ts'
import type { CliSwitchApi, CliSwitchEntry, CliSwitchReply } from '../../src/client/cli-switch-api.ts'
import { createCliSwitches } from '../../src/client/cli-switches.ts'

function memoryStorage(): CliPrefsStorage {
  let items: Readonly<Record<string, string>> = {}
  return {
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => {
      items = { ...items, [key]: value }
    },
  }
}

const SWITCHES: readonly CliSwitchEntry[] = [
  { id: 'cli-claude', label: 'Claude Code', enabled: true },
  { id: 'cli-pi', label: 'PI CLI', enabled: false },
  { id: 'cli-grok', label: 'Grok Build', enabled: true },
  { id: 'cli-omp', label: 'OMP CLI', enabled: false },
]

const SETUP: readonly CliSetupEntry[] = [
  { id: 'cli-claude', state: 'ready', downloadable: false },
  { id: 'cli-pi', state: 'missing', downloadable: true },
  {
    id: 'cli-grok',
    state: 'outdated',
    downloadable: true,
    failure: {
      message: 'curl: (35) SSL_ERROR_SYSCALL',
      detail: 'curl: (35) SSL_ERROR_SYSCALL in connection to x.ai:443',
    },
  },
  { id: 'cli-omp', state: 'missing', downloadable: true, running: { step: 'install', elapsedMs: 65_000 } },
]

function harness(setupApi: Partial<CliSetupApi> = {}) {
  const prefs = createCliPrefs(memoryStorage())
  prefs.remember([{ id: 'deepseek-official', label: 'DeepSeek' }])
  const reply = (): CliSwitchReply => ({ clis: SWITCHES, saved: true })
  const switchApi: CliSwitchApi = {
    read: vi.fn(() => Promise.resolve(reply())),
    set: vi.fn(() => Promise.resolve(reply())),
    adopt: vi.fn(() => Promise.resolve(reply())),
  }
  const api: CliSetupApi = {
    read: vi.fn(() => Promise.resolve(SETUP)),
    detect: vi.fn(() => Promise.resolve(SETUP)),
    act: vi.fn(() => Promise.resolve(SETUP)),
    ...setupApi,
  }
  const setup = createCliSetup(api)
  render(<CliPrefsSection prefs={prefs} switches={createCliSwitches(switchApi, () => [])} setup={setup} />)
  return { api }
}

const row = async (name: string) => within(await screen.findByRole('listitem', { name }))

afterEach(() => {
  cleanup()
})

describe('CliPrefsSection with downloads', () => {
  it('checks the CLIs when it opens, and shows a ready CLI as ready, with no button', async () => {
    const { api } = harness()
    expect(await (await row('Claude Code')).findByText('已就绪')).toBeDefined()
    expect(api.detect).toHaveBeenCalled()
    expect((await row('Claude Code')).queryByRole('button', { name: /下载|重试|取消/ })).toBeNull()
    expect((await row('DeepSeek')).queryByText(/已就绪|未下载/)).toBeNull()
  })

  it('downloads a CLI that is missing, from an icon button whose words are its tooltip', async () => {
    const { api } = harness()
    await (await row('PI CLI')).findByText('未下载')
    const download = (await row('PI CLI')).getByRole('button', { name: '下载 PI CLI' })
    expect(download.textContent).toBe('')
    expect(download.querySelector('[data-icon="download"]')).not.toBeNull()
    expect(download.parentElement?.getAttribute('data-tooltip')).toBe('下载')
    await userEvent.setup().click(download)
    expect(api.act).toHaveBeenCalledWith('cli-pi', 'download')
  })

  it('says why a download failed in one line, with the whole output as its tooltip, and retries', async () => {
    const { api } = harness()
    const status = await (await row('Grok Build')).findByText('下载失败：curl: (35) SSL_ERROR_SYSCALL')
    expect(status.getAttribute('title')).toBe('curl: (35) SSL_ERROR_SYSCALL in connection to x.ai:443')
    const retry = (await row('Grok Build')).getByRole('button', { name: '重试 Grok Build' })
    expect(retry.querySelector('[data-icon="refresh"]')).not.toBeNull()
    await userEvent.setup().click(retry)
    expect(api.act).toHaveBeenCalledWith('cli-grok', 'download')
  })

  it('times a running install and cancels it', async () => {
    const { api } = harness()
    expect(await (await row('OMP CLI')).findByText('正在安装… 1:05')).toBeDefined()
    const cancel = (await row('OMP CLI')).getByRole('button', { name: '取消 OMP CLI' })
    expect(cancel.querySelector('[data-icon="close"]')).not.toBeNull()
    fireEvent.click(cancel)
    expect(api.act).toHaveBeenCalledWith('cli-omp', 'cancel')
  })

  it('says why the download state could not be read', async () => {
    harness({ detect: () => Promise.reject(new Error('读取 CLI 下载状态失败（HTTP 502）')) })
    expect(await screen.findByText('读取 CLI 下载状态失败（HTTP 502）')).toBeDefined()
  })
})
