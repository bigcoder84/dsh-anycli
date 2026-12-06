/**
 * Open this plugin's page in DSH's 插件 panel, which checks the npm registry and offers 更新
 * when a newer version is out. The plugin manager hands other plugins `pluginNavigation` for
 * this; until it is up, or on a host without it, there is nowhere to go, and the caller says
 * where to look instead.
 * @module dsh-anycli/client/plugin-page
 */

/** The npm package the 插件 panel lists this plugin under; a test keeps it in step with package.json. */
export const PACKAGE_NAME = 'dsh-anycli'

/** The plugin manager's cross-plugin navigation, narrowed to the one call made here. */
interface PluginNavigation {
  openBundle(packageName: string): void
}

/** The parts of the harness's client context this needs. */
export interface PluginPageContext {
  inject(
    deps: ['pluginNavigation'],
    apply: (child: {
      readonly pluginNavigation: PluginNavigation
      effect(run: () => () => void, label?: string): void
    }) => void,
  ): void
}

/** Opens the plugin's page; false when the 插件 panel cannot be reached. */
export type OpenPluginPage = () => boolean

/**
 * Follow the plugin manager's navigation while it is up.
 * @param ctx - the plugin's client context.
 * @returns opens this plugin's page in the 插件 panel.
 */
export function registerPluginPage(ctx: PluginPageContext): OpenPluginPage {
  let navigation: PluginNavigation | undefined
  ctx.inject(['pluginNavigation'], (child) => {
    child.effect(() => {
      navigation = child.pluginNavigation
      return () => {
        navigation = undefined
      }
    }, 'anycli: plugin page')
  })
  return () => {
    if (navigation === undefined) return false
    navigation.openBundle(PACKAGE_NAME)
    return true
  }
}
