import { describe, expect, it } from 'vitest'
import { LAUNCH_SCRIPT_STYLES } from '../../src/client/launch-script-styles.ts'
import { TERMINAL_ENTRY_STYLES } from '../../src/client/terminal-entry.tsx'

/**
 * The harness's Button stylesheet is added after ours and sets padding, color and radius
 * with one class (`.sm { padding: 0 10px }`). A rule of ours that ties with it loses, which
 * once squeezed the header glyphs into the 8px left between the paddings.
 */
const HOST_BUTTON_WEIGHT = 1

interface Rule {
  readonly selectors: readonly string[]
  readonly body: string
}

function rules(css: string): Rule[] {
  return css
    .split('}')
    .map((part) => part.split('{'))
    .filter((pair): pair is [string, string] => pair.length === 2)
    .map(([selector, body]) => ({ selectors: selector.split(',').map((one) => one.trim()), body }))
}

/** Classes and attribute selectors, the part of specificity these rules compete on. */
function classWeight(selector: string): number {
  return (selector.match(/\.[\w-]+|\[[^\]]+\]/g) ?? []).length
}

/** Every selector that targets the button itself (not its glyph) and sets one of the properties. */
function buttonSelectors(css: string, buttonClass: string, properties: RegExp): string[] {
  return rules(css)
    .filter((rule) => properties.test(rule.body))
    .flatMap((rule) => rule.selectors)
    .filter((selector) => selector.includes(`.${buttonClass}`) && !/\s/.test(selector))
}

/** The width a rule gives the glyph inside a button. */
function glyphSize(css: string, buttonClass: string): string | undefined {
  const rule = rules(css).find((one) => one.selectors.includes(`.${buttonClass} svg`))
  return rule?.body.match(/width:\s*([\d.]+px)/)?.[1]
}

const HOST_CONTESTED = /\b(padding|color|border-(top|bottom)-(left|right)-radius)\s*:/

describe.each([
  ['terminal button', TERMINAL_ENTRY_STYLES, 'dsh-cli-terminal-entry'],
  ['startup script run button', LAUNCH_SCRIPT_STYLES, 'dsh-ls-run'],
  ['startup script menu button', LAUNCH_SCRIPT_STYLES, 'dsh-ls-more'],
  ['startup script row button', LAUNCH_SCRIPT_STYLES, 'dsh-ls-icon-button'],
])('%s styles', (_name, css, buttonClass) => {
  it('out-weigh the harness Button rules that load after them', () => {
    const selectors = buttonSelectors(css, buttonClass, HOST_CONTESTED)
    expect(selectors.length).toBeGreaterThan(0)
    for (const selector of selectors) expect(classWeight(selector), selector).toBeGreaterThan(HOST_BUTTON_WEIGHT)
  })
})

describe('session header glyphs', () => {
  it.each([
    [TERMINAL_ENTRY_STYLES, 'dsh-cli-terminal-entry'],
    [LAUNCH_SCRIPT_STYLES, 'dsh-ls-run'],
  ])('match the 16px glyphs of the harness header buttons beside them', (css, buttonClass) => {
    expect(glyphSize(css, buttonClass)).toBe('16px')
  })
})
