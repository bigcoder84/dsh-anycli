/**
 * The settings page's 界面交互 tab: one switch per addition to the harness's interface, so a
 * user who prefers the original interaction can turn that addition off.
 * @module dsh-anycli/client/features-section
 */

import type { ReactElement } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { FEATURES } from './feature-settings.ts'
import type { FeatureInfo, FeatureSettings } from './feature-settings.ts'
import { useStore } from './store.ts'
import { SuggestionRow } from './suggestion/index.ts'
import type { SuggestionSwitch } from './suggestion/index.ts'

const FEATURES_INTRO = 'AnyCLI 在 DeepSeek Harness 上加入的交互。关闭某一项即恢复原来的交互，立即生效。'
const PAGE_CLASS = 'dsh-anycli-settings'

function FeatureRow({
  feature,
  enabled,
  settings,
}: {
  readonly feature: FeatureInfo
  readonly enabled: boolean
  readonly settings: FeatureSettings
}) {
  return (
    <li className={`${PAGE_CLASS}-row`}>
      <div>
        <div className={`${PAGE_CLASS}-title`}>{feature.title}</div>
        <div className={`${PAGE_CLASS}-desc`}>{feature.description}</div>
      </div>
      <Switch
        checked={enabled}
        label={feature.title}
        onChange={(next) => {
          settings.set(feature.id, next)
        }}
      />
    </li>
  )
}

/**
 * @param props.settings - the feature settings the switches read and write.
 * @param props.suggestions - the ghost text's switch, which the plugin keeps; absent leaves it out.
 * @returns the section.
 */
export function FeaturesSection({
  settings,
  suggestions,
}: {
  readonly settings: FeatureSettings
  readonly suggestions?: SuggestionSwitch | undefined
}): ReactElement {
  const flags = useStore(settings)
  return (
    <section>
      <p className={`${PAGE_CLASS}-intro`}>{FEATURES_INTRO}</p>
      <ul className={`${PAGE_CLASS}-list`}>
        {FEATURES.map((feature) => (
          <FeatureRow key={feature.id} feature={feature} enabled={flags[feature.id]} settings={settings} />
        ))}
        {suggestions === undefined ? null : <SuggestionRow store={suggestions} />}
      </ul>
    </section>
  )
}
