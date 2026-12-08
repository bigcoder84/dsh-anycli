import { describe, expect, it, vi } from 'vitest'
import { CliSetup, programOf } from '../../src/cli-setup/cli-setup.ts'
import type { CliSetupDeps } from '../../src/cli-setup/cli-setup.ts'
import type { InstallState } from '../../src/cli-setup/setup-commands.ts'
import type { CliAgentConfig } from '../../src/session-registry.ts'

const agent = (id: string, command: string, install?: Partial<CliAgentConfig['install']>): CliAgentConfig => ({
  id,
  name: id,
  command,
  args: command === 'npx' ? ['-y', `${id}-acp@1.0.0`] : ['acp'],
  env: {},
  ...(install === undefined ? {} : { install: { command: '', check: '', version: '', ...install } }),
})

const CLAUDE = agent('claude', 'npx')
const PI = agent('pi', 'npx', { command: 'npm install -g pi', check: 'pi' })
const GROK = agent('grok', 'grok', { command: 'curl … | bash', version: String.raw`\[unified\]` })
const MINE = agent('mine', 'my-cli')

const READY: InstallState = { found: true, versionOk: true }
const MISSING: InstallState = { found: false, versionOk: false }

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

function harness(overrides: Partial<CliSetupDeps> = {}, installed: Record<string, InstallState> = {}) {
  let clock = 1_000
  const cached = new Set<string>()
  const programs = new Map<string, InstallState>(Object.entries(installed))
  const deps: CliSetupDeps = {
    agents: [CLAUDE, PI, GROK, MINE],
    npxSpec: (cli) => (cli.command === 'npx' ? `${cli.id}-acp@1.0.0` : undefined),
    npxCached: (cli) => cached.has(cli.id),
    download: vi.fn((cli: CliAgentConfig) => {
      cached.add(cli.id)
      return Promise.resolve(undefined)
    }),
    install: vi.fn((cli: CliAgentConfig) => {
      programs.set(programOf(cli) ?? '', READY)
      return Promise.resolve(undefined)
    }),
    check: vi.fn((_cli: CliAgentConfig, program: string) => Promise.resolve(programs.get(program) ?? MISSING)),
    refreshPath: vi.fn(() => Promise.resolve()),
    prepareModels: vi.fn(),
    now: () => clock,
    warn: vi.fn(),
    ...overrides,
  }
  const tick = (ms: number) => {
    clock += ms
  }
  return { setup: new CliSetup(deps), deps, tick, programs }
}

const entry = (setup: CliSetup, id: string) => setup.list().find((candidate) => candidate.id === id)
const states = (setup: CliSetup) =>
  setup.list().map((candidate) => [candidate.id, candidate.state, candidate.downloadable])

describe('programOf', () => {
  it('names the program a CLI needs on the PATH, if any', () => {
    expect(programOf(PI)).toBe('pi')
    expect(programOf(GROK)).toBe('grok')
    expect(programOf(CLAUDE)).toBeUndefined()
  })
})

