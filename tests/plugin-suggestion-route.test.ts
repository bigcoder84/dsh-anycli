import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SUGGESTION_ROUTE } from '../src/constants.ts'
import { SUGGESTION_OFF_ENV } from '../src/suggestion-settings.ts'
import { collect, textOf, user } from './fixtures/cli-session-helpers.ts'
import {
  WAIT,
  addAgent,
  harness,
  onlyAdapter,
  openTurn,
  request,
  start,
  stopStarted,
} from './fixtures/plugin-harness.ts'
import type { Harness } from './fixtures/plugin-harness.ts'
import { connectionFor } from './fixtures/route-connection.ts'
import { callRoute } from './usage/fixtures.ts'

afterEach(stopStarted)

interface Route {
  readonly path: string
  handler(req: IncomingMessage, res: ServerResponse): Promise<void>
}

const settingsFile = (h: Harness): string => join(h.dshHome, 'anycli', 'prompt-suggestions.json')

/** The suggestion route, once the plugin's web dependencies are there. */
async function suggestionRoute(h: Harness): Promise<Route> {
  const routes: Route[] = []
  h.root.provide('webServer', {
    register: (route: Route) => {
      routes.push(route)
      return () => undefined
    },
  })
  h.root.provide('connection', connectionFor())
  await vi.waitFor(() => {
    expect(routes.some((route) => route.path === SUGGESTION_ROUTE)).toBe(true)
  })
  const route = routes.find((candidate) => candidate.path === SUGGESTION_ROUTE)
  if (route === undefined) throw new Error('no suggestion route')
  return route
}

async function ask(route: Route, body: unknown): Promise<unknown> {
  const reply = await callRoute(route.handler, { method: 'POST', path: SUGGESTION_ROUTE, body: JSON.stringify(body) })
  return reply.json
}

async function turn(h: Harness, text: string): Promise<string> {
  openTurn(h, 'dsh-1', ['m1'])
  return textOf(await collect(onlyAdapter(h).stream(request({ messages: [user('m1', text)] }))))
}

// The fake CLI publishes its prediction after the prompt response, as the real adapters do.
describe('CliBridge suggestion route', () => {
  it('serves the next message the CLI predicts once its turn has ended', async () => {
    const h = harness()
    await start(h)
    addAgent(h)
    const route = await suggestionRoute(h)
    expect(await turn(h, 'SUGGEST yes, add the tests')).toBe('suggested')
    await vi.waitFor(async () => {
      expect(await ask(route, { sessionId: 'dsh-1', provider: 'cli-fake' })).toEqual({
        success: true,
        data: { enabled: true, suggestion: { id: expect.any(String) as string, text: 'yes, add the tests' } },
      })
    }, WAIT)
  })

  it('starts CLIs free to predict while suggestions are on', async () => {
    const h = harness()
    await start(h)
    addAgent(h)
    expect(await turn(h, 'WHICH SUGGESTIONS')).toBe('suggestions=on')
  })

  it('switched off, keeps the choice and starts the next CLI told not to predict', async () => {
    const h = harness()
    await start(h)
    addAgent(h)
    const route = await suggestionRoute(h)
    expect(await ask(route, { enabled: false })).toEqual({ success: true, data: { enabled: false } })
    expect(JSON.parse(readFileSync(settingsFile(h), 'utf8'))).toEqual({ version: 1, enabled: false })
    expect(await turn(h, 'WHICH SUGGESTIONS')).toBe('suggestions=off')
    expect(h.subprocess.spawned[0]?.spec.env).toMatchObject(SUGGESTION_OFF_ENV)
  })

  it('reads an off an earlier run saved before any CLI starts', async () => {
    const h = harness()
    mkdirSync(join(h.dshHome, 'anycli'), { recursive: true })
    writeFileSync(settingsFile(h), JSON.stringify({ version: 1, enabled: false }))
    await start(h)
    addAgent(h)
    expect(await turn(h, 'WHICH SUGGESTIONS')).toBe('suggestions=off')
  })
})
