/**
 * Whether the composer shows the next message a CLI predicts (see session/prompt-suggestion.ts).
 * Kept in the plugin's home, not the browser: switched off, it also tells every CLI started from
 * then on not to predict at all, which spares Codex the extra high-effort request it makes after
 * each turn. A CLI already running keeps predicting until it restarts; the route stops showing it.
 * @module dsh-anycli/suggestion-settings
 */

/** Bumped when the layout changes; a file of another version is ignored, not misread. */
const SETTINGS_VERSION = 1

/** What claude-agent-acp and codex-acp each read to leave predictions off. */
export const SUGGESTION_OFF_ENV: Readonly<Record<string, string>> = {
  CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: 'false',
  CODEX_ACP_PROMPT_SUGGESTIONS: 'false',
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    // A torn or hand-edited file costs the user their choice, not the plugin's start.
    return undefined
  }
}

/**
 * Read a saved file.
 * @param text - the file's contents, or undefined when there is no file.
 * @returns whether suggestions are on; on unless an off was saved.
 */
export function parseSuggestionSettings(text: string | undefined): boolean {
  const data = text === undefined ? undefined : parseJson(text)
  if (!isObject(data) || data.version !== SETTINGS_VERSION || typeof data.enabled !== 'boolean') return true
  return data.enabled
}

/**
 * Write the file's contents.
 * @param enabled - whether suggestions are on.
 * @returns the text to save.
 */
export const formatSuggestionSettings = (enabled: boolean): string =>
  JSON.stringify({ version: SETTINGS_VERSION, enabled })

/** The one switch, and what it means for a CLI starting now. */
export class SuggestionSettings {
  /**
   * @param current - what was saved, or the default.
   * @param persist - keeps a change for the next run.
   */
  constructor(
    private current: boolean,
    private readonly persist: (text: string) => Promise<void>,
  ) {}

  get enabled(): boolean {
    return this.current
  }

  /**
   * Switch suggestions on or off; nothing changes when saving fails.
   * @param enabled - the new value.
   */
  async set(enabled: boolean): Promise<void> {
    await this.persist(formatSuggestionSettings(enabled))
    this.current = enabled
  }

  /**
   * The environment to start a CLI with.
   * @param env - the CLI's own, from the plugin config.
   * @returns it unchanged while suggestions are on; with the adapters' off switches otherwise.
   */
  envFor(env: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
    return this.current ? env : { ...env, ...SUGGESTION_OFF_ENV }
  }
}
