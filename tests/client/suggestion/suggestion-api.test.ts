import { describe, expect, it, vi } from 'vitest'
import { createSuggestionApi } from '../../../src/client/suggestion/suggestion-api.ts'
import { SUGGESTION_ROUTE } from '../../../src/constants.ts'

const reply = (body: unknown, status = 200): Response =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

function api(body: unknown, status?: number) {
  const post = vi.fn((_input: string, _init: RequestInit) => Promise.resolve(reply(body, status)))
  return { post, suggestions: createSuggestionApi(post) }
}

const sent = (post: ReturnType<typeof api>['post']): unknown => JSON.parse(post.mock.calls[0]?.[1].body as string)

describe('createSuggestionApi', () => {
  it('asks for a session’s suggestion on its CLI', async () => {
    const { post, suggestions } = api({ success: true, data: { enabled: true, suggestion: { id: 's', text: 'go' } } })
    expect(await suggestions.read('dsh-1', 'cli-claude')).toEqual({ id: 's', text: 'go' })
    expect(post.mock.calls[0]?.[0]).toBe(SUGGESTION_ROUTE)
    expect(sent(post)).toEqual({ sessionId: 'dsh-1', provider: 'cli-claude' })
  })

  it.each([
    ['none', null],
    ['one without text', { id: 's', text: '' }],
    ['one without an id', { text: 'go' }],
  ])('reads %s as no suggestion', async (_name, suggestion) => {
    const { suggestions } = api({ success: true, data: { enabled: true, suggestion } })
    expect(await suggestions.read('dsh-1', 'cli-claude')).toBeNull()
  })

  it('reads the switch', async () => {
    const { post, suggestions } = api({ success: true, data: { enabled: false } })
    expect(await suggestions.readSwitch()).toBe(false)
    expect(sent(post)).toEqual({})
  })

  it('saves the switch and answers what the plugin kept', async () => {
    const { post, suggestions } = api({ success: true, data: { enabled: true } })
    expect(await suggestions.saveSwitch(true)).toBe(true)
    expect(sent(post)).toEqual({ enabled: true })
  })

  it('reports the plugin’s own reason for a failure', async () => {
    const { suggestions } = api({ success: false, error: '保存设置失败，请查看日志' }, 500)
    await expect(suggestions.saveSwitch(false)).rejects.toThrow('保存设置失败，请查看日志')
  })

  it('reports the status of an answer that is not the plugin’s', async () => {
    const { suggestions } = api('<html>bad gateway</html>', 502)
    await expect(suggestions.readSwitch()).rejects.toThrow('HTTP 502')
  })

  it('refuses a switch that is not one', async () => {
    const { suggestions } = api({ success: true, data: { enabled: 'yes' } })
    await expect(suggestions.readSwitch()).rejects.toThrow('HTTP 200')
  })
})
