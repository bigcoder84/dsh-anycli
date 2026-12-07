import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { refuseUnadmitted } from '../src/route-auth.ts'
import { admittingAs, connectionFor } from './fixtures/route-connection.ts'
import type { Rejection } from './fixtures/route-connection.ts'

const REQUEST = {
  method: 'POST',
  headers: { host: '127.0.0.1:3081', cookie: 'session=1' },
} as unknown as IncomingMessage

function responseOf() {
  const captured = { status: 0, body: '', headers: {} as Record<string, string> }
  const res = {
    writeHead: vi.fn((status: number, headers: Record<string, string>) => {
      captured.status = status
      captured.headers = headers
    }),
    end: (chunk?: string) => {
      captured.body = chunk ?? ''
    },
  }
  return { res, captured }
}

describe('route admission', () => {
  it('lets the owner through without answering', () => {
    const { res } = responseOf()
    expect(refuseUnadmitted(connectionFor(), REQUEST, res as unknown as ServerResponse)).toBe(false)
    expect(res.writeHead).not.toHaveBeenCalled()
  })

  it('asks the connection about the request itself, headers and all', () => {
    const admit = vi.fn(() => ({ peer: { principal: { kind: 'owner' } } }))
    refuseUnadmitted({ admit }, REQUEST, responseOf().res as unknown as ServerResponse)
    expect(admit).toHaveBeenCalledWith(REQUEST)
  })

  it.each<Rejection>([401, 403])('answers %i as unauthorized', (status) => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(connectionFor(status), REQUEST, res as unknown as ServerResponse)).toBe(true)
    expect(captured.status).toBe(status)
    expect(captured.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '未授权' })
  })

  // A credential check that failed says nothing about who is asking, so the user is told to retry.
  it('answers a failed credential check as one to retry', () => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(connectionFor(503), REQUEST, res as unknown as ServerResponse)).toBe(true)
    expect(captured.status).toBe(503)
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '暂时无法校验登录状态，请稍后重试' })
  })

  // A share viewer may watch a session but must not drive git or the CLIs.
  it('refuses anyone the connection admits who is not the owner', () => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(admittingAs('share-viewer'), REQUEST, res as unknown as ServerResponse)).toBe(true)
    expect(captured.status).toBe(403)
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '未授权' })
  })
})
