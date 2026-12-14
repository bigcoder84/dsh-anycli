// @vitest-environment jsdom
/// <reference lib="dom" />

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DirectoryState } from '../../../src/client/choices.ts'
import { useStore } from '../../../src/client/store.ts'
import { CliSuggestionGhost } from '../../../src/client/suggestion/ghost.tsx'
import type { GhostInputState, GhostProps } from '../../../src/client/suggestion/ghost.tsx'
import { GHOST_MARK } from '../../../src/client/suggestion/composer-dom.ts'
import type { Suggestion, SuggestionApi } from '../../../src/client/suggestion/suggestion-api.ts'
import { createSuggestionSwitch } from '../../../src/client/suggestion/suggestion-switch.ts'
import { SUGGESTION_POLL_MS } from '../../../src/client/suggestion/use-suggestion.ts'
import { createStore } from '../../fixtures/client-store.ts'
import type { TestStore } from '../../fixtures/client-store.ts'

const CLAUDE: DirectoryState = {
  groups: [{ id: 'cli-claude', name: 'Claude Code', models: [{ id: 'default', name: 'Default' }] }],
  current: { provider: 'cli-claude', model: 'default' },
}
const DEEPSEEK: DirectoryState = {
  groups: [{ id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'chat', name: 'Chat' }] }],
  current: { provider: 'deepseek-official', model: 'chat' },
}
const NEXT: Suggestion = { id: 's-1', text: 'yes, add the tests' }
const IDLE: GhostInputState = { draft: '', attachmentIds: [], phase: 'plain', queue: [] }

interface Options {
  readonly state?: DirectoryState
  readonly running?: boolean
  readonly read?: SuggestionApi['read']
  readonly insertText?: (text: string, span: unknown) => boolean
  /** Render the ghost without the harness's composer around it. */
  readonly bare?: boolean
}

/** The harness's composer as far as the ghost reads it: card, overlay seat, editor, placeholder. */
function Composer({ input, ...props }: Omit<GhostProps, 'useInput'> & { readonly input: TestStore<GhostInputState> }) {
  const useInput = <S,>(select: (state: GhostInputState) => S): S => select(useStore(input))
  return (
    <div data-composer-card="">
      <div data-composer-overlay="">
        <CliSuggestionGhost {...props} useInput={useInput} />
      </div>
      <div data-testid="surface">
        <div data-composer-input="" role="textbox" tabIndex={0} style={{ padding: '4px 8px 4px 14px' }} />
        <div data-composer-placeholder="">输入消息</div>
      </div>
    </div>
  )
}

function ghost({ state = CLAUDE, running = false, read, insertText = () => true, bare = false }: Options = {}) {
  const api = {
    read: vi.fn<SuggestionApi['read']>(read ?? (() => Promise.resolve(NEXT))),
    readSwitch: vi.fn(() => Promise.resolve(true)),
    saveSwitch: vi.fn((enabled: boolean) => Promise.resolve(enabled)),
  }
  const input = createStore<GhostInputState>(IDLE)
  const session = createStore({ blank: false, running })
  const actions = { captureInsertion: vi.fn(() => 'span'), insertText: vi.fn(insertText) }
  const suggestionSwitch = createSuggestionSwitch(api)
  const props = {
    directory: createStore(state),
    session,
    suggestions: api,
    suggestionSwitch,
    sessionId: 'dsh-1',
    inputActions: actions,
  }
  if (bare) {
    const useInput = <S,>(select: (s: GhostInputState) => S): S => select(useStore(input))
    render(<CliSuggestionGhost {...props} useInput={useInput} />)
  } else {
    render(<Composer {...props} input={input} />)
  }
  return { api, input, session, actions, suggestionSwitch }
}

