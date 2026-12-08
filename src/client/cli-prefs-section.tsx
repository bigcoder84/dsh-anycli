/**
 * The settings page's CLI 列表 tab: the order of the composer's CLI switcher, which CLIs the
 * plugin offers at all, and whether each is downloaded. A CLI switched off here is no provider
 * anywhere in the harness. Rows are reordered by dragging, or by the arrow keys on a row's handle.
 * @module dsh-anycli/client/cli-prefs-section
 */

import { useEffect } from 'react'
import type { ReactElement } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { isBuiltInChoice, settingsEntries } from './cli-prefs.ts'
import type { CliEntry, CliPrefs } from './cli-prefs.ts'
import type { CliSetupEntry } from './cli-setup-api.ts'
import type { CliSetupSnapshot, CliSetupStore } from './cli-setup.ts'
import { CLI_SETUP_STYLES, SetupButton, SetupStatus } from './cli-setup-row.tsx'
import type { CliSwitches } from './cli-switches.ts'
import { useDragOrder } from './drag-order.ts'
import type { DragOrder } from './drag-order.ts'
import { ProviderMark } from './marks.tsx'
import { useStore } from './store.ts'
import type { Store } from './store.ts'

const SECTION_INTRO =
  '拖动调整输入框模型选择器里提供方标签的顺序，选择启用哪些 CLI。关闭的 CLI 不再作为提供方出现在 DSH 的任何地方。'
const EMPTY_HINT = '正在读取 CLI 列表…'
const OFF_HINT = '已关闭，不作为提供方出现'
const LOCKED_HINT = '内置提供方，始终显示'
const SWITCH_ON_TITLE = '关闭后不再作为提供方出现，正在运行的会话会被停止'
const SWITCH_OFF_TITLE = '开启后重新作为提供方出现'
const HANDLE_TITLE = '拖动调整顺序，也可以选中后按 ↑ ↓'
const FAILURE_PREFIX = 'CLI 开关出错：'
const MORE_CLIS_HINT = '更多 CLI 适配中…'
const MARK_SIZE = 16
const SECTION_CLASS = 'dsh-anycli-cli-prefs'

export const CLI_PREFS_STYLES = `
.${SECTION_CLASS} { margin: 0; }
.${SECTION_CLASS}-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; }
.${SECTION_CLASS}-row + .${SECTION_CLASS}-row { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.${SECTION_CLASS}-row[data-drag='dragging'] { opacity: 0.4; }
.${SECTION_CLASS}-row[data-drag='before'] { box-shadow: inset 0 2px 0 var(--dsw-alias-accent-primary, #2f6fdb); }
.${SECTION_CLASS}-row[data-drag='after'] { box-shadow: inset 0 -2px 0 var(--dsw-alias-accent-primary, #2f6fdb); }
.${SECTION_CLASS}-handle { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 24px; padding: 0; border: 0; border-radius: 4px; background: none; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); cursor: grab; }
.${SECTION_CLASS}-handle:hover, .${SECTION_CLASS}-handle:focus-visible { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-fill-l2, rgba(0, 0, 0, 0.05)); }
.${SECTION_CLASS}-name { flex: 1; display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.${SECTION_CLASS}-label { flex: 0 0 auto; }
.${SECTION_CLASS}-off { flex: 0 0 auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
.${SECTION_CLASS}-locked { flex: 0 0 auto; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
.${SECTION_CLASS}-failure { margin: 8px 0 0; color: var(--dsw-alias-state-danger, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
.${SECTION_CLASS}-more { display: flex; align-items: center; gap: 10px; margin: 14px 0 0; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-size: 12px; line-height: 18px; }
.${SECTION_CLASS}-more::before, .${SECTION_CLASS}-more::after { content: ''; flex: 1; border-top: 1px dashed var(--dsw-alias-border-l2); }
${CLI_SETUP_STYLES}`

/** Six dots, the usual sign that a row can be dragged. */
function GripIcon(): ReactElement {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true">
      {[2, 7, 12].flatMap((y) => [
        <circle key={`l${String(y)}`} cx="2" cy={y} r="1.2" />,
        <circle key={`r${String(y)}`} cx="6" cy={y} r="1.2" />,
      ])}
    </svg>
  )
}

interface RowProps {
  readonly entry: CliEntry
  readonly drag: DragOrder
  /** Takes the switch while it is on its way to the plugin. */
  readonly busy: boolean
  readonly onSwitch: (id: string, enabled: boolean) => void
  /** The CLI's download state and where its button sends requests; absent for the harness's entry. */
  readonly setup?: { readonly entry: CliSetupEntry; readonly store: CliSetupStore } | undefined
}

