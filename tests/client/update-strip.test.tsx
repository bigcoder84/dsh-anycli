// @vitest-environment jsdom
/// <reference lib="dom" />

/** 去更新 in the picker's update strip, which opens this plugin's page in DSH's 插件 panel. */

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UpdateStrip } from '../../src/client/picker/update-strip.tsx'
import type { PluginStatus } from '../../src/client/update-check.ts'
import { createUpdateNotice } from '../../src/client/update-notice.ts'
import type { UpdateNotice, UpdateNoticeView } from '../../src/client/update-notice.ts'

afterEach(cleanup)

function noticeShowing(view: UpdateNoticeView, check: UpdateNotice['check'] = async () => undefined): UpdateNotice {
  return {
    subscribe: () => () => undefined,
    getSnapshot: () => view,
    start: () => () => undefined,
    check,
    dismiss: vi.fn(),
  }
}

const OFFER: UpdateNoticeView = { phase: 'available', current: '1.0.0', latest: '1.0.1' }

describe('the offer', () => {
  // The plugin may have been updated in the 插件 page since the last check two hours ago.
  it('is checked again each time the picker opens on it', () => {
    const check = vi.fn(async () => undefined)
    render(<UpdateStrip notice={noticeShowing(OFFER, check)} close={vi.fn()} openPluginPage={() => true} />)
    expect(check).toHaveBeenCalledOnce()
  })

  it('goes away when the new check finds the plugin up to date', async () => {
    const statuses: PluginStatus[] = [
      { installed: '1.0.0', update: { version: '1.0.1', url: 'https://example.invalid/' } },
      { installed: '1.0.1' },
    ]
    const notice = createUpdateNotice(async () => statuses.shift() ?? {}, { getItem: () => null, setItem: vi.fn() })
    await notice.check()
    const { container } = render(<UpdateStrip notice={notice} close={vi.fn()} openPluginPage={() => true} />)
    expect(container.textContent).toContain('插件有新版本 1.0.1')
    await waitFor(() => {
      expect(container.innerHTML).toBe('')
    })
  })

  it('asks nothing while there is no newer version to confirm', () => {
    const check = vi.fn(async () => undefined)
    render(
      <UpdateStrip notice={noticeShowing({ phase: 'hidden' }, check)} close={vi.fn()} openPluginPage={() => true} />,
    )
    expect(check).not.toHaveBeenCalled()
  })
})

describe('去更新', () => {
  it('opens the plugin page and closes the picker', async () => {
    const close = vi.fn()
    const openPluginPage = vi.fn(() => true)
    render(<UpdateStrip notice={noticeShowing(OFFER)} close={close} openPluginPage={openPluginPage} />)
    await userEvent.click(screen.getByRole('button', { name: '去更新' }))
    expect(openPluginPage).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })

  it('says where to go when the 插件 panel cannot be reached, and keeps the picker open', async () => {
    const close = vi.fn()
    render(<UpdateStrip notice={noticeShowing(OFFER)} close={close} openPluginPage={() => false} />)
    expect(screen.getByText('当前 1.0.0')).toBeDefined()
    await userEvent.click(screen.getByRole('button', { name: '去更新' }))
    expect(await screen.findByText('没能打开插件页，请到左侧栏「插件」里更新 dsh-anycli')).toBeDefined()
    expect(close).not.toHaveBeenCalled()
  })

  it('shows nothing while there is no newer version', () => {
    const { container } = render(
      <UpdateStrip notice={noticeShowing({ phase: 'hidden' })} close={vi.fn()} openPluginPage={() => true} />,
    )
    expect(container.innerHTML).toBe('')
  })
})
