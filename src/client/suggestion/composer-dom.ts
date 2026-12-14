/// <reference lib="dom" />

/**
 * The parts of the harness's composer the ghost text works with. The harness offers no API
 * for ghost text, so it goes by the data attributes the composer marks its parts with: the
 * card (`data-composer-card`), the editor (`data-composer-input`), and its placeholder
 * (`data-composer-placeholder`). The ghost sits where the placeholder does, in the editor's
 * parent, and the editor's empty draft passes Tab through untouched, which leaves the key free.
 * @module dsh-anycli/client/suggestion/composer-dom
 */

import type { CSSProperties } from 'react'

const CARD = '[data-composer-card]'
const INPUT = '[data-composer-input]'
/** Set on the card while the ghost shows, so the stylesheet hides the harness's placeholder. */
export const GHOST_MARK = 'data-dsh-anycli-ghost'

export interface ComposerParts {
  readonly card: HTMLElement
  readonly input: HTMLElement
  /** The editor's parent, positioned, where the harness draws its placeholder. */
  readonly surface: HTMLElement
}

/** What `observeComposition` hands back, as far as the key check uses it. */
export interface CompositionGuard {
  guards(event: KeyboardEvent): boolean
}

/**
 * Find the composer around an element the slot rendered inside its card.
 * @param from - the element.
 * @returns the composer's parts, or undefined when the card holds no editor.
 */
export function findComposerParts(from: Element | null): ComposerParts | undefined {
  const card = from?.closest<HTMLElement>(CARD) ?? undefined
  const input = card?.querySelector<HTMLElement>(INPUT) ?? undefined
  const surface = input?.parentElement ?? undefined
  return card === undefined || input === undefined || surface === undefined ? undefined : { card, input, surface }
}

/**
 * Whether a key takes the ghost text: a bare Tab in the editor, outside an IME composition,
 * while the editor really is empty. Read off the DOM at key time, since the keydown can come
 * before the draft the harness publishes catches up with the editor.
 * @param event - the keydown.
 * @param input - the editor.
 * @param composition - the harness's composition tracker.
 * @returns true when the key should accept the suggestion.
 */
export function acceptsTab(event: KeyboardEvent, input: HTMLElement, composition: CompositionGuard): boolean {
  if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false
  // The harness's guard also covers the IME's 229 keydowns and the key that closes a composition.
  if (event.isComposing || composition.guards(event)) return false
  return event.target instanceof Node && input.contains(event.target) && input.textContent === ''
}

const px = (value: string): string | undefined => (value === '' ? undefined : value)

/**
 * Line the ghost up with the editor's first line: the harness's placeholder mirrors the
 * editor's padding, and so does the ghost.
 * @param input - the editor.
 * @returns the ghost's insets.
 */
export function insetOf(input: HTMLElement): CSSProperties {
  const style = getComputedStyle(input)
  return { top: px(style.paddingTop), left: px(style.paddingLeft), right: px(style.paddingRight) }
}
