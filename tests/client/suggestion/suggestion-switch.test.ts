import { describe, expect, it, vi } from 'vitest'
import { createSuggestionSwitch } from '../../../src/client/suggestion/suggestion-switch.ts'

function setup(
  read: () => Promise<boolean>,
  save: (enabled: boolean) => Promise<boolean> = (on) => Promise.resolve(on),
) {
  const api = { readSwitch: vi.fn(read), saveSwitch: vi.fn(save) }
  const store = createSuggestionSwitch(api)
  const heard = vi.fn()
  store.subscribe(heard)
  return { api, store, heard }
}

describe('createSuggestionSwitch', () => {
  it('knows nothing until the plugin answers', () => {
    const { store } = setup(() => Promise.resolve(true))
    expect(store.getSnapshot()).toEqual({ enabled: undefined, saving: false, failure: undefined })
  })

  it('takes the value the plugin reads', async () => {
    const { store, heard } = setup(() => Promise.resolve(false))
    store.load()
    await vi.waitFor(() => {
      expect(store.getSnapshot().enabled).toBe(false)
    })
    expect(heard).toHaveBeenCalled()
  })

  it('shows a save in flight, then the value the plugin kept', async () => {
    const { api, store } = setup(() => Promise.resolve(true))
    store.set(false)
    expect(store.getSnapshot().saving).toBe(true)
    await vi.waitFor(() => {
      expect(store.getSnapshot()).toEqual({ enabled: false, saving: false, failure: undefined })
    })
    expect(api.saveSwitch).toHaveBeenCalledWith(false)
  })

  it('keeps the value and says why when a save fails, until the next one succeeds', async () => {
    const { store } = setup(
      () => Promise.resolve(true),
      () => Promise.reject(new Error('保存设置失败，请查看日志')),
    )
    store.load()
    await vi.waitFor(() => {
      expect(store.getSnapshot().enabled).toBe(true)
    })
    store.set(false)
    await vi.waitFor(() => {
      expect(store.getSnapshot()).toEqual({ enabled: true, saving: false, failure: '保存设置失败，请查看日志' })
    })
    store.load()
    await vi.waitFor(() => {
      expect(store.getSnapshot().failure).toBeUndefined()
    })
  })

  it('stops telling a listener that left', async () => {
    const { store, heard } = setup(() => Promise.resolve(true))
    const later = vi.fn()
    const leave = store.subscribe(later)
    leave()
    store.load()
    await vi.waitFor(() => {
      expect(heard).toHaveBeenCalled()
    })
    expect(later).not.toHaveBeenCalled()
  })
})
