/**
 * Decides which sessions see the mirror tool. DSH reads a session's tools before each step, right
 * after the model that step runs on, so answering from the session's current model offers the tool
 * to exactly the steps a CLI runs; no other model is ever told about it, and a model switch needs
 * no bookkeeping here.
 * @module dsh-anycli/cli-tool-source
 */

import type { ToolDefinition, ToolsService } from '@deepseek-ai/dsh-tools'

/** What `ctx.tools.include()` reads tools from. */
type ToolSource = Parameters<ToolsService['include']>[0]

/**
 * Wrap the mirror tool as a source DSH includes.
 * @param tool - the mirror tool.
 * @param runsCli - whether the session asking, identified by its agent, runs on a CLI.
 * @returns the source.
 */
export function cliToolSource(tool: ToolDefinition, runsCli: (scope: object) => boolean): ToolSource {
  // Without a scope DSH is asking which tools exist, to catch name conflicts and fill its catalogs.
  const getAll = (scope?: object): readonly ToolDefinition[] => (scope === undefined || runsCli(scope) ? [tool] : [])
  return { getAll, get: (name, scope) => getAll(scope).find((offered) => offered.name === name) }
}