describe('CliSetup', () => {
  it('reads npx packages from the cache at once, and programs once checked', async () => {
    const { setup, deps } = harness({}, { grok: READY })
    expect(states(setup)).toEqual([
      ['cli-claude', 'missing', true],
      ['cli-pi', 'checking', false],
      ['cli-grok', 'checking', false],
      ['cli-mine', 'checking', false],
    ])
    await setup.detect()
    expect(states(setup)).toEqual([
      ['cli-claude', 'missing', true],
      ['cli-pi', 'missing', true],
      ['cli-grok', 'ready', false],
      // Nothing configured to install it, so the button would have nothing to do.
      ['cli-mine', 'missing', false],
    ])
    expect(deps.check).toHaveBeenCalledWith(GROK, 'grok', expect.any(AbortSignal))
    expect(deps.prepareModels).not.toHaveBeenCalled()
  })

  it('downloads a package, showing the step and its time, then prepares the model menu', async () => {
    let finish = () => undefined as void
    const { setup, deps, tick } = harness({
      download: () =>
        new Promise((resolve) => {
          finish = () => {
            resolve(undefined)
          }
        }),
    })
    expect(setup.act('cli-claude', 'download')).toBe(true)
    tick(42_000)
    expect(entry(setup, 'cli-claude')?.running).toEqual({ step: 'download', elapsedMs: 42_000 })
    finish()
    await settled()
    expect(entry(setup, 'cli-claude')?.running).toBeUndefined()
    expect(deps.prepareModels).toHaveBeenCalledWith('cli-claude')
  })

  it('installs the program an adapter needs, reads the PATH again, then downloads the adapter', async () => {
    const { setup, deps } = harness()
    await setup.detect()
    setup.act('cli-pi', 'download')
    await settled()
    expect(deps.install).toHaveBeenCalledWith(PI, expect.any(AbortSignal))
    expect(deps.refreshPath).toHaveBeenCalled()
    expect(deps.download).toHaveBeenCalledWith(PI, expect.any(AbortSignal))
    expect(entry(setup, 'cli-pi')).toMatchObject({ state: 'ready', downloadable: false, failure: undefined })
  })

  it('reinstalls a program in a version that will not do', async () => {
    const { setup, deps, programs } = harness({}, { grok: { found: true, versionOk: false } })
    await setup.detect()
    expect(entry(setup, 'cli-grok')).toMatchObject({ state: 'outdated', downloadable: true })
    programs.set('grok', READY)
    setup.act('cli-grok', 'download')
    await settled()
    expect(deps.install).toHaveBeenCalledWith(GROK, expect.any(AbortSignal))
    expect(entry(setup, 'cli-grok')?.state).toBe('ready')
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('says why an install failed, and downloads nothing after it', async () => {
    const { setup, deps } = harness({
      install: () => Promise.resolve({ message: 'SSL_ERROR_SYSCALL', detail: 'curl: (35)' }),
    })
    await setup.detect()
    setup.act('cli-pi', 'download')
    await settled()
    expect(entry(setup, 'cli-pi')?.failure).toEqual({ message: 'SSL_ERROR_SYSCALL', detail: 'curl: (35)' })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('says when an install ends without the program in reach, or in the right version', async () => {
    const lost = harness({ install: () => Promise.resolve(undefined) })
    await lost.setup.detect()
    lost.setup.act('cli-grok', 'download')
    await settled()
    expect(entry(lost.setup, 'cli-grok')?.failure?.message).toBe('安装完成，但还是找不到 grok，请重启 DSH 后再看')
    const old = harness({ install: () => Promise.resolve(undefined) }, { grok: { found: true, versionOk: false } })
    await old.setup.detect()
    old.setup.act('cli-grok', 'download')
    await settled()
    expect(entry(old.setup, 'cli-grok')?.failure?.message).toBe('安装完成，但 grok 的版本还是不对')
  })

  it('says why a download failed, and leaves the model menu alone', async () => {
    const { setup, deps } = harness({ download: () => Promise.resolve({ message: 'code E404', detail: '' }) })
    setup.act('cli-claude', 'download')
    await settled()
    expect(entry(setup, 'cli-claude')?.failure?.message).toBe('code E404')
    expect(deps.prepareModels).not.toHaveBeenCalled()
  })

  it('stops a download when cancelled, without calling it a failure', async () => {
    const { setup, deps } = harness({
      install: (_cli, signal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            resolve({ message: 'killed', detail: '' })
          })
        }),
    })
    await setup.detect()
    setup.act('cli-pi', 'download')
    expect(entry(setup, 'cli-pi')?.running?.step).toBe('install')
    setup.act('cli-pi', 'cancel')
    await settled()
    expect(entry(setup, 'cli-pi')).toMatchObject({ running: undefined, failure: undefined })
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('runs one job per CLI, a new download clearing the last failure, and turns down unknown CLIs', async () => {
    const download = vi.fn(() => Promise.resolve({ message: 'offline', detail: '' }))
    const { setup } = harness({ download })
    setup.act('cli-claude', 'download')
    setup.act('cli-claude', 'download')
    await settled()
    expect(download).toHaveBeenCalledTimes(1)
    expect(entry(setup, 'cli-claude')?.failure?.message).toBe('offline')
    setup.act('cli-claude', 'download')
    expect(entry(setup, 'cli-claude')?.failure).toBeUndefined()
    expect(setup.act('cli-nope', 'download')).toBe(false)
  })

  it('treats a check that throws as a program not found, and logs it', async () => {
    const { setup, deps } = harness({ check: () => Promise.reject(new Error('boom')) })
    await setup.detect()
    expect(entry(setup, 'cli-grok')?.state).toBe('missing')
    expect(deps.warn).toHaveBeenCalledWith(expect.stringContaining('boom'))
  })

  it('reports a job that throws as its failure', async () => {
    const { setup } = harness({ download: () => Promise.reject(new Error('spawn npx ENOENT')) })
    setup.act('cli-claude', 'download')
    await settled()
    expect(entry(setup, 'cli-claude')?.failure).toEqual({ message: 'spawn npx ENOENT', detail: '' })
  })

  it("cannot tell a package is downloaded without npx's cache, but can still fetch a pinned one", () => {
    const { setup } = harness({
      agents: [CLAUDE, agent('loose', 'npx')],
      npxCached: () => undefined,
      npxSpec: (cli) => (cli.id === 'claude' ? 'claude-acp@1.0.0' : undefined),
    })
    expect(states(setup)).toEqual([
      ['cli-claude', 'unknown', true],
      ['cli-loose', 'unknown', false],
    ])
  })
})
