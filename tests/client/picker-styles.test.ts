// @vitest-environment jsdom
/// <reference lib="dom" />

/**
 * The picker's styles: it takes the harness's own model seat beside it, the harness's access
 * control steps aside on every CLI session, and every class it renders is styled.
 */

import { afterEach, describe, expect, it } from 'vitest'
import * as styles from '../../src/client/picker/picker-styles.ts'

const { PICKER_STYLES, PICKER_THUMB_SIZE: _thumb, ...classes } = styles

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
})

const displayOf = (id: string): string => {
  const node = document.getElementById(id)
  if (node === null) throw new Error(`missing ${id}`)
  return getComputedStyle(node).display
}

const bare = (html: string): string => html

function composer(picker: string, wrapSeat: (html: string) => string = bare): void {
  document.head.innerHTML = `<style>${PICKER_STYLES}</style>`
  document.body.innerHTML = `
<div data-composer-card>
  <div data-slot="conversation.input.right">${picker}</div>
  ${wrapSeat('<div id="native" data-slot="conversation.input.model" style="display: contents"><button type="button">DeepSeek</button></div>')}
  <button id="access" type="button" aria-label="访问模式：完全权限">完全权限</button>
</div>`
}

describe('PICKER_STYLES', () => {
  // DSH 0.4 puts the seat in an element of its own; 0.3 renders it right beside the picker's slot.
  it.each([
    ['beside the slot', bare],
    ['inside a wrapper', (html: string) => `<div class="model" style="display: contents">${html}</div>`],
  ])("hides the harness's model seat only when the picker is there, %s", (_shape, wrapSeat) => {
    composer('', wrapSeat)
    expect(displayOf('native')).not.toBe('none')
    composer(`<span class="${classes.PICKER_CLASS}"><button type="button">GPT</button></span>`, wrapSeat)
    expect(displayOf('native')).toBe('none')
  })

  // The access mode is DSH's stance for sessions it runs; it never decides what a CLI does.
  it("hides the harness's access control on a CLI session only", () => {
    composer(`<span class="${classes.PICKER_CLASS}"><button type="button">GPT</button></span>`)
    expect(displayOf('access')).not.toBe('none')
    composer(`<span class="${classes.PICKER_CLASS}"><button type="button" data-cli-session>GPT</button></span>`)
    expect(displayOf('access')).toBe('none')
  })

  // A CLI has no agent presets, so DSH's preset picker on a new session and the preset label in
  // a session's header step aside. DSH 0.3 wraps each plugin's slot content in an element of its
  // own; 0.2 renders it straight into the slot.
  describe.each([
    ['without slot wrappers', (html: string) => html],
    [
      'inside slot wrappers',
      (html: string) => `<div data-plugin="preset" data-slot-item style="display: contents">${html}</div>`,
    ],
  ])("the harness's agent preset, %s", (_shape, wrap) => {
    function conversation(trigger: string): void {
      document.head.innerHTML = `<style>${PICKER_STYLES}</style>`
      document.body.innerHTML = `
<div>
  <div data-slot="conversation.header" style="display: contents"><header>
    <div data-slot="conversation.session.header.actions" style="display: contents">
      ${wrap('<span id="label" title="标准模式"><svg data-icon="dsw-icon-agent-preset-outline-regular"></svg>标准模式</span>')}
      ${wrap('<button id="terminal" type="button">终端</button>')}
    </div>
  </header></div>
  <div>
    <div><div id="seat" data-slot="conversation.hero.agentPreset" style="display: contents"><button>标准模式</button></div></div>
    <div data-slot="conversation.composer.bar">
      <div data-composer-card><span class="${classes.PICKER_CLASS}">${trigger}</span></div>
    </div>
  </div>
</div>`
    }

    it('shows on a session that runs on DSH', () => {
      conversation('<button type="button">DeepSeek</button>')
      expect(displayOf('seat')).not.toBe('none')
      expect(displayOf('label')).not.toBe('none')
    })

    it('steps aside on a session that runs on a CLI, and leaves the header’s other actions', () => {
      conversation('<button type="button" data-cli-session>GPT</button>')
      expect(displayOf('seat')).toBe('none')
      expect(displayOf('label')).toBe('none')
      expect(displayOf('terminal')).not.toBe('none')
    })
  })

  // Codex Subscription's label draws its bolt before the model's name; the button keeps one
  // bolt, its own, after the level, the same as for a CLI's fast mode.
  it("moves the bolt another plugin's label draws to after the level", () => {
    const trigger = (label: string): void => {
      document.head.innerHTML = `<style>${PICKER_STYLES}</style>`
      document.body.innerHTML = `
<button class="${classes.PICKER_TRIGGER_CLASS}">
  <span data-plugin-label>${label}</span>
  <span class="${classes.PICKER_LEVEL_CLASS}">极高</span>
  <span id="bolt" class="${classes.PICKER_BOLT_CLASS}" data-hosted-bolt></span>
</button>`
    }
    trigger('<span><svg id="drawn"></svg>GPT-6.2-Sol</span>')
    expect(displayOf('drawn')).toBe('none')
    expect(displayOf('bolt')).not.toBe('none')
    trigger('<span>GPT-6.2-Sol</span>')
    expect(displayOf('bolt')).toBe('none')
  })

  it('styles every class the picker renders', () => {
    for (const name of Object.values(classes)) expect(PICKER_STYLES).toContain(`.${name}`)
  })

  // The composer switches this as its row runs out of width.
  it("follows the composer's compact display", () => {
    expect(PICKER_STYLES).toContain('var(--dsh-composer-model-text-display, block)')
  })
})
