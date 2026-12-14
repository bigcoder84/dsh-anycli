/**
 * The ghost text's look: the harness's placeholder color and single ellipsized line, followed by
 * a Tab keycap drawn as the harness draws its own in the `/` and `@` menu.
 * @module dsh-anycli/client/suggestion/ghost-styles
 */

import { GHOST_MARK } from './composer-dom.ts'

export const GHOST_CLASS = 'dsh-cli-ghost'
export const GHOST_TEXT_CLASS = `${GHOST_CLASS}-text`
export const GHOST_KEY_CLASS = `${GHOST_CLASS}-key`

// The placeholder goes while the ghost stands in its place; both step aside for an IME
// composition, which the harness marks on the editor.
export const GHOST_STYLES = `
.${GHOST_CLASS} {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--dsw-alias-label-caption);
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
}
.${GHOST_TEXT_CLASS} { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.${GHOST_KEY_CLASS} {
  flex: none;
  padding: 0 4px;
  border-radius: var(--dsw-radius-xs);
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-caption);
  font-family: inherit;
  font-size: 10px;
  line-height: 16px;
}
[data-composer-card][${GHOST_MARK}] [data-composer-placeholder] { visibility: hidden; }
[data-composer-input][data-composer-composing] ~ .${GHOST_CLASS} { visibility: hidden; }
`
