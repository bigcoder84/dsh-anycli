/**
 * The CLIs' download state as the settings page sees it. Opening the page checks the installed
 * programs again, since one may have been installed in a terminal since. A download outlives the
 * request that started it, so while anything runs and the page is open, the state is read again
 * every second; nothing is read while the page is closed.
 * @module dsh-anycli/client/cli-setup
 */

import type { CliSetupApi, CliSetupEntry } from './cli-setup-api.ts'
import type { Store } from './store.ts'

export interface CliSetupSnapshot {
  /** Undefined until the plugin has answered. */
  readonly entries: readonly CliSetupEntry[] | undefined
  /** Why the last read or request failed, until the next one succeeds. */
  readonly failure: string | undefined
}

export interface CliSetupStore extends Store<CliSetupSnapshot> {
  /** Check and read now, and keep the state current while it changes; the returned function stops that. */
  watch(): () => void
  act(provider: string, action: 'download' | 'cancel'): void
}

/** Often enough for the elapsed time to move along, light enough to go unnoticed. */
const POLL_MS = 1_000

const textOf = (reason: unknown): string => (reason instanceof Error ? reason.message : String(reason))

/**
 * Whether the plugin is still working on something the page shows.
 * @param entries - every CLI's state.
 * @returns true while a job runs or a program is still being checked.
 */
export const isBusy = (entries: readonly CliSetupEntry[]): boolean =>
  entries.some((entry) => entry.running !== undefined || entry.state === 'checking')

/**
 * @param api - the plugin's CLI setup route.
 * @returns the store, empty until the first answer.
 */
export function createCliSetup(api: CliSetupApi): CliSetupStore {
  let snapshot: CliSetupSnapshot = { entries: undefined, failure: undefined }
  let listeners: ReadonlySet<() => void> = new Set()
  let watchers = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const update = (next: Partial<CliSetupSnapshot>): void => {
    snapshot = { ...snapshot, ...next }
    for (const listener of listeners) listener()
  }
  function settle(request: Promise<readonly CliSetupEntry[]>): void {
    request.then(
      (entries) => {
        update({ entries, failure: undefined })
        clearTimeout(timer)
        if (watchers > 0 && isBusy(entries)) {
          timer = setTimeout(() => {
            settle(api.read())
          }, POLL_MS)
        }
      },
      (reason: unknown) => {
        update({ failure: textOf(reason) })
      },
    )
  }
  return {
    subscribe: (listener) => {
      listeners = new Set([...listeners, listener])
      return () => {
        listeners = new Set([...listeners].filter((candidate) => candidate !== listener))
      }
    },
    getSnapshot: () => snapshot,
    watch: () => {
      watchers += 1
      settle(api.detect())
      return () => {
        watchers -= 1
        if (watchers === 0) clearTimeout(timer)
      }
    },
    act: (provider, action) => {
      settle(api.act(provider, action))
    },
  }
}
