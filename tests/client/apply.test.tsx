// @vitest-environment jsdom
/// <reference lib="dom" />

/**
 * What `apply` puts into the harness, reached the way the harness does: capturing what it
 * registers into each slot. `SessionMark` is not exported, so it is rendered from there too.
 * The model picker has tests of its own (picker*.test.tsx).
 */

import { cleanup, render } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DirectorySelection, DirectoryState } from '../../src/client/choices.ts'
import { apply, inject } from '../../src/client/index.tsx'
import type { ModeApi } from '../../src/client/mode-api.ts'
import type { SessionRowValues } from '../../src/client/provider-marks.ts'
import type { PluginManager, PluginManagerContext, ReadPluginStatus } from '../../src/client/update-check.ts'
import type { UpdateNotice } from '../../src/client/update-notice.ts'
import { MODE_ROUTE_PREFIX } from '../../src/constants.ts'
import { createStore } from '../fixtures/client-store.ts'
import type { TestStore } from '../fixtures/client-store.ts'

interface SelectResult {
  error?: { message?: string }
}
interface SessionState {
  blank?: boolean
  removed?: boolean
}

interface Registration {
  readonly options: { name: string; id: string; order?: number; inject(sessionId: string): unknown }
  readonly component: unknown
}

interface Harness {
  readonly directory: TestStore<DirectoryState>
  readonly session: TestStore<SessionState>
  readonly list: TestStore<{ byId: Readonly<Record<string, SessionRowValues | undefined>> }>
  readonly load: ReturnType<typeof vi.fn<() => Promise<unknown>>>
  readonly select: ReturnType<typeof vi.fn<(selection: DirectorySelection) => Promise<SelectResult>>>
  readonly effects: (() => () => void)[]
  readonly slots: Map<string, Registration>
  /** Every registration in call order; `slots` alone cannot hold two entries sharing an id. */
  readonly registrations: Registration[]
  readonly injected: (readonly string[])[]
  /** What each `inject` runs once its services are up, by the services' names. */
  readonly pending: Map<string, unknown>
  subagent: unknown
}

const DEEPSEEK_GROUP = {
  id: 'deepseek-official',
  name: 'DeepSeek',
  models: [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }],
}
const CLI_STATE: DirectoryState = {
  groups: [
    { id: 'cli-claude', name: 'Claude Code', models: [{ id: 'default', name: 'Claude Code' }] },
    { id: 'cli-codex', name: 'Codex CLI', models: [{ id: 'default', name: 'Codex CLI' }] },
    DEEPSEEK_GROUP,
  ],
  current: { provider: 'cli-claude', model: 'default' },
}

function harness(state: DirectoryState = CLI_STATE, result: () => Promise<SelectResult> = () => Promise.resolve({})) {
  const slots = new Map<string, Registration>()
  const registrations: Registration[] = []
  const effects: (() => () => void)[] = []
  const h: Harness = {
    directory: createStore(state),
    session: createStore<SessionState>({ blank: true }),
    list: createStore({ byId: {} }),
    load: vi.fn<() => Promise<unknown>>(() => Promise.resolve()),
    select: vi.fn<(selection: DirectorySelection) => Promise<SelectResult>>(result),
    effects,
    slots,
    registrations,
    injected: [],
    pending: new Map(),
    subagent: undefined,
  }
  apply({
    effect: (run) => {
      effects.push(run)
    },
    // The terminal entry and add-to-chat have their own tests; here only their requests are recorded.
    inject: (deps: readonly string[], run: unknown) => {
      h.injected.push(deps)
      h.pending.set(deps.join(), run)
      return undefined
    },
    slots: {
      inject: (_name, add) => add(),
      register: (options, component) => {
        const registration = { options, component }
        registrations.push(registration)
        slots.set(options.id, registration)
        return undefined
      },
    },
    modelDirectories: { directoryFor: () => ({ store: h.directory, load: h.load, select: h.select }) },
    sessions: {
      binding: () => ({ session: h.session }),
      list: h.list,
      subagentAddress: () => h.subagent,
    },
  })
  return h
}

function registered(h: Harness, id: string): Registration {
  const registration = h.slots.get(id)
  if (registration === undefined) throw new Error(`nothing registered as ${id}`)
  return registration
}

/** Render a slot entry the way the harness does: injected props, plus the session id. */
function renderSlot(h: Harness, id: string, sessionId = 's1') {
  const { options, component } = registered(h, id)
  const Component = component as ComponentType<Record<string, unknown>>
  const injected = options.inject(sessionId) as Record<string, unknown>
  return render(<Component {...injected} sessionId={sessionId} />)
}

