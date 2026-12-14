import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { registerSuggestionRoute, suggestionHandler } from '../src/suggestion-route.ts'
import type { SuggestionRouteDeps } from '../src/suggestion-route.ts'
import { SUGGESTION_ROUTE } from '../src/constants.ts'
import { connectionFor, connectionOn023, peerAs } from './fixtures/route-connection.ts'

const PREDICTED = { id: 's-1', text: 'yes, add the tests' }

interface Options {
  readonly rejection?: 401
  readonly method?: string
  readonly peer?: ReturnType<typeof peerAs>
  readonly enabled?: boolean
  readonly save?: SuggestionRouteDeps['settings']['set']
}

function deps({ enabled = true, save }: Options = {}) {
  const state = { enabled }
  const set = vi.fn(
    save ??
      ((next: boolean) => {
        state.enabled = next
        return Promise.resolve()
      }),
  )
  const promptSuggestionFor = vi.fn((sessionId: string, provider: string) =>
    sessionId === 'dsh-1' && provider === 'cli-claude' ? PREDICTED : undefined,
  )
  const warn = vi.fn()
  const settings = {
    get enabled() {
      return state.enabled
    },
    set,
  }
  return { sessions: { promptSuggestionFor }, settings, warn }
}

async function post(body: unknown, options: Options = {}) {
  const captured = { status: 0, body: '' }
  const res = {
    writeHead: (status: number) => {
      captured.status = status
    },
    end: (chunk?: string) => {
      captured.body = chunk ?? ''
    },
  } as unknown as ServerResponse
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const req = Object.assign(Readable.from([Buffer.from(text)]), {
    method: options.method ?? 'POST',
    headers: {},
  }) as unknown as IncomingMessage
  const connection = options.peer === undefined ? connectionFor(options.rejection) : connectionOn023()
  const routeDeps = deps(options)
  await suggestionHandler(routeDeps, connection)(req, res, options.peer)
  return { status: captured.status, json: JSON.parse(captured.body) as unknown, ...routeDeps }
}

describe('suggestion route', () => {
  it('answers with the suggestion the session’s CLI published', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-claude' })
    expect(result.json).toEqual({ success: true, data: { enabled: true, suggestion: PREDICTED } })
  })

  it('answers null while the CLI predicted nothing', async () => {
    const result = await post({ sessionId: 'dsh-2', provider: 'cli-claude' })
    expect(result.json).toEqual({ success: true, data: { enabled: true, suggestion: null } })
  })

  it('shows no suggestion while suggestions are off, even one a running CLI still made', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-claude' }, { enabled: false })
    expect(result.json).toEqual({ success: true, data: { enabled: false, suggestion: null } })
    expect(result.sessions.promptSuggestionFor).not.toHaveBeenCalled()
  })

  it('answers the switch alone', async () => {
    const result = await post({}, { enabled: false })
    expect(result.json).toEqual({ success: true, data: { enabled: false } })
  })

  it('saves the switch and answers its new value', async () => {
    const result = await post({ enabled: false })
    expect(result.settings.set).toHaveBeenCalledWith(false)
    expect(result.json).toEqual({ success: true, data: { enabled: false } })
  })

  it('reports a save that failed, and logs it', async () => {
    const result = await post({ enabled: false }, { save: () => Promise.reject(new Error('disk full')) })
    expect(result.status).toBe(500)
    expect(result.json).toEqual({ success: false, error: '保存设置失败，请查看日志' })
    expect(result.warn).toHaveBeenCalledWith(expect.stringContaining('disk full'))
  })

  it('answers DSH 0.2.3 with the Peer it admitted', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-claude' }, { peer: peerAs() })
    expect(result.status).toBe(200)
  })

  it.each([
    ['a session without its CLI', { sessionId: 'dsh-1' }],
    ['a switch that is not a boolean', { enabled: 'off' }],
    ['a body that is not an object', [1]],
  ])('refuses %s', async (_name, body) => {
    const result = await post(body)
    expect(result.status).toBe(400)
    expect(result.json).toEqual({ success: false, error: '请求格式不正确' })
  })

  it('refuses a body it cannot parse', async () => {
    expect((await post('{')).status).toBe(400)
  })

  it('refuses a body larger than any request it takes', async () => {
    expect((await post({ sessionId: 'x'.repeat(8 * 1024), provider: 'cli-claude' })).status).toBe(413)
  })

  it('refuses a request the connection rejects', async () => {
    expect((await post({}, { rejection: 401 })).status).toBe(401)
  })

  it('only takes POST', async () => {
    expect((await post({}, { method: 'GET' })).status).toBe(405)
  })

  it('registers under its own path', () => {
    const register = vi.fn(() => () => undefined)
    registerSuggestionRoute({ register }, deps(), connectionFor())
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ kind: 'prefix', path: SUGGESTION_ROUTE }))
  })
})