function CliRow({ entry, drag, busy, onSwitch, setup }: RowProps) {
  const locked = isBuiltInChoice(entry.id)
  return (
    <li
      className={`${SECTION_CLASS}-row`}
      aria-label={entry.label}
      data-drag={drag.markOf(entry.id)}
      {...drag.rowProps(entry.id)}
    >
      <button
        type="button"
        className={`${SECTION_CLASS}-handle`}
        aria-label={`调整 ${entry.label} 的顺序`}
        title={HANDLE_TITLE}
        onKeyDown={(event) => {
          drag.onHandleKey(entry.id, event)
        }}
      >
        <GripIcon />
      </button>
      <span className={`${SECTION_CLASS}-name`}>
        <ProviderMark provider={entry.id} size={MARK_SIZE} />
        <span className={`${SECTION_CLASS}-label`}>{entry.label}</span>
        {setup === undefined ? null : <SetupStatus entry={setup.entry} />}
        {entry.enabled ? null : (
          <span className={`${SECTION_CLASS}-off`} role="status">
            {OFF_HINT}
          </span>
        )}
      </span>
      {setup === undefined ? null : <SetupButton entry={setup.entry} label={entry.label} store={setup.store} />}
      {locked ? (
        <span className={`${SECTION_CLASS}-locked`}>{LOCKED_HINT}</span>
      ) : (
        <Switch
          checked={entry.enabled}
          label={`启用 ${entry.label}`}
          title={entry.enabled ? SWITCH_ON_TITLE : SWITCH_OFF_TITLE}
          disabled={busy}
          onChange={(next) => {
            onSwitch(entry.id, next)
          }}
        />
      )}
    </li>
  )
}

/** Why the switches or the download state could not be read, each on a line of its own. */
function Failures({ texts }: { readonly texts: readonly (string | undefined)[] }): ReactElement {
  return (
    <>
      {texts.map((text) =>
        text === undefined ? null : (
          <p key={text} className={`${SECTION_CLASS}-failure`} role="alert">
            {text}
          </p>
        ),
      )}
    </>
  )
}

/** Stands in for the setup on a page built without it, so the hooks run the same either way. */
const NO_SETUP_SNAPSHOT: CliSetupSnapshot = { entries: undefined, failure: undefined }
const NO_SETUP: Store<CliSetupSnapshot> = { subscribe: () => () => undefined, getSnapshot: () => NO_SETUP_SNAPSHOT }

/**
 * @param props.prefs - the switcher order the list reads and writes.
 * @param props.switches - the plugin's CLI switches the list reads and writes.
 * @param props.setup - the CLIs' download state; absent leaves the rows without it.
 * @returns the section.
 */
export function CliPrefsSection({
  prefs,
  switches,
  setup,
}: {
  readonly prefs: CliPrefs
  readonly switches: CliSwitches
  readonly setup?: CliSetupStore | undefined
}): ReactElement {
  const { clis, pending, failure } = useStore(switches)
  const entries = settingsEntries(useStore(prefs), clis)
  const { entries: setupEntries, failure: setupFailure } = useStore(setup ?? NO_SETUP)
  const listed = entries.map((entry) => entry.id)
  const drag = useDragOrder(listed, (id, to) => {
    prefs.moveTo(id, to, listed)
  })
  useEffect(() => {
    switches.load()
  }, [switches])
  useEffect(() => setup?.watch(), [setup])
  const onSwitch = (id: string, enabled: boolean): void => {
    switches.set(id, enabled, listed)
  }
  const setupOf = (id: string) => {
    const found = setupEntries?.find((candidate) => candidate.id === id)
    return found === undefined || setup === undefined ? undefined : { entry: found, store: setup }
  }
  return (
    <section className={SECTION_CLASS}>
      <p className="dsh-anycli-settings-intro">{clis === undefined ? EMPTY_HINT : SECTION_INTRO}</p>
      {entries.length === 0 ? null : (
        <ul className="dsh-anycli-settings-list">
          {entries.map((entry) => (
            <CliRow
              key={entry.id}
              entry={entry}
              drag={drag}
              busy={pending.includes(entry.id)}
              onSwitch={onSwitch}
              setup={setupOf(entry.id)}
            />
          ))}
        </ul>
      )}
      <Failures texts={[failure === undefined ? undefined : `${FAILURE_PREFIX}${failure}`, setupFailure]} />
      <p className={`${SECTION_CLASS}-more`}>{MORE_CLIS_HINT}</p>
    </section>
  )
}
