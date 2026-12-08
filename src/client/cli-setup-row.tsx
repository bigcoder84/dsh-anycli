/**
 * The download parts of a row in the CLI list: a short status beside the CLI's name, and its one
 * icon button. A ready CLI shows only that it is ready.
 * @module dsh-anycli/client/cli-setup-row
 */

import type { ReactElement } from 'react'
import {
  Button,
  IconCloseOutlineRegular,
  IconDownloadOutlineRegular,
  IconRefreshOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { CliSetupEntry } from './cli-setup-api.ts'
import type { CliSetupStore } from './cli-setup.ts'
import { buttonOf, statusOf } from './cli-setup-text.ts'
import type { RowButton } from './cli-setup-text.ts'

const SETUP_CLASS = 'dsh-anycli-cli-setup'
const ICON_SIZE = 16
const ICONS: Readonly<Record<RowButton['icon'], typeof IconDownloadOutlineRegular>> = {
  download: IconDownloadOutlineRegular,
  retry: IconRefreshOutlineRegular,
  cancel: IconCloseOutlineRegular,
}

export const CLI_SETUP_STYLES = `
.${SETUP_CLASS}-status { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 18px; }
.${SETUP_CLASS}-ok { color: var(--dsw-alias-state-success, #3e8b57); }
.${SETUP_CLASS}-warn { color: var(--dsw-alias-state-warning, #b7791f); }
.${SETUP_CLASS}-bad { color: var(--dsw-alias-state-danger, #c0392b); }
.${SETUP_CLASS}-run { color: var(--dsw-alias-accent-primary, #2f6fdb); }
.${SETUP_CLASS}-muted { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
.${SETUP_CLASS}-button { flex: 0 0 auto; }
`

/**
 * The status beside a CLI's name.
 * @param props.entry - the CLI's download state.
 * @returns one short line; a cut-short failure keeps its whole text as a tooltip.
 */
export function SetupStatus({ entry }: { readonly entry: CliSetupEntry }): ReactElement {
  const { tone, text, detail } = statusOf(entry)
  return (
    <span className={`${SETUP_CLASS}-status ${SETUP_CLASS}-${tone}`} title={detail ?? text}>
      {text}
    </span>
  )
}

/**
 * The icon button on a CLI's row; its words live in the tooltip and the accessible name.
 * @param props.entry - the CLI's download state.
 * @param props.label - the CLI's name, so the button says which CLI it acts on.
 * @param props.store - where the button sends its request.
 * @returns the button, or nothing when there is nothing to do.
 */
export function SetupButton({
  entry,
  label,
  store,
}: {
  readonly entry: CliSetupEntry
  readonly label: string
  readonly store: CliSetupStore
}): ReactElement | null {
  const button = buttonOf(entry)
  if (button === undefined) return null
  const Icon = ICONS[button.icon]
  return (
    <Tooltip label={button.label} side="top" delayMs={200}>
      <Button
        className={`${SETUP_CLASS}-button`}
        size="sm"
        variant="ghost"
        icon={<Icon size={ICON_SIZE} />}
        aria-label={`${button.label} ${label}`}
        onClick={() => {
          store.act(entry.id, button.action)
        }}
      />
    </Tooltip>
  )
}
