import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { refuseUnadmitted } from '../src/route-auth.ts'
import { admittingAs, connectionFor, connectionOn023, peerAs } from './fixtures/route-connection.ts'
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

const asResponse = (res: ReturnType<typeof responseOf>['res']): ServerResponse => res as unknown as ServerResponse

describe('route admission on DSH 0.2.3, which admits the request before the route runs', () => {
  // Its `connection.admit` throws when a plugin calls it, and the harness answered that with an
  // empty 400: the settings page could not load.
  it('lets the owner Peer through without asking the connection', () => {
    const { res } = responseOf()
    expect(refuseUnadmitted(connectionOn023(), REQUEST, asResponse(res), peerAs())).toBe(false)
    expect(res.writeHead).not.toHaveBeenCalled()
  })

  // A share viewer may watch a session but must not drive git or the CLIs.
  it('refuses a Peer that is not the owner', () => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(connectionOn023(), REQUEST, asResponse(res), peerAs('share-viewer'))).toBe(true)
    expect(captured.status).toBe(403)
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '未授权' })
  })
})

describe('route admission on DSH 0.2.2, which leaves it to the route', () => {
  it('lets the owner through without answering', () => {
    const { res } = responseOf()
    expect(refuseUnadmitted(connectionFor(), REQUEST, asResponse(res))).toBe(false)
    expect(res.writeHead).not.toHaveBeenCalled()
  })

  it('asks the connection about the request itself, headers and all', () => {
    const admit = vi.fn(() => ({ peer: peerAs() }))
    refuseUnadmitted({ admit }, REQUEST, asResponse(responseOf().res))
    expect(admit).toHaveBeenCalledWith(REQUEST)
  })

  it.each<Rejection>([401, 403])('answers %i as unauthorized', (status) => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(connectionFor(status), REQUEST, asResponse(res))).toBe(true)
    expect(captured.status).toBe(status)
    expect(captured.headers['cache-control']).toBe('no-store')
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '未授权' })
  })

  // A credential check that failed says nothing about who is asking, so the user is told to retry.
  it('answers a failed credential check as one to retry', () => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(connectionFor(503), REQUEST, asResponse(res))).toBe(true)
    expect(captured.status).toBe(503)
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '暂时无法校验登录状态，请稍后重试' })
  })

  it('refuses anyone the connection admits who is not the owner', () => {
    const { res, captured } = responseOf()
    expect(refuseUnadmitted(admittingAs('share-viewer'), REQUEST, asResponse(res))).toBe(true)
    expect(captured.status).toBe(403)
    expect(JSON.parse(captured.body)).toEqual({ success: false, error: '未授权' })
  })
})
