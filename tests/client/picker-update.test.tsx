// @vitest-environment jsdom
/// <reference lib="dom" />

/** The plugin's update notice in the picker: the dot on the button and the strip in the popover. */

import { cleanup, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PICKER_UPDATE_DOT_CLASS } from '../../src/client/picker/picker-styles.ts'
import { UPDATE_STRIP_CLASS } from '../../src/client/picker/update-strip.tsx'
import { createUpdateNotice } from '../../src/client/update-notice.ts'
import type { UpdateNotice } from '../../src/client/update-notice.ts'
import { openPicker, renderPicker, trigger } from '../fixtures/picker-harness.tsx'

afterEach(cleanup)

const STATUS = {
  installed: '1.0.0',
  update: { version: '1.0.1', url: 'https://github.com/bigcoder84/dsh-anycli/releases/tag/v1.0.1' },
}

async function checkedNotice(): Promise<UpdateNotice> {
  const notice = createUpdateNotice(async () => STATUS, { getItem: () => null, setItem: () => undefined })
  await notice.check()
  return notice
}

const dot = (): Element | null => trigger().querySelector(`.${PICKER_UPDATE_DOT_CLASS}`)
const strip = (): HTMLElement | null => document.querySelector<HTMLElement>(`.${UPDATE_STRIP_CLASS}`)

describe('the update notice in the picker', () => {
  it('shows neither the dot nor the strip without a notice', async () => {
    const h = renderPicker()
    expect(dot()).toBeNull()
    await openPicker(h)
    expect(strip()).toBeNull()
  })

  it('flags a newer version on the button and names it in its labels', async () => {
    renderPicker({ overrides: { updateNotice: await checkedNotice() } })
    expect(dot()).not.toBeNull()
    expect(trigger().getAttribute('title')).toBe('选择模型和思考深度（插件有新版本 1.0.1）')
    expect(trigger().getAttribute('aria-label')).toContain('插件有新版本 1.0.1')
  })

  it('offers 去更新 and 稍后 at the bottom of the popover, and passes over the version on 稍后', async () => {
    const openPluginPage = vi.fn(() => true)
    const h = renderPicker({ overrides: { updateNotice: await checkedNotice(), openPluginPage } })
    await openPicker(h)
    const row = strip()
    if (row === null) throw new Error('no strip')
    expect(row.textContent).toContain('插件有新版本 1.0.1')
    expect(row.textContent).toContain('当前 1.0.0')
    expect(
      within(row)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['稍后', '去更新'])
    await h.user.click(within(row).getByRole('button', { name: '稍后' }))
    expect(strip()).toBeNull()
    expect(dot()).toBeNull()
    expect(openPluginPage).not.toHaveBeenCalled()
  })

  it('takes 去更新 to the plugin page and closes the popover', async () => {
    const openPluginPage = vi.fn(() => true)
    const h = renderPicker({ overrides: { updateNotice: await checkedNotice(), openPluginPage } })
    await openPicker(h)
    const row = strip()
    if (row === null) throw new Error('no strip')
    await h.user.click(within(row).getByRole('button', { name: '去更新' }))
    expect(openPluginPage).toHaveBeenCalledOnce()
    expect(strip()).toBeNull()
  })

  it('says where to go when the picker has no way to the plugin page', async () => {
    const h = renderPicker({ overrides: { updateNotice: await checkedNotice() } })
    await openPicker(h)
    const row = strip()
    if (row === null) throw new Error('no strip')
    await h.user.click(within(row).getByRole('button', { name: '去更新' }))
    expect(strip()?.textContent).toContain('没能打开插件页')
  })
})
