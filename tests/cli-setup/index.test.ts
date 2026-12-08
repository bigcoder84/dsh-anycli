import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCliSetup } from '../../src/cli-setup/index.ts'
import type { SetupWiring } from '../../src/cli-setup/index.ts'
import type { CliAgentConfig } from '../../src/session-registry.ts'
import { fakeSpawn } from './fake-spawn.ts'
import type { FakeRun } from './fake-spawn.ts'

const PI: CliAgentConfig = {
  id: 'pi',
  name: 'PI CLI',
  command: 'npx',
  args: ['-y', 'pi-acp@0.0.34'],
  env: {},
  install: { command: 'npm install -g pi-coding-agent', check: 'pi', version: '' },
}
const GROK: CliAgentConfig = {
  id: 'grok',
  name: 'Grok Build',
  command: 'grok',
  args: ['agent', 'stdio'],
  env: {},
  install: { command: 'curl -fsSL https://x.ai/cli/install.sh | bash', check: '', version: String.raw`\[unified\]` },
}

/** pi-acp@0.0.34's slot in npx's cache, laid out the way npx leaves it. */
const PI_KEY = '07f9806484535e7b'

let cache: string

function cachePi(): void {
  const modules = join(cache, PI_KEY, 'node_modules')
  const write = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  }
  write(
    join(modules, 'pi-acp', 'package.json'),
    JSON.stringify({ name: 'pi-acp', version: '0.0.34', bin: { 'pi-acp': 'x.js' } }),
  )
  write(join(modules, '.bin', 'pi-acp'), '')
  write(join(modules, '.package-lock.json'), '{}')
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

function wired(answer: (argv: readonly string[]) => FakeRun, platform: NodeJS.Platform = 'darwin') {
  const { spawn, specs } = fakeSpawn((spec) => answer(spec.argv))
  const wiring: SetupWiring = {
    agents: [PI, GROK],
    spawn,
    platform,
    prepare: (argv, agent) => ({ argv, env: { ...agent.env, PATH: '/login/bin' } }),
    cwd: () => Promise.resolve('/home/.dsh/anycli/model-probe'),
    npxCache: cache,
    refreshPath: vi.fn(() => Promise.resolve()),
    prepareModels: vi.fn(),
    warn: vi.fn(),
  }
  return { setup: createCliSetup(wiring), specs, wiring }
}

const stateOf = (setup: ReturnType<typeof wired>['setup'], id: string) =>
  setup.list().find((entry) => entry.id === id)?.state

beforeEach(() => {
  cache = mkdtempSync(join(tmpdir(), 'npx-cache-'))
})
afterEach(() => {
  rmSync(cache, { recursive: true, force: true })
})

describe('createCliSetup', () => {
  it('checks programs on the CLI environment, and finds none that cannot start', async () => {
    const { setup, specs } = wired((argv) =>
      argv[0] === 'grok' ? { stdout: 'grok 2.0.15 [unified]' } : { startError: new Error('ENOENT') },
    )
    await setup.detect()
    expect(specs.map((spec) => spec.argv)).toEqual([
      ['pi', '--version'],
      ['grok', '--version'],
    ])
    expect(specs[0]).toMatchObject({ cwd: '/home/.dsh/anycli/model-probe', env: { PATH: '/login/bin' } })
    expect(stateOf(setup, 'cli-grok')).toBe('ready')
    expect(stateOf(setup, 'cli-pi')).toBe('missing')
  })

  it('installs through the shell, then downloads the pinned package with npx alone', async () => {
    let piThere = false
    const { setup, specs, wiring } = wired((argv) => {
      if (argv[0] === '/bin/sh') piThere = true
      if (argv[0] === 'pi') return piThere ? { stdout: '1.4.0' } : { startError: new Error('ENOENT') }
      if (argv[0] === 'npx') cachePi()
      return { exitCode: 0 }
    })
    await setup.detect()
    setup.act('cli-pi', 'download')
    await vi.waitFor(() => {
      expect(stateOf(setup, 'cli-pi')).toBe('ready')
    })
    expect(specs.map((spec) => spec.argv)).toContainEqual(['/bin/sh', '-c', 'npm install -g pi-coding-agent'])
    expect(specs.map((spec) => spec.argv)).toContainEqual(['npx', '-y', '-p', 'pi-acp@0.0.34', 'node', '-e', ''])
    expect(wiring.prepareModels).toHaveBeenCalledWith('cli-pi')
  })

  it("reports the installer's reason when it fails", async () => {
    const { setup } = wired((argv) =>
      argv[0] === '/bin/sh'
        ? { exitCode: 35, stderr: 'curl: (35) SSL_ERROR_SYSCALL' }
        : { startError: new Error('ENOENT') },
    )
    await setup.detect()
    setup.act('cli-grok', 'download')
    await settled()
    expect(setup.list().find((entry) => entry.id === 'cli-grok')?.failure?.message).toBe('curl: (35) SSL_ERROR_SYSCALL')
  })

  it('leaves installing to the user on Windows', async () => {
    const { setup, specs } = wired(() => ({ startError: new Error('ENOENT') }), 'win32')
    await setup.detect()
    setup.act('cli-grok', 'download')
    await settled()
    expect(setup.list().find((entry) => entry.id === 'cli-grok')?.failure?.message).toContain('Windows')
    expect(specs.some((spec) => spec.argv[0] === '/bin/sh')).toBe(false)
  })
})
