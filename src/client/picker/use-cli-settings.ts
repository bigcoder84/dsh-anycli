/**
 * The CLI's own settings in the picker, its mode and its fast mode, read from the plugin's
 * mode route and written back in the CLI's own ids. A name read once would go stale as soon
 * as the CLI changed it, so it is read again when a turn ends and when the model changes,
 * and asked for a while when a pick waits for the CLI to take it. A mode the user picks is
 * remembered per CLI, and a new session of that CLI starts on it.
 * @module dsh-anycli/client/picker/use-cli-settings
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LastSelections } from '../last-selections.ts'
import type { ModeApi, ModeReply } from '../mode-api.ts'

/** How often to ask again while a pick waits for the CLI to take it. */
export const SETTINGS_POLL_MS = 1500
/** Enough tries to cover a process that starts slowly, and then the picker goes quiet. */
export const SETTINGS_POLL_TRIES = 40

/** A refused or failed change, shown once. */
export interface SettingsFailure {
  /** Gives each failure a toast of its own. */
  readonly seq: number
  readonly text: string
}

/** What the session tells the hook about itself. */
export interface SettingsSession {
  /** False before the first message, when there is no CLI process to change yet. */
  readonly started: boolean
  /** Known to have no message yet; only such a session starts on the remembered mode. */
  readonly blank?: boolean
  readonly running: boolean
  /** The model selected; a new one can change what the route answers, the fast mode above all. */
  readonly model: string | undefined
  /**
   * The CLI's models as the menu lists them, in one string. The probe that lists them learns
   * their fast modes too, so a list that changes may come with a fast mode the last read missed.
   */
  readonly catalog?: string | undefined
}

export interface CliSettings {
  readonly reply: ModeReply | undefined
  readonly busy: boolean
  readonly failure: SettingsFailure | undefined
  readonly clearFailure: () => void
  /** Pick a mode, or turn the fast mode on or off, by the value the CLI reported. */
  readonly choose: (setting: 'mode' | 'speed', value: string) => void
  /** Read the settings again; see {@link useRefreshOnOpen}. */
  readonly refresh: () => void
}

/** Remembered CLI modes; see `last-selections.ts`. */
export type ModeMemory = Pick<LastSelections, 'rememberMode' | 'modeFor'>

const textOf = (reason: unknown): string => (reason instanceof Error ? reason.message : String(reason))

/** What the CLI is on for one setting, counting a pick it has not taken yet. */
function inEffect(reply: ModeReply | undefined, setting: 'mode' | 'speed'): string | undefined {
  return setting === 'mode' ? (reply?.pending ?? reply?.modes?.current) : (reply?.speedPending ?? reply?.speed?.current)
}

function useReading(
  api: ModeApi | undefined,
  provider: string | undefined,
  model: string | undefined,
  catalog: string | undefined,
) {
  const [read, setRead] = useState<{ readonly provider: string; readonly reply: ModeReply } | undefined>()
  // An answer about the CLI the picker showed before is not about this one.
  const reply = read?.provider === provider ? read?.reply : undefined
  const setReply = useCallback(
    (next: ModeReply) => {
      if (provider !== undefined) setRead({ provider, reply: next })
    },
    [provider],
  )
  useEffect(() => {
    if (api === undefined || provider === undefined) {
      setRead(undefined)
      return undefined
    }
    let current = true
    api.read(provider, model).then(
      (next) => {
        if (current) setRead({ provider, reply: next })
      },
      () => {
        if (current) setRead(undefined)
      },
    )
    return () => {
      current = false
    }
    // A new model can change what the route answers, the fast mode above all, and so can a
    // catalog that has learned more since the last read.
  }, [api, provider, model, catalog])
  const refresh = useCallback(() => {
    if (api === undefined || provider === undefined) return
    api.read(provider, model).then(setReply, () => {
      /* keep the last answer; the picker is still usable */
    })
  }, [api, provider, model, setReply])
  return { reply, setReply, refresh }
}

/** Where a remembered mode goes, and what the CLI's settings are now. */
interface RememberTarget {
  readonly api: ModeApi | undefined
  readonly provider: string | undefined
  readonly model: string | undefined
  readonly reply: ModeReply | undefined
  readonly setReply: (reply: ModeReply) => void
}

