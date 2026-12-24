/**
 * The pills beside the settings page's title: the plugin's version and a link to this plugin's
 * repository.
 * When DSH's 插件 page offers a newer version, the version pill turns into a link to its notes.
 * @module dsh-anycli/client/settings-about
 */

import { useEffect, useState } from 'react'
import type { ReactElement } from 'react'
import type { AvailableUpdate, PluginStatus, ReadPluginStatus } from './update-check.ts'

/** Replaced with package.json's version by scripts/build-client.mjs; undefined when run from source. */
declare const __DSH_ANYCLI_VERSION__: string | undefined

export const PLUGIN_VERSION: string = typeof __DSH_ANYCLI_VERSION__ === 'string' ? __DSH_ANYCLI_VERSION__ : '开发版'

// This plugin's own repository, matching package.json's `repository` (a test keeps them in step).
const REPO_URL = 'https://github.com/bigcoder84/dsh-anycli'
const VERSION_LABEL = '版本'
// A release reads as v0.3.0, like the harness's own 新版本 chip; the source run keeps its word.
const versionValue = (version: string): string => (/^\d/.test(version) ? `v${version}` : version)
const UPDATE_ARROW = '↑'
const updateLabel = (version: string): string => `有新版本 v${version}，查看更新说明`
const ABOUT_CLASS = 'dsh-anycli-about'

// Pills like the harness's own header chips (插件设置, DeepSeek 余额): a hairline border on a
// faint fill, label in the secondary color and the value it names in the primary one.
export const SETTINGS_ABOUT_STYLES = `
.${ABOUT_CLASS} { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0; }
.${ABOUT_CLASS}-pill { position: relative; display: inline-flex; align-items: center; gap: 6px; box-sizing: border-box; height: 28px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-secondary, rgba(127, 127, 127, 0.08)); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 18px; text-decoration: none; white-space: nowrap; }
.${ABOUT_CLASS}-value { color: var(--dsw-alias-label-primary); font-weight: 500; }
a.${ABOUT_CLASS}-pill { cursor: pointer; }
a.${ABOUT_CLASS}-pill:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); }
.${ABOUT_CLASS}-update { gap: 0; border-color: var(--dsw-alias-state-warning-primary, #e5a03a); }
.${ABOUT_CLASS}-update .${ABOUT_CLASS}-value { margin-left: 6px; }
.${ABOUT_CLASS}-next { margin-left: 8px; padding-left: 8px; border-left: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-state-warning-primary, #e5a03a); font-weight: 500; }
a.${ABOUT_CLASS}-update:hover { border-color: var(--dsw-alias-state-warning-primary, #e5a03a); }
`

const UNKNOWN: PluginStatus = {}
const readNothing: ReadPluginStatus = () => Promise.resolve(UNKNOWN)

function usePluginStatus(readStatus: ReadPluginStatus): PluginStatus {
  const [status, setStatus] = useState(UNKNOWN)
  useEffect(() => {
    let live = true
    void readStatus().then((next) => {
      if (live) setStatus(next)
    })
    return () => {
      live = false
    }
  }, [readStatus])
  return status
}

function VersionPill(props: { readonly version: string; readonly latest: AvailableUpdate | undefined }): ReactElement {
  const { version, latest } = props
  const current = (
    <>
      {VERSION_LABEL}
      <span className={`${ABOUT_CLASS}-value`}>{versionValue(version)}</span>
    </>
  )
  if (!latest) return <span className={`${ABOUT_CLASS}-pill`}>{current}</span>
  // The pill goes straight to the release's notes, so it needs no hover hint of its own.
  return (
    <a
      className={`${ABOUT_CLASS}-pill ${ABOUT_CLASS}-update`}
      href={latest.url}
      target="_blank"
      rel="noreferrer"
      aria-label={updateLabel(latest.version)}
    >
      {current}
      <span className={`${ABOUT_CLASS}-next`}>
        {UPDATE_ARROW} v{latest.version}
      </span>
    </a>
  )
}

/**
 * @param props.readStatus - reads the installed version and the one on offer; without it, or until
 *   it answers, the pill shows the version this code was built as.
 * @returns the version and repository pills.
 */
export function SettingsAbout({
  readStatus = readNothing,
}: {
  readonly readStatus?: ReadPluginStatus | undefined
}): ReactElement {
  const { installed = PLUGIN_VERSION, update } = usePluginStatus(readStatus)
  return (
    <div className={ABOUT_CLASS}>
      <VersionPill version={installed} latest={update} />
      <a className={`${ABOUT_CLASS}-pill`} href={REPO_URL} target="_blank" rel="noreferrer">
        GitHub
      </a>
    </div>
  )
}
