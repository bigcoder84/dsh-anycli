// @vitest-environment jsdom
/// <reference lib="dom" />

import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFeatureSettings } from '../../../src/client/feature-settings.ts'
import { FeaturesSection } from '../../../src/client/features-section.tsx'
import { SuggestionRow } from '../../../src/client/suggestion/index.ts'
import { createSuggestionSwitch } from '../../../src/client/suggestion/suggestion-switch.ts'

const TITLE = '输入框里的下一句建议'

function suggestionSwitch(read: () => Promise<boolean>, save = (enabled: boolean) => Promise.resolve(enabled)) {
  const api = { readSwitch: vi.fn(read), saveSwitch: vi.fn(save) }
  return { api, store: createSuggestionSwitch(api) }
}

const toggle = (): HTMLElement => screen.getByRole('switch', { name: TITLE })

afterEach(cleanup)

describe('SuggestionRow', () => {
  it('reads the switch from the plugin when it opens, and holds still until it knows', async () => {
    const { api, store } = suggestionSwitch(() => Promise.resolve(false))
    render(<SuggestionRow store={store} />)
    expect(api.readSwitch).toHaveBeenCalledTimes(1)
    expect((toggle() as HTMLButtonElement).disabled).toBe(true)
    await vi.waitFor(() => {
      expect(toggle().getAttribute('aria-checked')).toBe('false')
    })
    expect((toggle() as HTMLButtonElement).disabled).toBe(false)
  })

  it('saves a change through the plugin', async () => {
    const { api, store } = suggestionSwitch(() => Promise.resolve(true))
    render(<SuggestionRow store={store} />)
    await vi.waitFor(() => {
      expect((toggle() as HTMLButtonElement).disabled).toBe(false)
    })
    await userEvent.click(toggle())
    expect(api.saveSwitch).toHaveBeenCalledWith(false)
    await vi.waitFor(() => {
      expect(toggle().getAttribute('aria-checked')).toBe('false')
    })
  })

  it('says why a save failed and keeps the switch where it was', async () => {
    const { store } = suggestionSwitch(
      () => Promise.resolve(true),
      () => Promise.reject(new Error('保存设置失败，请查看日志')),
    )
    render(<SuggestionRow store={store} />)
    await vi.waitFor(() => {
      expect((toggle() as HTMLButtonElement).disabled).toBe(false)
    })
    await userEvent.click(toggle())
    expect((await screen.findByRole('alert')).textContent).toBe('保存设置失败，请查看日志')
    expect(toggle().getAttribute('aria-checked')).toBe('true')
  })

  it('explains what the ghost text is and what switching it off saves', () => {
    const { store } = suggestionSwitch(() => new Promise(() => undefined))
    render(<SuggestionRow store={store} />)
    expect(screen.getByText(/按 Tab 填入，不会直接发送/)).toBeDefined()
    expect(screen.getByText(/Codex 生成建议要在每轮结束后额外请求一次模型/)).toBeDefined()
  })
})

describe('FeaturesSection with the suggestion switch', () => {
  const storage = { getItem: () => null, setItem: () => undefined }

  it('lists the switch after the interface switches', () => {
    const { store } = suggestionSwitch(() => new Promise(() => undefined))
    render(<FeaturesSection settings={createFeatureSettings(storage)} suggestions={store} />)
    const switches = screen.getAllByRole('switch')
    expect(switches.at(-1)).toBe(toggle())
  })

  it('leaves the switch out when the page has none', () => {
    render(<FeaturesSection settings={createFeatureSettings(storage)} />)
    expect(screen.queryByRole('switch', { name: TITLE })).toBeNull()
  })
})
