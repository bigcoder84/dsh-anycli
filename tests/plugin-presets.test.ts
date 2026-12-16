import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import type * as Os from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MODEL_ID } from '../src/constants.ts'
import { collect, user } from './fixtures/cli-session-helpers.ts'
import {
  WAIT,
  addAgent,
  emitSessionEvent,
  harness,
  onlyAdapter,
  openTurn,
  request,
  start,
  stopStarted,
  warnings,
} from './fixtures/plugin-harness.ts'
import type { Harness } from './fixtures/plugin-harness.ts'

// The fallback probe directory lives under the user's home; point it at a scratch
// directory so the suite never writes to the real one.
const home = vi.hoisted(() => ({ dir: '' }))
vi.mock('node:os', async (importOriginal) => {
  const actual = await importOriginal<typeof Os>()
  return { ...actual, homedir: () => home.dir }
})

beforeEach(() => {
  home.dir = mkdtempSync(join(tmpdir(), 'anycli-user-'))
})

afterEach(stopStarted)

/** Let the deferred preset switch run, so a test can tell it did not happen. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 20))
}

/** A session on `preset` whose composer has moved to `provider`, as the harness logs it. */
function chooses(h: Harness, preset: string, provider: string) {
  const added = addAgent(h, { preset })
  added.select({ provider, model: DEFAULT_MODEL_ID })
  emitSessionEvent(h, 'dsh-1', { type: 'model/selection', data: { provider } })
  return added
}

// A CLI brings its own tools and its own way of working, so DSH's presets (PTC, creator,
// minimal, custom ones) mean nothing to it: a CLI session always runs on the standard one.
describe('CliBridge and agent presets', () => {
  it('puts a session on the standard preset when its composer moves to a CLI', async () => {
    const h = harness()
    await start(h)
    const { agent } = chooses(h, 'ptc', 'cli-fake')
    await vi.waitFor(() => expect(h.presetSelect).toHaveBeenCalledWith(agent, 'standard'), WAIT)
    expect(h.presets.get(agent.ctx)).toBe('standard')
  })

  it('puts a session that opens on a CLI on the standard preset', async () => {
    const h = harness()
    await start(h)
    const { agent, select } = addAgent(h, { preset: 'cordis' })
    select({ provider: 'cli-fake', model: DEFAULT_MODEL_ID })
    await h.root.serial('agent/created', { agent, source: 'startup' })
    await vi.waitFor(() => expect(h.presetSelect).toHaveBeenCalledWith(agent, 'standard'), WAIT)
  })

  it('moves a preset that names a CLI to the standard one once it has picked the CLI', async () => {
    const h = harness()
    await start(h)
    const { agent, select } = addAgent(h, { preset: 'cli-fake' })
    h.root.emit('agent-preset/selected', agent.id, 'cli-fake')
    await vi.waitFor(() => expect(h.presetSelect).toHaveBeenCalledWith(agent, 'standard'), WAIT)
    expect(select).toHaveBeenCalledWith({ provider: 'cli-fake', model: DEFAULT_MODEL_ID })
  })

  it('leaves sessions on DSH’s own models with the preset they chose', async () => {
    const h = harness()
    await start(h)
    chooses(h, 'ptc', 'deepseek-official')
    await settle()
    expect(h.presetSelect).not.toHaveBeenCalled()
  })

  it('leaves a session already on the standard preset alone', async () => {
    const h = harness()
    await start(h)
    chooses(h, 'standard', 'cli-fake')
    await settle()
    expect(h.presetSelect).not.toHaveBeenCalled()
  })

  // The harness locks a session's preset once it has begun, so asking would only fail.
  it('leaves a session that has begun with its preset', async () => {
    const h = harness()
    await start(h)
    const { agent, select } = addAgent(h, { preset: 'ptc' })
    h.started.add(agent.session)
    select({ provider: 'cli-fake', model: DEFAULT_MODEL_ID })
    emitSessionEvent(h, 'dsh-1', { type: 'model/selection', data: { provider: 'cli-fake' } })
    await settle()
    expect(h.presetSelect).not.toHaveBeenCalled()
  })

  it('logs instead of throwing when the harness will not switch the preset', async () => {
    const h = harness()
    await start(h)
    h.presetSelect.mockRejectedValueOnce(new Error('standard is broken'))
    chooses(h, 'ptc', 'cli-fake')
    await vi.waitFor(
      () =>
        expect(warnings(h)).toContain('anycli: could not put dsh-1 on the standard preset: Error: standard is broken'),
      WAIT,
    )
  })

  // A session that began in PTC mode before this release stays there, and that preset's
  // executor takes nothing but run_code, so a CLI's tool calls could never run in it.
  it('refuses a CLI turn in a PTC session without starting the CLI', async () => {
    const h = harness()
    await start(h)
    addAgent(h, { preset: 'ptc' })
    openTurn(h, 'dsh-1', ['m1'])
    const stream = onlyAdapter(h).stream(request({ messages: [user('m1', 'hello')] }))
    await expect(collect(stream)).rejects.toMatchObject({
      code: 'CLI_WRONG_PRESET',
      message: 'Fake CLI 只能在标准模式下运行，这个会话是 PTC 模式。请新建会话后再选 Fake CLI。',
    })
    expect(h.subprocess.spawned).toEqual([])
  })
})
