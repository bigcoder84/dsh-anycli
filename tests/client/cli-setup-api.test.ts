import { describe, expect, it, vi } from 'vitest'
import { createCliSetupApi } from '../../src/client/cli-setup-api.ts'

const ENTRY = {
  id: 'cli-claude',
  state: 'missing',
  downloadable: true,
  running: { step: 'download', elapsedMs: 3_000 },
  failure: { message: 'code E404', detail: 'npm error code E404' },
}

const reply =
  (body: unknown, status = 200) =>
  (_input: string, _init: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('createCliSetupApi', () => {
  it('posts each call to the setup route and reads every CLI back', async () => {
    const post = vi.fn(reply({ success: true, data: { clis: [ENTRY] } }))
    const api = createCliSetupApi(post)
    expect(await api.read()).toEqual([ENTRY])
    await api.detect()
    await api.act('cli-claude', 'cancel')
    expect(post.mock.calls[0]?.[0]).toBe('/dsh-anycli/cli-setup')
    expect(post.mock.calls.map(([, init]) => init.body)).toEqual([
      '{}',
      '{"action":"detect"}',
      '{"provider":"cli-claude","action":"cancel"}',
    ])
  })

  it('leaves out rows it cannot read, and fills optional parts with nothing', async () => {
    const clis = [
      { id: 'cli-grok', state: 'checking' },
      { id: 'cli-bad', state: 'gone' },
      { id: 'cli-x', state: 'ready', downloadable: 'yes', running: { step: 'fly' }, failure: { detail: 'x' } },
      { id: 'cli-y', state: 'ready', running: { step: 'download' }, failure: { message: 'm' } },
      null,
    ]
    expect(await createCliSetupApi(reply({ success: true, data: { clis } })).read()).toEqual([
      { id: 'cli-grok', state: 'checking', downloadable: false, running: undefined, failure: undefined },
      { id: 'cli-x', state: 'ready', downloadable: false, running: undefined, failure: undefined },
      { id: 'cli-y', state: 'ready', downloadable: false, running: undefined, failure: { message: 'm', detail: '' } },
    ])
  })

  it("reports the route's own error, or the status when there is no readable answer", async () => {
    await expect(createCliSetupApi(reply({ success: false, error: '没有这个 CLI' }, 404)).read()).rejects.toThrow(
      '没有这个 CLI',
    )
    const html = () => Promise.resolve(new Response('<html>', { status: 502 }))
    await expect(createCliSetupApi(html).read()).rejects.toThrow('HTTP 502')
    await expect(createCliSetupApi(reply({ success: false }, 500)).read()).rejects.toThrow('HTTP 500')
    await expect(createCliSetupApi(reply({ success: true, data: {} })).read()).rejects.toThrow('无法识别')
  })
})
