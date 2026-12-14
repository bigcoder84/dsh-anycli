/**
 * The suggestion switch as the browser sees it. The plugin owns the value (it decides how CLIs
 * start, see src/suggestion-settings.ts); this store mirrors it for the settings row, and lets
 * the ghost text vanish the moment the switch goes off instead of at its next read.
 * @module dsh-anycli/client/suggestion/suggestion-switch
 */

import type { Store } from '../store.ts'
import type { SuggestionApi } from './suggestion-api.ts'

interface SuggestionSwitchSnapshot {
  /** Undefined until the plugin has answered. */
  readonly enabled: boolean | undefined
  /** A change is on its way to the plugin. */
  readonly saving: boolean
  /** Why the last read or save failed, until the next one succeeds. */
  readonly failure: string | undefined
}

export interface SuggestionSwitch extends Store<SuggestionSwitchSnapshot> {
  /** Ask the plugin for the value again. */
  load(): void
  /** Switch suggestions on or off; the value changes once the plugin has saved it. */
  set(enabled: boolean): void
}

const textOf = (reason: unknown): string => (reason instanceof Error ? reason.message : String(reason))

/**
 * @param api - the suggestion route.
 * @returns the switch, unknown until the first load.
 */
export function createSuggestionSwitch(api: Pick<SuggestionApi, 'readSwitch' | 'saveSwitch'>): SuggestionSwitch {
  let snapshot: SuggestionSwitchSnapshot = { enabled: undefined, saving: false, failure: undefined }
  let listeners: ReadonlySet<() => void> = new Set()
  const update = (next: Partial<SuggestionSwitchSnapshot>): void => {
    snapshot = { ...snapshot, ...next }
    for (const listener of listeners) listener()
  }
  const settle = (request: Promise<boolean>): void => {
    request.then(
      (enabled) => {
        update({ enabled, saving: false, failure: undefined })
      },
      (reason: unknown) => {
        update({ saving: false, failure: textOf(reason) })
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
    load: () => {
      settle(api.readSwitch())
    },
    set: (enabled) => {
      update({ saving: true })
      settle(api.saveSwitch(enabled))
    },
  }
}
