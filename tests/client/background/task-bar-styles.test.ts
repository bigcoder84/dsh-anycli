// @vitest-environment jsdom
/// <reference lib="dom" />

/**
 * The task bar's place in the composer stack: as narrow as the harness's queue dock, tucked
 * into the input card when nothing sits between them, and a card of its own above the queue
 * dock, which takes that seat.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { TASK_BAR_CLASSES as C, TASK_BAR_STYLES } from '../../../src/client/background/task-bar-styles.ts'

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
})

/** The harness's composer stack, with its geometry variables, around the bar. */
function stack(options: { queued: boolean }): void {
  document.head.innerHTML = `<style>${TASK_BAR_STYLES}</style>`
  document.body.innerHTML = `
<div style="--dsh-composer-dock-inset: 8px; --dsh-composer-stack-gap: 6px; --dsw-radius-lg: 12px">
  <section id="bar" class="${C.bar}"><div id="panel" class="${C.panel}"></div></section>
  ${options.queued ? '<div data-queue-dock=""></div>' : ''}
  <div data-composer-card=""></div>
</div>`
}

const styleOf = (id: string): CSSStyleDeclaration => {
  const node = document.getElementById(id)
  if (node === null) throw new Error(`missing ${id}`)
  return getComputedStyle(node)
}

/** jsdom computes no pseudo-elements, so the panel's outline above the queue is read off its rule. */
function outlineAboveQueue(): CSSStyleDeclaration {
  const rule = Array.from(document.styleSheets[0]?.cssRules ?? []).find(
    (candidate): candidate is CSSStyleRule =>
      candidate instanceof CSSStyleRule &&
      candidate.selectorText.includes('data-queue-dock') &&
      candidate.selectorText.endsWith('::after'),
  )
  if (rule === undefined) throw new Error('no outline rule above the queue dock')
  return rule.style
}

describe('TASK_BAR_STYLES', () => {
  // The queue dock subtracts two insets from its width and pads in by two more; a bar that
  // skips the padding sticks out 8px on each side of the dock right below it.
  it('pads its panel in from the composer card as far as the queue dock does', () => {
    stack({ queued: false })
    expect(styleOf('bar').paddingLeft).toBe('8px')
    expect(styleOf('bar').paddingRight).toBe('8px')
  })

  it('tucks into the input card when nothing sits between them', () => {
    stack({ queued: false })
    expect(styleOf('bar').marginBottom).toBe('-9px')
    expect(styleOf('panel').borderBottomLeftRadius).toBe('0px')
  })

  // Both would tuck 3px into whatever comes next, so the queue dock's rounded top would cut
  // into the bar's square bottom.
  it('stands as a card of its own above the queue dock', () => {
    stack({ queued: true })
    expect(styleOf('bar').marginBottom).toBe('0px')
    expect(styleOf('panel').borderBottomLeftRadius).toBe('12px')
    expect(styleOf('panel').borderBottomRightRadius).toBe('12px')
    // A var() in the shorthand leaves its longhands for the browser to fill in.
    expect(outlineAboveQueue().getPropertyValue('border-bottom')).toMatch(/^0\.5px solid /)
  })
})
