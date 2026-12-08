import { describe, expect, it } from 'vitest'
import { runCommand } from '../../src/cli-setup/run-command.ts'
import { fakeSpawn } from './fake-spawn.ts'

const SPEC = { argv: ['grok', '--version'], env: { PATH: '/bin' }, cwd: '/tmp/probe', timeoutMs: 1_000 }

describe('runCommand', () => {
  it('runs the command with nothing on stdin and collects both streams', async () => {
    const { spawn, specs } = fakeSpawn(() => ({ exitCode: 0, stdout: 'grok 2.0.15\n', stderr: 'note\n' }))
    expect(await runCommand(spawn, SPEC)).toEqual({
      exitCode: 0,
      stdout: 'grok 2.0.15\n',
      stderr: 'note\n',
      timedOut: false,
    })
    expect(specs[0]).toMatchObject({ argv: ['grok', '--version'], cwd: '/tmp/probe', env: { PATH: '/bin' } })
    expect(specs[0]?.stdio.stdin).toBe('ignore')
  })

  it('reports a non-zero exit instead of throwing', async () => {
    const { spawn } = fakeSpawn(() => ({ exitCode: 1, stderr: 'npm error 404' }))
    expect(await runCommand(spawn, SPEC)).toMatchObject({ exitCode: 1, stderr: 'npm error 404', timedOut: false })
  })

  it('stops a command that outlives its deadline and says it ran out of time', async () => {
    const { spawn } = fakeSpawn(() => ({ hang: true }))
    expect(await runCommand(spawn, { ...SPEC, timeoutMs: 5 })).toMatchObject({ exitCode: null, timedOut: true })
  })

  it('stops when the caller gives up, which is not a timeout', async () => {
    const { spawn } = fakeSpawn(() => ({ hang: true }))
    const controller = new AbortController()
    const running = runCommand(spawn, { ...SPEC, signal: controller.signal })
    controller.abort()
    expect(await running).toMatchObject({ exitCode: null, timedOut: false })
  })

  it('rejects when the program cannot start', async () => {
    const { spawn } = fakeSpawn(() => ({ startError: new Error('spawn grok ENOENT') }))
    await expect(runCommand(spawn, SPEC)).rejects.toThrow('ENOENT')
  })
})
