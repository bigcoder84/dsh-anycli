/**
 * The ghost text's switch in the settings page's 界面交互 tab. Unlike the tab's other rows it is
 * kept by the plugin, not the browser, because it also decides how CLIs start (see
 * src/suggestion-settings.ts); the row reads it when it opens.
 * @module dsh-anycli/client/suggestion/suggestion-row
 */

import { useEffect } from 'react'
import type { ReactElement } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useStore } from '../store.ts'
import type { SuggestionSwitch } from './suggestion-switch.ts'

const TITLE = '输入框里的下一句建议'
const DESCRIPTION =
  'Claude Code 和 Codex 回复完一轮后，会预测你接下来可能要说的话，以灰色文字显示在空的输入框里，按 Tab 填入，不会直接发送。' +
  '关闭后不再显示，之后启动的 CLI 也不再生成建议（Codex 生成建议要在每轮结束后额外请求一次模型）。'
/** The settings page's row classes, shared with the tab's other rows. */
const PAGE_CLASS = 'dsh-anycli-settings'
const FAILURE_CLASS = 'dsh-anycli-suggestion-failure'

export const SUGGESTION_ROW_STYLES = `
.${FAILURE_CLASS} { margin-top: 4px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
`

/**
 * @param props.store - the switch, as the plugin keeps it.
 * @returns the row.
 */
export function SuggestionRow({ store }: { readonly store: SuggestionSwitch }): ReactElement {
  const { enabled, saving, failure } = useStore(store)
  useEffect(() => {
    store.load()
  }, [store])
  return (
    <li className={`${PAGE_CLASS}-row`}>
      <div>
        <div className={`${PAGE_CLASS}-title`}>{TITLE}</div>
        <div className={`${PAGE_CLASS}-desc`}>{DESCRIPTION}</div>
        {failure === undefined ? null : (
          <div className={FAILURE_CLASS} role="alert">
            {failure}
          </div>
        )}
      </div>
      <Switch
        checked={enabled ?? true}
        disabled={enabled === undefined || saving}
        label={TITLE}
        onChange={(next) => {
          store.set(next)
        }}
      />
    </li>
  )
}