const bodyOf = (init: RequestInit): Record<string, unknown> =>
  typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('apply', () => {
  it('asks for the services it uses', () => {
    expect(inject).toEqual(['slots', 'modelDirectories', 'sessions'])
  })

  it('registers the model picker, the session marks, the context meter, the background views, the ghost text and the settings section in their slots', () => {
    const h = harness()
    expect(h.registrations.map(({ options }) => [options.id, options.name, options.order])).toEqual([
      ['dsh-anycli.picker', 'conversation.input.right', 1000],
      ['dsh-anycli.session-mark', 'sidebar.session.row.leading', 20],
      ['dsh-anycli.context-meter', 'conversation.composer.dock', undefined],
      ['dsh-anycli.background-tasks', 'conversation.input.dock', 10],
      ['dsh-anycli.background-badge', 'sidebar.session.row.trailing', undefined],
      ['dsh-anycli.session-status-mark', 'sidebar.session.row.trailing', undefined],
      ['dsh-anycli.suggestion-ghost', 'conversation.input.overlay', undefined],
      ['dsh-anycli.usage', 'sidebar.footer.action', undefined],
      ['dsh-anycli.settings', 'settings.section', 50],
      ['dsh-anycli.settings', 'settings.section.icon', undefined],
    ])
  })

  it('defers the update check, the plugin page, the picker\'s shortcut and teamwork, the terminal entry, the files default, the 变更 page, startup scripts, 新建 Worktree and "添加到对话" until their services are available', () => {
    const h = harness()
    // The update check, the plugin page, the picker's services and "添加到对话" are not switchable; the others
    // wait on their switches, which start out on.
    const always = [
      ['remote', 'remote.pluginManager'],
      ['pluginNavigation'],
      ['remote', 'remote.agentTeams'],
      ['shortcuts'],
      ['contextMenus'],
    ]
    expect(h.injected).toEqual(always)
    const disposers = h.effects.map((run) => run())
    expect(h.injected).toEqual([
      ...always,
      ['sidebarRight'],
      ['sidebarRight', 'sidebarRightTabs'],
      ['sidebarRightTabs', 'slots'],
      ['contextMenus', 'workspaces', 'sessions', 'uiWorkspace', 'slots'],
      ['sidebarRight', 'webTerminals'],
    ])
    for (const dispose of disposers) dispose()
  })

  it('shows what the plugin manager offers in the picker and the settings page, until it goes away', async () => {
    const h = harness()
    const { updateNotice } = registered(h, 'dsh-anycli.picker').options.inject('s1') as { updateNotice: UpdateNotice }
    const { readPluginStatus } = h.registrations
      .find(({ options }) => options.name === 'settings.section')
      ?.options.inject('') as { readPluginStatus: ReadPluginStatus }
    expect(updateNotice.getSnapshot()).toEqual({ phase: 'hidden' })
    const pluginManager: PluginManager = {
      listBundles: async () => ({ ok: true, value: [{ name: 'dsh-anycli', version: '1.0.4', update: 'registry' }] }),
      listVersions: async () => ({
        ok: true,
        value: { status: 'listed', versions: [{ version: '1.0.5', prerelease: false, bundle: true }] },
      }),
    }
    const disposers: (() => void)[] = []
    const up = h.pending.get('remote,remote.pluginManager') as Parameters<PluginManagerContext['inject']>[1]
    up({ remote: { pluginManager }, effect: (run) => disposers.push(run()) })
    await vi.waitFor(() => {
      expect(updateNotice.getSnapshot()).toEqual({ phase: 'available', current: '1.0.4', latest: '1.0.5' })
    })
    await expect(readPluginStatus()).resolves.toMatchObject({ installed: '1.0.4', update: { version: '1.0.5' } })
    for (const dispose of disposers) dispose()
    await expect(readPluginStatus()).resolves.toEqual({})
  })

  it('installs its styles and removes them on dispose', () => {
    const h = harness()
    const dispose = h.effects[0]?.()
    const tag = document.head.querySelector('style[data-plugin="dsh-anycli"]')
    expect(tag?.textContent).toContain('.dsh-cli-picker-popover')
    expect(tag?.textContent).toContain('.dsh-cli-session-mark')
    expect(tag?.textContent).toContain('.dsh-cli-terminal-entry')
    expect(tag?.textContent).toContain('.dsh-cli-ghost')
    expect(tag?.textContent).toContain('[data-row-key^="session:"]')
    expect(tag?.textContent).toContain('.dsh-anycli-changes-row')
    expect(tag?.textContent).toContain('.dsh-wt-dialog')
    expect(tag?.textContent).toContain('.dsh-wtg-header')
    expect(tag?.textContent).toContain('.dsh-cli-tasks-row')
    dispose?.()
    expect(document.head.querySelector('style[data-plugin="dsh-anycli"]')).toBeNull()
  })

  it('offers the model picker only to sessions that are not addressed subagents', () => {
    const h = harness()
    const menu = registered(h, 'dsh-anycli.picker').options
    expect(menu.inject('s1')).toMatchObject({ available: true, session: h.session })
    h.subagent = { parent: 's0' }
    expect(menu.inject('s1')).toMatchObject({ available: false })
  })

  it('swallows catalog load failures, which land in the directory the picker shows', async () => {
    const h = harness()
    h.load.mockRejectedValueOnce(new Error('offline'))
    const face = registered(h, 'dsh-anycli.picker').options.inject('s1') as { load: () => void }
    face.load()
    await Promise.resolve()
    expect(h.load).toHaveBeenCalledTimes(1)
  })

  // The picker's inject is where the mode route meets the browser: the fetch must be
  // called on `window`, not passed bare, and every render of a session gets the same API.
  it('gives the picker an API that posts for that session through window.fetch', async () => {
    const h = harness()
    const face = registered(h, 'dsh-anycli.picker').options.inject('mode-seat-1') as { modes: ModeApi }
    const reply = {
      success: true,
      data: {
        modes: {
          configId: 'permission_mode',
          current: 'default',
          options: [{ value: 'default', name: 'Default' }],
        },
      },
    }
    const fetchSpy = vi.fn((_input: string, _init: RequestInit) =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(reply) } as unknown as Response),
    )
    vi.stubGlobal('fetch', fetchSpy)
    try {
      expect(window.fetch).toBe(fetchSpy)
      await expect(face.modes.read('cli-claude')).resolves.toMatchObject({ modes: { current: 'default' } })
      const call = fetchSpy.mock.calls.at(0)
      expect(call?.[0]).toBe(MODE_ROUTE_PREFIX)
      expect(call?.[1].method).toBe('POST')
      expect(bodyOf(call?.[1] ?? {})).toEqual({ sessionId: 'mode-seat-1', provider: 'cli-claude' })
      const again = registered(h, 'dsh-anycli.picker').options.inject('mode-seat-1') as { modes: ModeApi }
      expect(again.modes).toBe(face.modes)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('hands the session mark the list of sessions it draws from', () => {
    const h = harness()
    expect(registered(h, 'dsh-anycli.session-status-mark').options.inject('s1')).toEqual({ list: h.list })
  })

  it('hands the task bar the session and its background routes, and the badge the shared counts', () => {
    const h = harness()
    const bar = registered(h, 'dsh-anycli.background-tasks').options.inject('s1') as Record<string, unknown>
    expect(Object.keys(bar).sort()).toEqual(['background', 'counts', 'directory', 'facts', 'sessionId'])
    expect(bar.sessionId).toBe('s1')
    expect(registered(h, 'dsh-anycli.background-tasks').options.inject('s1')).toMatchObject({
      background: bar.background,
    })
    const badge = registered(h, 'dsh-anycli.background-badge').options.inject('s1') as { running: unknown }
    expect(registered(h, 'dsh-anycli.background-badge').options.inject('s2')).toEqual({ running: badge.running })
    // The bar and the badge follow the same counts.
    expect(bar.counts).toBe(badge.running)
  })

  it('hands the ghost text the session, the suggestion route and the one switch every session shares', () => {
    const h = harness()
    const ghost = registered(h, 'dsh-anycli.suggestion-ghost').options.inject('s1') as Record<string, unknown>
    expect(Object.keys(ghost).sort()).toEqual([
      'directory',
      'load',
      'select',
      'session',
      'suggestionSwitch',
      'suggestions',
    ])
    const other = registered(h, 'dsh-anycli.suggestion-ghost').options.inject('s2') as Record<string, unknown>
    expect(other.suggestionSwitch).toBe(ghost.suggestionSwitch)
  })
})

describe('SessionMark', () => {
  it('shows the mark of the provider a session row is on', () => {
    const h = harness()
    h.list.set({
      byId: { s1: { projectionValues: { modelSelection: { next: { provider: 'cli-codex', model: 'x' } } } } },
    })
    const { container } = renderSlot(h, 'dsh-anycli.session-mark')
    expect(container.querySelector('.dsh-cli-session-mark [data-cli-mark="codex"]')).not.toBeNull()
  })

  it('shows nothing for a row with no provider, and follows list updates', () => {
    const h = harness()
    const { container } = renderSlot(h, 'dsh-anycli.session-mark')
    expect(container.innerHTML).toBe('')
    h.list.set({
      byId: { s1: { projectionValues: { modelSelection: { lastUsed: { provider: 'cli-mine', model: 'x' } } } } },
    })
    expect(container.querySelector('[data-cli-mark="cli"]')).not.toBeNull()
  })
})
