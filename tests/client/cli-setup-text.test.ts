import { describe, expect, it } from 'vitest'
import type { CliSetupEntry } from '../../src/client/cli-setup-api.ts'
import { buttonOf, elapsedText, statusOf } from '../../src/client/cli-setup-text.ts'

const MISSING: CliSetupEntry = { id: 'cli-claude', state: 'missing', downloadable: true }

describe('elapsedText', () => {
  it('shows minutes and padded seconds', () => {
    expect(elapsedText(65_400)).toBe('1:05')
    expect(elapsedText(-5)).toBe('0:00')
  })
})

describe('statusOf', () => {
  it('says a ready CLI is ready, and nothing more', () => {
    expect(statusOf({ ...MISSING, state: 'ready', downloadable: false })).toEqual({ tone: 'ok', text: '已就绪' })
  })

  it('names what a running job is doing, timing a download or an install but not a check', () => {
    expect(statusOf({ ...MISSING, running: { step: 'download', elapsedMs: 42_000 } })).toEqual({
      tone: 'run',
      text: '正在下载… 0:42',
    })
    expect(statusOf({ ...MISSING, running: { step: 'install', elapsedMs: 3_000 } }).text).toBe('正在安装… 0:03')
    expect(statusOf({ ...MISSING, running: { step: 'check', elapsedMs: 3_000 } }).text).toBe('正在检测…')
  })

  it('says why a download failed, with the whole output as a tooltip', () => {
    expect(statusOf({ ...MISSING, failure: { message: 'code E404', detail: 'npm error code E404' } })).toEqual({
      tone: 'bad',
      text: '下载失败：code E404',
      detail: 'npm error code E404',
    })
    expect(statusOf({ ...MISSING, failure: { message: 'offline', detail: '' } }).detail).toBe('offline')
  })

  it('reads the other states plainly', () => {
    expect(statusOf(MISSING).text).toBe('未下载')
    expect(statusOf({ ...MISSING, downloadable: false }).text).toBe('未安装')
    expect(statusOf({ ...MISSING, state: 'checking' }).text).toBe('正在检测…')
    expect(statusOf({ ...MISSING, state: 'outdated' })).toEqual({ tone: 'warn', text: '版本不对，需要重新下载' })
    expect(statusOf({ ...MISSING, state: 'unknown' }).text).toBe('看不出是否已下载')
  })
})

describe('buttonOf', () => {
  it('offers download, retry after a failure, and cancel while it runs', () => {
    expect(buttonOf(MISSING)).toEqual({ action: 'download', icon: 'download', label: '下载' })
    expect(buttonOf({ ...MISSING, failure: { message: 'x', detail: '' } })).toEqual({
      action: 'download',
      icon: 'retry',
      label: '重试',
    })
    expect(buttonOf({ ...MISSING, running: { step: 'install', elapsedMs: 0 } })).toEqual({
      action: 'cancel',
      icon: 'cancel',
      label: '取消',
    })
  })

  it('offers nothing when there is nothing to do, or only a check runs', () => {
    expect(buttonOf({ ...MISSING, state: 'ready', downloadable: false })).toBeUndefined()
    expect(buttonOf({ ...MISSING, running: { step: 'check', elapsedMs: 0 } })).toBeUndefined()
  })
})
