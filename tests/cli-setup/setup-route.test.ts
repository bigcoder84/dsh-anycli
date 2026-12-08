import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import type { SetupEntry } from '../../src/cli-setup/cli-setup.ts'
import { cliSetupHandler, registerCliSetupRoute } from '../../src/cli-setup/setup-route.ts'
import type { SetupRoutes } from '../../src/cli-setup/setup-route.ts'
import { connectionFor } from '../fixtures/route-connection.ts'

const ENTRY: SetupEntry = { id: 'cli-claude', state: 'missing', downloadable: true }

function requestOf(body: unknown, method = 'POST'): IncomingMessage {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return Object.assign(Readable.from([Buffer.from(text)]), { method, headers: {} }) as unknown as IncomingMessage
}

async function post(
  body: unknown,
  { routes = {}, rejection, method }: { routes?: Partial<SetupRoutes>; rejection?: 401; method?: string } = {},
) {
  const all: SetupRoutes = {
    list: vi.fn(() => [ENTRY]),
    act: vi.fn(() => true),
    detect: vi.fn(() => Promise.resolve()),
    ...routes,
  }
  const warn = vi.fn()
  const captured = { status: 0, body: '' }
  const res = {
    writeHead: (status: number) => {
      captured.status = status
    },
    end: (chunk?: string) => {
      captured.body = chunk ?? ''
    },
  } as unknown as ServerResponse
  await cliSetupHandler(all, connectionFor(rejection), warn)(requestOf(body, method), res)
  return { ...captured, json: JSON.parse(captured.body) as unknown, routes: all, warn }
}

describe('CLI setup route', () => {
  it('refuses a request the connection rejects', async () => {
    const result = await post({}, { rejection: 401 })
    expect(result.status).toBe(401)
    expect(result.routes.list).not.toHaveBeenCalled()
  })

  it('takes POST only', async () => {
    expect((await post({}, { method: 'GET' })).status).toBe(405)
  })

  it('lists every CLI for an empty body', async () => {
    expect((await post({})).json).toEqual({ success: true, data: { clis: [ENTRY] } })
  })

  it('starts or stops a download and answers with the state after it', async () => {
    const result = await post({ provider: 'cli-claude', action: 'download' })
    expect(result.routes.act).toHaveBeenCalledWith('cli-claude', 'download')
    await post({ provider: 'cli-claude', action: 'cancel' }, { routes: { act: result.routes.act } })
    expect(result.routes.act).toHaveBeenCalledWith('cli-claude', 'cancel')
  })

  it('checks the programs again without waiting for the check, logging one that fails', async () => {
    const detect = vi.fn(() => Promise.reject(new Error('shell gone')))
    const result = await post({ action: 'detect' }, { routes: { detect } })
    expect(result.status).toBe(200)
    await vi.waitFor(() => {
      expect(result.warn).toHaveBeenCalledWith(expect.stringContaining('shell gone'))
    })
  })

  it('answers 404 for a CLI the setup does not know', async () => {
    expect((await post({ provider: 'cli-nope', action: 'download' }, { routes: { act: () => false } })).status).toBe(
      404,
    )
  })

  it('rejects a body of the wrong shape, or too large', async () => {
    expect((await post({ action: 'install', provider: 'cli-claude' })).status).toBe(400)
    expect((await post({ action: 'download' })).status).toBe(400)
    expect((await post([])).status).toBe(400)
    expect((await post('{not json')).status).toBe(400)
    expect((await post({ provider: 'x'.repeat(5_000), action: 'download' })).status).toBe(413)
  })

  it('logs an unexpected failure and shows a plain message', async () => {
    const list = vi.fn((): readonly SetupEntry[] => {
      throw new Error('disk gone')
    })
    const result = await post({}, { routes: { list } })
    expect(result.status).toBe(500)
    expect(result.json).toEqual({ success: false, error: '读取 CLI 下载状态失败，请查看日志' })
    expect(result.warn).toHaveBeenCalledWith(expect.stringContaining('disk gone'))
  })

  it('registers under its own path', () => {
    const register = vi.fn(() => () => undefined)
    const routes: SetupRoutes = { list: () => [], act: () => true, detect: () => Promise.resolve() }
    registerCliSetupRoute({ register }, routes, connectionFor(), vi.fn())
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ kind: 'prefix', path: '/dsh-anycli/cli-setup' }))
  })
})