const editor = (): HTMLElement => screen.getByRole('textbox')
const card = (): Element | null => document.querySelector('[data-composer-card]')
const shownText = (): string | null => document.querySelector('.dsh-cli-ghost-text')?.textContent ?? null
const findGhost = () => screen.findByText(NEXT.text)
/** Press Tab in the editor; returns whether the ghost kept the key from the harness. */
const tab = (init: KeyboardEventInit = {}, target: Element = editor()): boolean =>
  !fireEvent.keyDown(target, { key: 'Tab', ...init })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('CliSuggestionGhost', () => {
  it('shows the suggestion with a Tab keycap where the placeholder sits, hiding the placeholder', async () => {
    const { api } = ghost()
    const text = await findGhost()
    const box = text.parentElement
    expect(box?.parentElement).toBe(screen.getByTestId('surface'))
    expect(box?.querySelector('kbd')?.textContent).toBe('Tab')
    expect(box?.getAttribute('aria-hidden')).toBe('true')
    expect(box?.style.left).toBe('14px')
    expect(card()?.hasAttribute(GHOST_MARK)).toBe(true)
    expect(api.read).toHaveBeenCalledWith('dsh-1', 'cli-claude')
  })

  it('writes the suggestion into the editor on Tab, without sending, and does not offer it again', async () => {
    const { actions, input } = ghost()
    await findGhost()
    expect(tab()).toBe(true)
    expect(actions.insertText).toHaveBeenCalledWith(NEXT.text, 'span')
    input.set({ ...IDLE, draft: NEXT.text })
    input.set(IDLE)
    expect(shownText()).toBeNull()
    expect(card()?.hasAttribute(GHOST_MARK)).toBe(false)
  })

  it('keeps the ghost when the editor refuses the text', async () => {
    const { actions } = ghost({ insertText: () => false })
    await findGhost()
    tab()
    expect(actions.insertText).toHaveBeenCalled()
    expect(shownText()).toBe(NEXT.text)
  })

  it.each([
    ['with Shift', { shiftKey: true }],
    ['with a modifier', { metaKey: true }],
    ['during an IME composition', { isComposing: true }],
  ])('leaves Tab to the harness %s', async (_name, init) => {
    const { actions } = ghost()
    await findGhost()
    expect(tab(init)).toBe(false)
    expect(actions.insertText).not.toHaveBeenCalled()
  })

  it('leaves Tab alone once the editor holds text the draft has not caught up with', async () => {
    const { actions } = ghost()
    await findGhost()
    editor().textContent = 'a'
    expect(tab()).toBe(false)
    expect(actions.insertText).not.toHaveBeenCalled()
  })

  it('leaves Tab alone outside the editor', async () => {
    const { actions } = ghost()
    await findGhost()
    expect(tab({}, screen.getByText('输入消息'))).toBe(false)
    expect(actions.insertText).not.toHaveBeenCalled()
  })

  it.each([
    ['typing', { draft: 'a' }],
    ['an attachment', { attachmentIds: ['img-1'] }],
    ['a message being sent', { phase: 'sending' }],
    ['a queued message', { queue: [{ id: 'q' }] }],
  ])('hides behind %s and comes back once the composer is empty again', async (_name, change) => {
    const { input } = ghost()
    await findGhost()
    input.set({ ...IDLE, ...change })
    expect(shownText()).toBeNull()
    expect(card()?.hasAttribute(GHOST_MARK)).toBe(false)
    input.set(IDLE)
    expect(shownText()).toBe(NEXT.text)
  })

  it('drops the suggestion while a turn runs, and waits for the next one after it', async () => {
    vi.useFakeTimers()
    const answers: (Suggestion | null)[] = [NEXT, null, null, { id: 's-2', text: 'Commit it.' }]
    const { session } = ghost({ read: () => Promise.resolve(answers.shift() ?? null) })
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(shownText()).toBe(NEXT.text)
    session.set({ blank: false, running: true })
    expect(shownText()).toBeNull()
    session.set({ blank: false, running: false })
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(shownText()).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 2))
    expect(shownText()).toBe('Commit it.')
  })

  it('asks a session that comes into view only once', async () => {
    vi.useFakeTimers()
    const { api } = ghost({ read: () => Promise.resolve(null) })
    await act(() => vi.advanceTimersByTimeAsync(SUGGESTION_POLL_MS * 5))
    expect(api.read).toHaveBeenCalledTimes(1)
  })

  it('stays out of a session off a CLI', async () => {
    const { api } = ghost({ state: DEEPSEEK })
    await act(() => Promise.resolve())
    expect(api.read).not.toHaveBeenCalled()
    expect(shownText()).toBeNull()
  })

  it('goes the moment suggestions are switched off', async () => {
    const { suggestionSwitch } = ghost()
    await findGhost()
    suggestionSwitch.set(false)
    await vi.waitFor(() => {
      expect(shownText()).toBeNull()
    })
    expect(card()?.hasAttribute(GHOST_MARK)).toBe(false)
  })

  it('draws nothing outside a composer', async () => {
    const { api } = ghost({ bare: true })
    await vi.waitFor(() => {
      expect(api.read).toHaveBeenCalled()
    })
    expect(shownText()).toBeNull()
  })
})
