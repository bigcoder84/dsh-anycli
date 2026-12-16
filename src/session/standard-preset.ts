/**
 * Keeps a session that runs on a CLI on DSH's standard agent preset. A preset (standard, PTC,
 * creator, minimal or a custom one) sets the tools and the way DSH's own agent works; a CLI
 * brings its own and has nothing like it, so the composer hides the preset picker once a CLI is
 * chosen, and the session is switched back while the harness still lets it change, which is
 * until its first turn. A session that began in PTC mode stays there, and that preset's executor
 * takes nothing but `run_code`, so a CLI is refused in it.
 * @module dsh-anycli/session/standard-preset
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import { LlmError } from '@deepseek-ai/dsh-llm'

const STANDARD_PRESET = 'standard'
const PTC_PRESET = 'ptc'

/** The harness facilities this reads and calls. */
export interface PresetDeps {
  /** The preset the agent runs under; undefined on a harness without presets. */
  composedPreset(agent: Agent): string | undefined
  /** Whether the session has begun a turn, after which the harness locks its preset. */
  hasStarted(agent: Agent): boolean
  /** Switch a session that has not begun to another preset. */
  selectPreset(agent: Agent, preset: string): Promise<unknown>
  warn(message: string): void
}

/**
 * Put a CLI session on the standard preset while it can still change.
 * @param deps - the harness facilities.
 * @param agent - a session whose composer is on a CLI.
 * @returns settles once switched, or at once when there is nothing to do; never rejects.
 */
export async function keepStandardPreset(deps: PresetDeps, agent: Agent): Promise<void> {
  // Reads inside the try too: callers fire and forget, so nothing else would catch a throw.
  try {
    const preset = deps.composedPreset(agent)
    if (preset === undefined || preset === STANDARD_PRESET || deps.hasStarted(agent)) return
    await deps.selectPreset(agent, STANDARD_PRESET)
  } catch (error: unknown) {
    deps.warn(`anycli: could not put ${agent.id} on the standard preset: ${String(error)}`)
  }
}

/**
 * Refuse a CLI turn in a session whose preset cannot run one.
 * @param preset - the session's preset.
 * @param name - the CLI's display name.
 * @throws {LlmError} `CLI_WRONG_PRESET` in a PTC session.
 */
export function checkCliPreset(preset: string | undefined, name: string): void {
  if (preset !== PTC_PRESET) return
  throw new LlmError(
    `${name} 只能在标准模式下运行，这个会话是 PTC 模式。请新建会话后再选 ${name}。`,
    'CLI_WRONG_PRESET',
  )
}
