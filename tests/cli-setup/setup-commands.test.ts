import { describe, expect, it } from 'vitest'
import {
  downloadArgv,
  installArgv,
  NOT_FOUND,
  readInstallState,
  stepFailure,
  versionArgv,
} from '../../src/cli-setup/setup-commands.ts'

const result = (exitCode: number | null, stderr = '', timedOut = false, stdout = '') => ({
  exitCode,
  stdout,
  stderr,
  timedOut,
})

describe('the commands', () => {
  // `-p` puts the package in the slot `npx <spec>` reads; node on an empty script starts nothing.
  it('downloads a package with npx alone, never starting the CLI', () => {
    expect(downloadArgv('pi-acp@0.0.34')).toEqual(['npx', '-y', '-p', 'pi-acp@0.0.34', 'node', '-e', ''])
  })

  it('runs an install line through the shell, which it needs for a piped script', () => {
    expect(installArgv('curl -fsSL https://omp.sh/install | sh', 'darwin')).toEqual([
      '/bin/sh',
      '-c',
      'curl -fsSL https://omp.sh/install | sh',
    ])
    expect(installArgv('curl … | sh', 'win32')).toBeUndefined()
  })

  it('asks a program for its version', () => {
    expect(versionArgv('pi')).toEqual(['pi', '--version'])
  })
})

describe('stepFailure', () => {
  it('is nothing for a command that succeeded', () => {
    expect(stepFailure(result(0, 'npm warn deprecated'))).toBeUndefined()
  })

  it("leads with npm's own error lines, without the pointer to its log", () => {
    const stderr = [
      'npm warn config something',
      'npm error code ETIMEDOUT',
      'npm error network request to https://registry.npmjs.org/pi-acp failed',
      'npm error A complete log of this run can be found in: /x.log',
    ].join('\n')
    expect(stepFailure(result(1, stderr))).toEqual({
      message: 'code ETIMEDOUT；network request to https://registry.npmjs.org/pi-acp failed',
      detail: stderr,
    })
    expect(stepFailure(result(1, 'npm ERR! code E404'))?.message).toBe('code E404')
  })

  it('falls back to the last lines, then the exit code, when nothing is marked as npm', () => {
    expect(stepFailure(result(1, 'one\ntwo\nthree\ncurl: (35) SSL_ERROR_SYSCALL'))?.message).toBe(
      'two；three；curl: (35) SSL_ERROR_SYSCALL',
    )
    expect(stepFailure(result(127))?.message).toBe('退出码 127')
  })

  it('says a command ran out of time', () => {
    expect(stepFailure(result(null, 'fetching…', true))).toEqual({
      message: '超过 15 分钟还没完成，请检查网络后重试',
      detail: 'fetching…',
    })
  })
})

describe('readInstallState', () => {
  it('finds a program that answers, holding its version against the pattern', () => {
    const pattern = String.raw`\[unified\]`
    expect(readInstallState(result(0, '', false, 'grok 2.0.15 (public 1.0.106) [unified]'), pattern)).toEqual({
      found: true,
      versionOk: true,
    })
    expect(readInstallState(result(0, '', false, 'grok 1.0.106'), pattern)).toEqual({ found: true, versionOk: false })
  })

  it('still finds a program without a --version, unless a pattern asks for one', () => {
    expect(readInstallState(result(2, 'unknown option'), '')).toEqual({ found: true, versionOk: true })
  })

  it('finds nothing when the program cannot start or its wrapper lost it', () => {
    expect(readInstallState(undefined, '')).toBe(NOT_FOUND)
    expect(readInstallState(result(127), '')).toBe(NOT_FOUND)
  })

  it('takes any version when the pattern does not compile', () => {
    expect(readInstallState(result(0, '', false, 'x 1.0'), '[unclosed').versionOk).toBe(true)
  })
})
