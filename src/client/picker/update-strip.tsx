/**
 * The picker's last block when the plugin has a newer version: what is out, with 去更新, which
 * opens this plugin's page in DSH's 插件 panel where it updates (saying where to go when the panel
 * cannot be reached), and 稍后. DSH asks for its own restart after an update, so the strip says
 * nothing about it. One row, so the picker keeps its height. Only the harness's theme tokens, so
 * it follows light, dark and the user's palette.
 * @module dsh-anycli/client/picker/update-strip
 */

import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { OpenPluginPage } from '../plugin-page.ts'
import { useStore } from '../store.ts'
import type { UpdateNotice } from '../update-notice.ts'

const S = 'dsh-cli-picker-update'
export const UPDATE_STRIP_CLASS = S

const LATER = '稍后'
const GO_UPDATE = '去更新'
const AVAILABLE_TITLE = '插件有新版本'
const WHERE_TO_UPDATE = '没能打开插件页，请到左侧栏「插件」里更新 dsh-anycli'
const currentLabel = (version: string): string => `当前 ${version}`

const ACCENT = 'var(--dsw-alias-state-business-primary)'
const tint = (color: string, percent: number): string => `color-mix(in srgb, ${color} ${String(percent)}%, transparent)`

// The strip always draws its own rule: it sits under whichever settings block came last. The
// second line may take two lines, since it names where to update.
export const UPDATE_STRIP_STYLES = `
.${S} { display: flex; align-items: center; gap: 8px; min-height: 40px; box-sizing: border-box; padding: 8px 8px 8px 12px; border-top: 1px solid var(--dsw-alias-border-l2); background: ${tint(ACCENT, 8)}; font-size: 12px; line-height: 16px; }
.${S}-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: ${ACCENT}; color: #fff; }
.${S}-text { display: flex; flex: 1; flex-direction: column; gap: 1px; min-width: 0; }
.${S}-title { overflow: hidden; color: var(--dsw-alias-label-primary); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.${S}-version { color: ${ACCENT}; font-weight: 600; font-variant-numeric: tabular-nums; }
.${S}-desc { display: -webkit-box; overflow: hidden; color: var(--dsw-alias-label-tertiary); font-size: 11px; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.${S}-button { flex: none; height: 24px; padding: 0 8px; border: none; border-radius: 6px; background: none; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 12px; cursor: pointer; }
.${S}-button:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
.${S}-button[data-kind='primary'] { padding: 0 10px; background: ${ACCENT}; color: #fff; font-weight: 500; }
.${S}-button[data-kind='primary']:hover { background: color-mix(in srgb, ${ACCENT} 88%, #000); color: #fff; }
.${S}-button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, ${ACCENT}); }
`

const UP_PATH = 'M8 12.5v-9M4.5 7 8 3.5 11.5 7'

function Icon(): ReactElement {
  return (
    <span className={`${S}-icon`} aria-hidden="true">
      <svg width={11} height={11} viewBox="0 0 16 16" fill="none">
        <path d={UP_PATH} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function Button(props: { readonly label: string; readonly primary?: boolean; readonly onClick: () => void }) {
  return (
    <button
      type="button"
      className={`${S}-button`}
      data-kind={props.primary === true ? 'primary' : undefined}
      onClick={props.onClick}
    >
      {props.label}
    </button>
  )
}

/**
 * Render the strip, or nothing while there is no newer version.
 * @param props.notice - the update notice.
 * @param props.close - closes the picker once 去更新 opened the 插件 panel.
 * @param props.openPluginPage - opens this plugin's page in the 插件 panel.
 * @returns the strip.
 */
export function UpdateStrip({
  notice,
  close,
  openPluginPage,
}: {
  readonly notice: UpdateNotice
  readonly close: () => void
  readonly openPluginPage: OpenPluginPage
}): ReactElement | null {
  const view = useStore(notice)
  const [lost, setLost] = useState(false)
  // The last check may be two hours old and the plugin updated since, so an offer is confirmed
  // each time the picker opens on it.
  useEffect(() => {
    if (notice.getSnapshot().phase === 'available') void notice.check()
  }, [notice])
  if (view.phase === 'hidden') return null
  const go = (): void => {
    if (openPluginPage()) close()
    else setLost(true)
  }
  return (
    <div className={S} role="status" aria-live="polite">
      <Icon />
      <span className={`${S}-text`}>
        <span className={`${S}-title`}>
          {AVAILABLE_TITLE} <span className={`${S}-version`}>{view.latest}</span>
        </span>
        <span className={`${S}-desc`}>{lost ? WHERE_TO_UPDATE : currentLabel(view.current)}</span>
      </span>
      <Button
        label={LATER}
        onClick={() => {
          notice.dismiss()
        }}
      />
      <Button label={GO_UPDATE} primary onClick={go} />
    </div>
  )
}