/**
 * Start a new session on the mode last picked for its CLI, as a pick made before the CLI
 * starts, which goes out with the first message. Only a session known to be blank, and only
 * once per CLI: a session that has begun keeps its own mode, and a remembered mode the CLI no
 * longer offers is left alone.
 * @param memory - the remembered modes, absent where nothing is kept.
 * @param blank - whether the session is known to have no message yet.
 * @param target - the route, the model selected and the settings as last read.
 */
function useRememberedMode(memory: ModeMemory | undefined, blank: boolean, target: RememberTarget): void {
  const { api, provider, model, reply, setReply } = target
  const tried = useRef<ReadonlySet<string>>(new Set())
  useEffect(() => {
    const modes = reply?.modes
    if (memory === undefined || api === undefined || provider === undefined || !blank || modes === undefined) return
    if (tried.current.has(provider)) return
    tried.current = new Set([...tried.current, provider])
    const wanted = memory.modeFor(provider)
    if (wanted === undefined || wanted === inEffect(reply, 'mode')) return
    if (!modes.options.some((option) => option.value === wanted)) return
    api.write(provider, wanted, 'mode', model).then(setReply, () => {
      // The CLI's own mode stays; the next mode the user picks is remembered instead.
    })
  }, [memory, api, provider, model, blank, reply, setReply])
}

/**
 * Read again as the picker opens, however it opened. The catalog can learn a CLI's modes
 * without its model list changing, as when a probe adds Grok Build's always-approve to a list
 * saved before the plugin offered it, and nothing else would tell the picker.
 * @param open - whether the picker is open.
 * @param refresh - reads the settings again.
 */
export function useRefreshOnOpen(open: boolean, refresh: () => void): void {
  const wasOpen = useRef(open)
  useEffect(() => {
    if (open && !wasOpen.current) refresh()
    wasOpen.current = open
  }, [open, refresh])
}

/** Ask again when a turn ends: it may have moved the CLI to another mode or model. */
function useRefreshAfterTurn(running: boolean, refresh: () => void): void {
  const wasRunning = useRef(running)
  useEffect(() => {
    if (wasRunning.current && !running) refresh()
    wasRunning.current = running
  }, [running, refresh])
}

/** A pick only moves once a message runs, and nothing tells the picker when that happened. */
function usePollWhilePending(reply: ModeReply | undefined, started: boolean, refresh: () => void): void {
  // A new pick of either setting starts the budget over.
  const pending =
    reply?.pending === undefined && reply?.speedPending === undefined
      ? undefined
      : `${reply.pending ?? ''}\u0000${reply.speedPending ?? ''}`
  useEffect(() => {
    if (pending === undefined || !started) return undefined
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      if (tries > SETTINGS_POLL_TRIES) {
        clearInterval(timer)
        return
      }
      refresh()
    }, SETTINGS_POLL_MS)
    return () => {
      clearInterval(timer)
    }
  }, [pending, started, refresh])
}

/**
 * Read and change one CLI session's mode and fast mode.
 * @param api - the mode route, absent where the harness offers none.
 * @param provider - the CLI route the session is on, or undefined off a CLI.
 * @param session - whether it started, whether a turn runs, and the model selected.
 * @param memory - the modes remembered per CLI, absent where nothing is kept.
 * @returns the settings and a way to change them.
 */
export function useCliSettings(
  api: ModeApi | undefined,
  provider: string | undefined,
  { started, blank = false, running, model, catalog }: SettingsSession,
  memory?: ModeMemory,
): CliSettings {
  const { reply, setReply, refresh } = useReading(api, provider, model, catalog)
  useRememberedMode(memory, blank, { api, provider, model, reply, setReply })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<SettingsFailure | undefined>()
  useRefreshAfterTurn(running, refresh)
  usePollWhilePending(reply, started, refresh)
  const choose = (setting: 'mode' | 'speed', value: string): void => {
    if (api === undefined || provider === undefined || value === inEffect(reply, setting)) return
    setBusy(true)
    api.write(provider, value, setting, model).then(
      (next) => {
        setBusy(false)
        setReply(next)
        if (setting === 'mode') memory?.rememberMode(provider, value)
      },
      (reason: unknown) => {
        setBusy(false)
        setFailure((previous) => ({ seq: (previous?.seq ?? 0) + 1, text: textOf(reason) }))
      },
    )
  }
  return {
    reply,
    busy,
    failure,
    clearFailure: () => {
      setFailure(undefined)
    },
    choose,
    refresh,
  }
}
