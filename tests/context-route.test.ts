import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { contextHandler } from '../src/context-route.ts'
import { connectionFor, connectionOn023, peerAs } from './fixtures/route-connection.ts'

interface Options {
  rejection?: 401
  method?: string
  /** Set to call the route as DSH 0.2.3 does, with the Peer it admitted. */
  peer?: ReturnType<typeof peerAs>
}

async function post(body: unknown, { rejection, method = 'POST', peer }: Options = {}) {
  const known = (sessionId: string, provider: string): boolean => sessionId === 'dsh-1' && provider === 'cli-codex'
  const usageFor = vi.fn((sessionId: string, provider: string) =>
    known(sessionId, provider) ? { used: 90_000, size: 200_000 } : undefined,
  )
  const tokensFor = (sessionId: string, provider: string) =>
    known(sessionId, provider) ? { input: 10, cachedRead: 90, cachedWrite: 0, output: 5 } : undefined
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
  const req = Object.assign(Readable.from([Buffer.from(text)]), { method, headers: {} }) as unknown as IncomingMessage
  const connection = peer === undefined ? connectionFor(rejection) : connectionOn023()
  await contextHandler({ contextUsageFor: usageFor, tokenUsageFor: tokensFor }, connection)(req, res, peer)
  return { status: captured.status, json: JSON.parse(captured.body) as unknown, usageFor }
}

describe('context route', () => {
  it('answers with what the CLI reported for the session', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-codex' })
    expect(result.json).toEqual({
      success: true,
      data: {
        usage: { used: 90_000, size: 200_000 },
        tokens: { input: 10, cachedRead: 90, cachedWrite: 0, output: 5 },
      },
    })
  })

  it('answers DSH 0.2.3 with the Peer it admitted', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-codex' }, { peer: peerAs() })
    expect(result.status).toBe(200)
    expect(result.usageFor).toHaveBeenCalledWith('dsh-1', 'cli-codex')
  })

  it('answers null while the CLI has reported nothing', async () => {
    const result = await post({ sessionId: 'dsh-2', provider: 'cli-codex' })
    expect(result.json).toEqual({ success: true, data: { usage: null, tokens: null } })
  })

  it('refuses a request the connection rejects', async () => {
    const result = await post({ sessionId: 'dsh-1', provider: 'cli-codex' }, { rejection: 401 })
    expect(result.status).toBe(401)
    expect(result.usageFor).not.toHaveBeenCalled()
  })

  it('takes POST only', async () => {
    expect((await post({}, { method: 'GET' })).status).toBe(405)
  })

  it.each([
    ['a body without a session', { provider: 'cli-codex' }],
    ['a body that is not JSON', '{nope'],
  ])('rejects %s', async (_name, body) => {
    expect((await post(body)).status).toBe(400)
  })
})
