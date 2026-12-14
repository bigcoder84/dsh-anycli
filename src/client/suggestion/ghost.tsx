/// <reference lib="dom" />

/**
 * The composer's ghost text on a CLI session: after a turn, the next message the CLI predicts
 * shows dimmed in the empty editor, where the harness's placeholder sits, with a Tab keycap.
 * Tab writes it into the editor without sending; typing hides it, and emptying the editor
 * brings it back until it is taken or the next turn starts. Rendered from the composer card's
 * overlay slot, which hands it the session's input state and actions.
 * @module dsh-anycli/client/suggestion/ghost
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { observeComposition } from '@deepseek-ai/dsh-client-ui-primitives'
import { isCliRoute } from '../../constants.ts'
import type { DirectoryState } from '../choices.ts'
import { menuModels } from '../menu-models.ts'
import { useRunning } from '../session-facts.ts'
import type { SessionFacts } from '../session-facts.ts'
import { useStore } from '../store.ts'
import type { Store } from '../store.ts'
import { GHOST_MARK, acceptsTab, findComposerParts, insetOf } from './composer-dom.ts'
import type { ComposerParts } from './composer-dom.ts'
import { GHOST_CLASS, GHOST_KEY_CLASS, GHOST_TEXT_CLASS } from './ghost-styles.ts'
import type { Suggestion, SuggestionApi } from './suggestion-api.ts'
import type { SuggestionSwitch } from './suggestion-switch.ts'
import { useSuggestion } from './use-suggestion.ts'

/** A key name, as the harness's own keycap shows it. */
const ACCEPT_KEY = 'Tab'

/** The parts of the harness's per-session input state the ghost reads. */
export interface GhostInputState {
  readonly draft: string
  readonly attachmentIds: readonly unknown[]
  readonly phase: string
  readonly queue: readonly unknown[]
}

/** The parts of the harness's per-session `inputActions` the ghost uses. */
interface GhostInputActions {
  captureInsertion(): unknown
  insertText(text: string, span: unknown): boolean
}

/** What the plugin injects. */
export interface GhostInjected {
  readonly directory: Store<DirectoryState>
  readonly session: SessionFacts | undefined
  readonly suggestions: SuggestionApi
  readonly suggestionSwitch: SuggestionSwitch
}

/** What the slot hands the ghost: the injected parts and the harness's standard session props. */
export interface GhostProps extends GhostInjected {
  readonly sessionId: string
  readonly useInput: <S>(select: (state: GhostInputState) => S) => S
  readonly inputActions: GhostInputActions
}

/** Empty, idle and writable: nothing typed or attached, nothing sending or queued. */
const isIdle = (state: GhostInputState): boolean =>
  state.draft === '' && state.attachmentIds.length === 0 && state.phase === 'plain' && state.queue.length === 0

/** Find the composer once the anchor is in place, and again whenever the ghost is due. */
function useComposerParts(anchor: HTMLElement | null, due: boolean): ComposerParts | undefined {
  const [parts, setParts] = useState<ComposerParts | undefined>(undefined)
  useLayoutEffect(() => {
    const found = findComposerParts(anchor)
    setParts((known) => (known?.input === found?.input && known?.card === found?.card ? known : found))
  }, [anchor, due])
  return parts
}

/** Hide the harness's placeholder while the ghost stands in its place. */
function useGhostMark(card: HTMLElement | undefined, shown: boolean): void {
  useEffect(() => {
    if (card === undefined || !shown) return undefined
    card.setAttribute(GHOST_MARK, '')
    return () => {
      card.removeAttribute(GHOST_MARK)
    }
  }, [card, shown])
}

/** Take Tab ahead of the editor, in the capture phase, only while the ghost shows. */
function useTabToAccept(parts: ComposerParts | undefined, shown: Suggestion | null, accept: (s: Suggestion) => void) {
  const latest = useRef(accept)
  useLayoutEffect(() => {
    latest.current = accept
  })
  useEffect(() => {
    if (parts === undefined || shown === null) return undefined
    const { card, input } = parts
    const composition = observeComposition(document)
    const onKey = (event: KeyboardEvent): void => {
      if (!acceptsTab(event, input, composition)) return
      event.preventDefault()
      event.stopPropagation()
      latest.current(shown)
    }
    card.addEventListener('keydown', onKey, true)
    return () => {
      card.removeEventListener('keydown', onKey, true)
      composition.dispose()
    }
  }, [parts, shown])
}

function GhostText({ text, input }: { readonly text: string; readonly input: HTMLElement }): ReactElement {
  const inset = useMemo(() => insetOf(input), [input])
  return (
    <div className={GHOST_CLASS} style={inset} aria-hidden="true">
      <span className={GHOST_TEXT_CLASS}>{text}</span>
      <kbd className={GHOST_KEY_CLASS}>{ACCEPT_KEY}</kbd>
    </div>
  )
}

/**
 * Render the ghost text for a session on a CLI that predicted its next message.
 * @param props - what the slot handed over.
 * @returns the anchor that finds the composer, and the ghost while it shows.
 */
export function CliSuggestionGhost(props: GhostProps): ReactElement {
  const { directory, session, suggestions, suggestionSwitch, sessionId, useInput, inputActions } = props
  const current = menuModels(useStore(directory)).current?.provider
  const enabled = useStore(suggestionSwitch).enabled !== false
  const provider = enabled && isCliRoute(current) ? current : undefined
  const running = useRunning(session)
  const idle = useInput(isIdle)
  const suggestion = useSuggestion(suggestions, sessionId, provider, running)
  const [taken, setTaken] = useState<string | undefined>(undefined)
  const shown = idle && !running && suggestion !== null && suggestion.id !== taken ? suggestion : null
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null)
  const parts = useComposerParts(anchor, shown !== null)
  const visible = shown !== null && parts !== undefined
  useGhostMark(parts?.card, visible)
  useTabToAccept(visible ? parts : undefined, shown, (accepted) => {
    // Inserted at the caret as one undo step; refused when the draft moved on meanwhile.
    if (inputActions.insertText(accepted.text, inputActions.captureInsertion())) setTaken(accepted.id)
  })
  return (
    <>
      <span ref={setAnchor} hidden />
      {visible && createPortal(<GhostText text={shown.text} input={parts.input} />, parts.surface)}
    </>
  )
}
