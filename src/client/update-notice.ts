/**
 * The model picker's update notice: whether a newer release of this plugin is out. It asks the
 * same GitHub release check as the settings page's version pill (update-check.ts); the release
 * workflow publishes to npm and creates the release together, so the version it names is the
 * one DSH's 插件 panel offers. Checks on start, then every two hours plus a random offset, which
 * keeps well inside GitHub's unauthenticated limit. What the user passed over is kept in the
 * browser, per version.
 * @module dsh-anycli/client/update-notice
 */

import type { Store } from './store.ts'
import type { LatestRelease } from './update-check.ts'

/** How often the notice asks. */
export const NOTICE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000
/**
 * Up to this much is added to each wait, drawn again every time, so windows started together do
 * not keep asking GitHub at the same moment.
 */
export const NOTICE_CHECK_JITTER_MS = 15 * 60 * 1000
export const UPDATE_NOTICE_STORAGE_KEY = 'dsh-anycli.update-notice'

export type UpdateNoticeView =
  { readonly phase: 'hidden' } | { readonly phase: 'available'; readonly current: string; readonly latest: string }

export interface UpdateNotice extends Store<UpdateNoticeView> {
  /** Check now, then every two hours plus a random offset; returns what stops it. */
  start(): () => void
  check(): Promise<void>
  /** 稍后 passes over the version on offer. */
  dismiss(): void
}

/** The parts of `window.localStorage` used here, so tests can hand in a plain map. */
export interface UpdateNoticeStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Resolves to a release newer than the running one, or undefined when there is none or the check failed. */
export type ReleaseCheck = () => Promise<LatestRelease | undefined>

const HIDDEN: UpdateNoticeView = { phase: 'hidden' }

/** The version the user passed over, if any. */
function readDismissed(storage: UpdateNoticeStorage): string | undefined {
  try {
    const value: unknown = JSON.parse(storage.getItem(UPDATE_NOTICE_STORAGE_KEY) ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
    return 'dismissed' in value && typeof value.dismissed === 'string' ? value.dismissed : undefined
  } catch (_error: unknown) {
    // Blocked storage or a corrupt entry: nothing was passed over, so the notice shows again.
    return undefined
  }
}

function writeDismissed(storage: UpdateNoticeStorage, dismissed: string): void {
  try {
    storage.setItem(UPDATE_NOTICE_STORAGE_KEY, JSON.stringify({ dismissed }))
  } catch (_error: unknown) {
    // Blocked storage: the choice still holds until the page reloads.
  }
}

/**
 * Whether the picker's button carries the dot: while a newer version waits to be installed.
 * @param view - the notice.
 * @returns whether to show the dot.
 */
export const hasUpdateDot = (view: UpdateNoticeView): boolean => view.phase === 'available'

/** The notice behind {@link createUpdateNotice}. */
class Notice implements UpdateNotice {
  private view: UpdateNoticeView = HIDDEN
  private dismissed: string | undefined
  private checkTimer: ReturnType<typeof setTimeout> | undefined
  private listeners: ReadonlySet<() => void> = new Set()

  constructor(
    private readonly latest: ReleaseCheck,
    private readonly current: string,
    private readonly storage: UpdateNoticeStorage,
    private readonly random: () => number,
  ) {
    this.dismissed = readDismissed(storage)
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners = new Set([...this.listeners, listener])
    return () => {
      this.listeners = new Set([...this.listeners].filter((other) => other !== listener))
    }
  }

  readonly getSnapshot = (): UpdateNoticeView => this.view

  start(): () => void {
    void this.check()
    this.scheduleCheck()
    return () => {
      if (this.checkTimer !== undefined) clearTimeout(this.checkTimer)
      this.checkTimer = undefined
    }
  }

  private scheduleCheck(): void {
    const wait = NOTICE_CHECK_INTERVAL_MS + Math.round(this.random() * NOTICE_CHECK_JITTER_MS)
    this.checkTimer = setTimeout(() => {
      void this.check()
      this.scheduleCheck()
    }, wait)
  }

  async check(): Promise<void> {
    const release = await this.latest()
    const latest = release?.version
    this.set(
      latest === undefined || latest === this.dismissed
        ? HIDDEN
        : { phase: 'available', current: this.current, latest },
    )
  }

  dismiss(): void {
    const { view } = this
    if (view.phase === 'available') {
      this.dismissed = view.latest
      writeDismissed(this.storage, view.latest)
    }
    this.set(HIDDEN)
  }

  private set(next: UpdateNoticeView): void {
    this.view = next
    for (const listener of this.listeners) listener()
  }
}

/**
 * Create the notice.
 * @param latest - finds a release newer than the running one.
 * @param current - the running version, shown beside the newer one.
 * @param storage - where the passed-over version is kept.
 * @param random - draws each wait's offset, in [0, 1).
 * @returns the notice.
 */
export function createUpdateNotice(
  latest: ReleaseCheck,
  current: string,
  storage: UpdateNoticeStorage,
  random: () => number = Math.random,
): UpdateNotice {
  return new Notice(latest, current, storage, random)
}
