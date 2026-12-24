import { describe, expect, it } from 'vitest'
import { createCliTool } from '../src/cli-tool.ts'
import { cliToolSource } from '../src/cli-tool-source.ts'
import { CLI_TOOL_NAME } from '../src/constants.ts'

const tool = createCliTool({ waitForTool: () => Promise.reject(new Error('unused')) })
const cliAgent = { id: 'on-a-cli' }
const otherAgent = { id: 'on-deepseek' }

describe('cliToolSource', () => {
  const source = cliToolSource(tool, (scope) => scope === cliAgent)

  it('offers the mirror tool to a session a CLI runs', () => {
    expect(source.getAll(cliAgent)).toEqual([tool])
    expect(source.get(CLI_TOOL_NAME, cliAgent)).toBe(tool)
  })

  it('hides it from every other session, so no other model is told about it', () => {
    expect(source.getAll(otherAgent)).toEqual([])
    expect(source.get(CLI_TOOL_NAME, otherAgent)).toBeUndefined()
  })

  // DSH reads this view to check for name conflicts and to list the tools that exist.
  it('lists it when no session is asking', () => {
    expect(source.getAll()).toEqual([tool])
    expect(source.get(CLI_TOOL_NAME)).toBe(tool)
    expect(source.get('bash')).toBeUndefined()
  })
})
