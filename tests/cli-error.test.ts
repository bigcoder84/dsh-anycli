import { LlmError } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import { cliError } from '../src/cli-error.ts'

describe('cliError', () => {
  it('is a harness error that keeps the plugin’s own code and the cause', () => {
    const cause = new Error('spawn ENOENT')
    const error = cliError('无法启动 Claude Code', 'CLI_START_FAILED', { cause })
    expect(error).toBeInstanceOf(LlmError)
    expect(error.message).toBe('无法启动 Claude Code')
    expect(error.code).toBe('CLI_START_FAILED')
    expect(error.failure).toEqual({ message: '无法启动 Claude Code', code: 'CLI_START_FAILED' })
    expect(error.cause).toBe(cause)
  })
})
