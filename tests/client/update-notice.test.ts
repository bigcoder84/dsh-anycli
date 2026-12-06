import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LatestRelease } from '../../src/client/update-check.ts'
import {
  NOTICE_CHECK_INTERVAL_MS,
  NOTICE_CHECK_JITTER_MS,
  UPDATE_NOTICE_STORAGE_KEY,
  createUpdateNotice,
  hasUpdateDot,
} from '../../src/client/update-notice.ts'
import type { UpdateNoticeView } from '../../src/client/update-notice.ts'

const CURRENT = '1.0.0'
const releaseOf = (version: string): LatestRelease => ({
  version,
  url: `https://github.com/bigcoder84/dsh-anycli/releases/tag/v${version}`,
})

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

/** A release check answering `release`, which a test can change between checks. */
function fakeCheck(release: LatestRelease | undefined = releaseOf('1.0.1')) {
  return vi.fn<() => Promise<LatestRelease | undefined>>(async () => release)
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the update notice', () => {
  it('stays hidden until checked, and offers a newer release once it is', async () => {
    const notice = createUpdateNotice(fakeCheck(), CURRENT, memory())
    expect(notice.getSnapshot()).toEqual({ phase: 'hidden' })
    await notice.check()
    expect(notice.getSnapshot()).toEqual({ phase: 'available', current: '1.0.0', latest: '1.0.1' })
  })

  it('hides again once a check finds nothing newer', async () => {
    const check = fakeCheck()
    const notice = createUpdateNotice(check, CURRENT, memory())
    await notice.check()
    check.mockResolvedValueOnce(undefined)
    await notice.check()
    expect(notice.getSnapshot()).toEqual({ phase: 'hidden' })
  })

  it('checks every two hours, plus a random offset drawn again each time', () => {
    expect(NOTICE_CHECK_INTERVAL_MS).toBe(2 * 60 * 60 * 1000)
    expect(NOTICE_CHECK_JITTER_MS).toBeGreaterThan(0)
  })

  it('checks on start and then after each interval and its offset, until stopped', async () => {
    const check = fakeCheck()
    const offsets = [0.5, 1]
    const random = vi.fn(() => offsets.shift() ?? 0)
    const notice = createUpdateNotice(check, CURRENT, memory(), random)
    const stop = notice.start()
    expect(check).toHaveBeenCalledTimes(1)
    const first = NOTICE_CHECK_INTERVAL_MS + NOTICE_CHECK_JITTER_MS * 0.5
    await vi.advanceTimersByTimeAsync(first - 1)
    expect(check).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(check).toHaveBeenCalledTimes(2)
    // The next wait draws its own offset, so windows opened together drift apart.
    const second = NOTICE_CHECK_INTERVAL_MS + NOTICE_CHECK_JITTER_MS
    await vi.advanceTimersByTimeAsync(second - 1)
    expect(check).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(check).toHaveBeenCalledTimes(3)
    stop()
    await vi.advanceTimersByTimeAsync(NOTICE_CHECK_INTERVAL_MS + NOTICE_CHECK_JITTER_MS)
    expect(check).toHaveBeenCalledTimes(3)
  })

  it('tells its listeners when it changes, until they leave', async () => {
    const notice = createUpdateNotice(fakeCheck(), CURRENT, memory())
    const listener = vi.fn()
    const off = notice.subscribe(listener)
    await notice.check()
    expect(listener).toHaveBeenCalledOnce()
    off()
    notice.dismiss()
    expect(listener).toHaveBeenCalledOnce()
  })
})

describe('later', () => {
  it('passes over this version only, remembered across loads', async () => {
    const storage = memory()
    const notice = createUpdateNotice(fakeCheck(), CURRENT, storage)
    await notice.check()
    notice.dismiss()
    expect(notice.getSnapshot()).toEqual({ phase: 'hidden' })
    expect(JSON.parse(storage.map.get(UPDATE_NOTICE_STORAGE_KEY) ?? '{}')).toEqual({ dismissed: '1.0.1' })
    const again = createUpdateNotice(fakeCheck(), CURRENT, storage)
    await again.check()
    expect(again.getSnapshot()).toEqual({ phase: 'hidden' })
    const newer = createUpdateNotice(fakeCheck(releaseOf('1.0.2')), CURRENT, storage)
    await newer.check()
    expect(newer.getSnapshot()).toEqual({ phase: 'available', current: '1.0.0', latest: '1.0.2' })
  })

  it('has nothing to pass over while hidden', () => {
    const storage = memory()
    const notice = createUpdateNotice(fakeCheck(), CURRENT, storage)
    notice.dismiss()
    expect(storage.map.size).toBe(0)
  })

  it('reads a corrupt or foreign entry as nothing passed over', async () => {
    for (const raw of ['{', '[]', 'null', '{"dismissed":1}']) {
      const notice = createUpdateNotice(fakeCheck(), CURRENT, memory({ [UPDATE_NOTICE_STORAGE_KEY]: raw }))
      await notice.check()
      expect(notice.getSnapshot().phase).toBe('available')
    }
  })

  it('still hides when the browser refuses to store it', async () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const notice = createUpdateNotice(fakeCheck(), CURRENT, storage)
    await notice.check()
    notice.dismiss()
    expect(notice.getSnapshot()).toEqual({ phase: 'hidden' })
  })
})

describe('hasUpdateDot', () => {
  it('marks the button only while a newer version waits to be installed', () => {
    const views: [UpdateNoticeView, boolean][] = [
      [{ phase: 'hidden' }, false],
      [{ phase: 'available', current: '1.0.0', latest: '1.0.1' }, true],
    ]
    expect(views.map(([view]) => hasUpdateDot(view))).toEqual(views.map(([, dot]) => dot))
  })
})
