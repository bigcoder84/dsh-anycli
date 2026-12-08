/**
 * What the composer's mode route reads and changes, put together from the live CLI sessions
 * and the catalog. A live CLI's own report wins; before it starts, the catalog's last answer
 * for that route fills in. A pick made before the CLI starts is only stored, so it is checked
 * here against what that CLI reported: a value it never offered would otherwise wait for the
 * first message and fail there.
 * @module dsh-anycli/mode-bridge
 */

import { probedSpeed } from './model-options.ts'
import type { CliChoiceList, CliModelList } from './model-options.ts'
import type { ModeRoutes, ModeRouteState } from './mode-routes.ts'
import type { CliSessionRegistry } from './session-registry.ts'
import { assertOffered } from './session/choice-state.ts'
import type { ChoiceKind } from './session/choice-state.ts'
import { MODE_KIND } from './session/mode-state.ts'
import { SPEED_KIND } from './session/speed-state.ts'

/** What the route needs from the bridge. */
export interface ModeBridgeDeps {
  readonly registry: Pick<
    CliSessionRegistry,
    | 'isCliRoute'
    | 'isLive'
    | 'selectedModel'
    | 'modeStateFor'
    | 'speedStateFor'
    | 'noteShownSpeed'
    | 'switchMode'
    | 'switchSpeed'
  >
  readonly catalog: { known(provider: string): CliModelList | undefined }
}

/**
 * Build what the mode route reads and changes.
 * @param deps - the live sessions and the catalog.
 * @returns the route's view of a session's CLI settings.
 */
export function modeRoutes({ registry, catalog }: ModeBridgeDeps): ModeRoutes {
  /**
   * The composer's model wins over the harness's: right after DSH restarts the harness may
   * not have loaded the session yet, and knowing no model would show the default's fast mode.
   */
  const stateOf = (sessionId: string, provider: string, model: string | undefined): ModeRouteState => {
    const { modes, pending } = registry.modeStateFor(sessionId, provider)
    const { speed, pending: speedPending } = registry.speedStateFor(sessionId, provider)
    const known = catalog.known(provider)
    // A live CLI's fast mode belongs to the model it is on, and may be gone; only a CLI not
    // started yet borrows the catalog's.
    const shownSpeed = registry.isLive(sessionId, provider)
      ? speed
      : probedSpeed(known, model ?? registry.selectedModel(sessionId))
    const shownModes = modes ?? known?.modes
    return {
      ...(shownModes === undefined ? {} : { modes: shownModes }),
      ...(pending === undefined ? {} : { pending }),
      ...(shownSpeed === undefined ? {} : { speed: shownSpeed }),
      ...(speedPending === undefined ? {} : { speedPending }),
    }
  }
  const check = (kind: ChoiceKind, list: CliChoiceList | undefined, provider: string, value: string): void => {
    if (registry.isCliRoute(provider)) assertOffered(kind, list, value)
  }
  return {
    // What the composer is told is what its bolt shows until it asks again.
    modeState: (sessionId, provider, model) => {
      const state = stateOf(sessionId, provider, model)
      registry.noteShownSpeed(sessionId, provider, state.speed)
      return state
    },
    switchMode: async (sessionId, provider, mode, model) => {
      check(MODE_KIND, stateOf(sessionId, provider, model).modes, provider, mode)
      return registry.switchMode(sessionId, provider, mode)
    },
    switchSpeed: async (sessionId, provider, value, model) => {
      check(SPEED_KIND, stateOf(sessionId, provider, model).speed, provider, value)
      return registry.switchSpeed(sessionId, provider, value)
    },
  }
}
