import { describe, expect, it, vi } from 'vitest'
import type { SessionConfigOption } from '@agentclientprotocol/sdk'
import type { CliSessionOptions } from '../src/cli-session.ts'
import type { CliModelList, CliSpeedList } from '../src/model-options.ts'
import { collect, finishOf, setupWith, textOf, user } from './fixtures/cli-session-helpers.ts'

const modelOption = (current = 'gpt-fast'): SessionConfigOption => ({
  id: 'model',
  name: 'Model',
  category: 'model',
  type: 'select',
  currentValue: current,
  options: [
    { value: 'gpt-fast', name: 'GPT Fast' },
    { value: 'gpt-slow', name: 'GPT Slow' },
  ],
})

/** As codex-acp reports it while the active model has a fast tier. */
const fastOption = (current = 'off'): SessionConfigOption => ({
  id: 'fast-mode',
  name: 'Fast mode',
  category: 'model_config',
  type: 'select',
  currentValue: current,
  options: [
    { value: 'off', name: 'Off' },
    { value: 'on', name: 'On' },
  ],
})

const known: CliModelList = {
  configId: 'model',
  current: 'gpt-fast',
  options: [{ value: 'gpt-fast', name: 'GPT Fast' }],
  speed: {
    configId: 'fast-mode',
    current: 'off',
    options: [
      { value: 'off', name: 'Off' },
      { value: 'on', name: 'On' },
    ],
  },
}

const end = () => 'end_turn' as const

describe('CliSession fast mode', () => {
  it('knows the fast mode from the catalog before the CLI starts', () => {
    const { session } = setupWith({ knownModels: () => known }, end)
    expect(session.speed).toEqual(known.speed)
    expect(session.pendingSpeed).toBeUndefined()
  })

  it('switches a running CLI at once', async () => {
    const { fake, session } = setupWith({}, end)
    fake.configOptions = [modelOption(), fastOption()]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    fake.setConfigResult = [modelOption(), fastOption('on')]
    await expect(session.switchSpeed('on')).resolves.toMatchObject({ current: 'on' })
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'fast-mode', value: 'on' }])
    expect(session.speed?.current).toBe('on')
  })

  // There is no CLI session to change before the first message.
  it('holds a pick made before the CLI started and sends it with the first message', async () => {
    const { fake, session } = setupWith({ knownModels: () => known }, end)
    fake.configOptions = [modelOption(), fastOption()]
    fake.setConfigResult = [modelOption(), fastOption('on')]
    await expect(session.switchSpeed('on')).resolves.toMatchObject({ current: 'off' })
    expect(session.pendingSpeed).toBe('on')
    expect(fake.setConfigCalls).toEqual([])
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'fast-mode', value: 'on' }])
    expect(session.pendingSpeed).toBeUndefined()
  })

  it('starts on a pick handed over from the session it replaces', async () => {
    const { fake, session } = setupWith({ knownModels: () => known, initialSpeed: 'on' }, end)
    fake.configOptions = [modelOption(), fastOption()]
    fake.setConfigResult = [modelOption(), fastOption('on')]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'fast-mode', value: 'on' }])
  })

  // A model is applied first, and switching to one without a fast tier takes the option away.
  it('drops the fast mode once the CLI moves to a model without it', async () => {
    const { fake, session } = setupWith({}, end, end)
    fake.configOptions = [modelOption(), fastOption('on')]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(session.speed?.current).toBe('on')
    fake.setConfigResult = [modelOption('gpt-slow')]
    await collect(session.stream({ messages: [user('1', 'hi'), user('2', 'again')], model: 'gpt-slow' }))
    expect(session.speed).toBeUndefined()
  })

  it('follows a fast mode the CLI changed by itself', async () => {
    const { fake, session } = setupWith({}, end)
    fake.configOptions = [modelOption(), fastOption()]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    fake.update({ sessionUpdate: 'config_option_update', configOptions: [modelOption(), fastOption('on')] })
    expect(session.speed?.current).toBe('on')
  })

  it('sends the message anyway when the CLI refuses the pick, and says so', async () => {
    const onSpeedRefused = vi.fn((_value: string) => {})
    const { fake, session } = setupWith({ knownModels: () => known, initialSpeed: 'on', onSpeedRefused }, end)
    fake.configOptions = [modelOption(), fastOption()]
    fake.setConfigError = new Error('tier unavailable')
    const chunks = await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(textOf(chunks)).toContain('OpenCode 无法开启快速模式：tier unavailable')
    expect(textOf(chunks)).toContain('快速模式关闭')
    expect(finishOf(chunks)?.reason.kind).toBe('stop')
    expect(fake.prompts).toHaveLength(1)
    expect(onSpeedRefused).toHaveBeenCalledWith('on')
    expect(session.pendingSpeed).toBeUndefined()
  })

  it('refuses a value the CLI never offered', async () => {
    const { fake, session } = setupWith({}, end)
    fake.configOptions = [modelOption(), fastOption()]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    await expect(session.switchSpeed('turbo')).rejects.toMatchObject({ code: 'CLI_SPEED_FAILED' })
    expect(fake.setConfigCalls).toEqual([])
  })

  // The model is applied first; once it has no fast tier, the pick made for the default model
  // cannot apply, and must not linger to turn fast mode on for some later model.
  it('refuses a pick when the model the first message runs on has no fast mode', async () => {
    const onSpeedRefused = vi.fn((_value: string) => {})
    const { fake, session } = setupWith({ knownModels: () => known, initialSpeed: 'on', onSpeedRefused }, end)
    fake.configOptions = [modelOption(), fastOption()]
    fake.setConfigResult = [modelOption('gpt-slow')]
    const chunks = await collect(session.stream({ messages: [user('1', 'hi')], model: 'gpt-slow' }))
    expect(textOf(chunks)).toContain('OpenCode 无法开启快速模式：当前模型不支持快速模式。这条消息按普通速度发送。')
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'model', value: 'gpt-slow' }])
    expect(onSpeedRefused).toHaveBeenCalledWith('on')
    expect(session.pendingSpeed).toBeUndefined()
  })
})

/** As Grok Build 2.0.15 reports its fast tier: no category, and the values are strings. */
const grokFast = (current: string): SessionConfigOption => ({
  id: 'fast',
  name: 'Speed',
  type: 'select',
  currentValue: current,
  options: [
    { value: 'false', name: 'Standard' },
    { value: 'true', name: 'Fast' },
  ],
})

const grokSpeed = (current: string): CliSpeedList => ({
  configId: 'fast',
  current,
  options: [
    { value: 'false', name: 'Standard' },
    { value: 'true', name: 'Fast' },
  ],
})

/**
 * What the probe learned: the CLI starts on `gpt-fast` with fast mode on, as a Grok Build
 * default of `gpt-fast[fast=true]` does, and its walk saw `gpt-slow` with fast mode off.
 */
const grokKnown: CliModelList = {
  configId: 'model',
  current: 'gpt-fast',
  options: [
    { value: 'gpt-fast', name: 'GPT Fast' },
    { value: 'gpt-slow', name: 'GPT Slow' },
  ],
  speed: grokSpeed('true'),
  speeds: { 'gpt-fast': grokSpeed('true'), 'gpt-slow': grokSpeed('false') },
}

/** Grok Build keeps fast mode on across a switch between models that both have it. */
const carryingSwitch =
  (fast: string) =>
  (value: string): Promise<SessionConfigOption[]> =>
    Promise.resolve(
      value === 'gpt-slow' ? [modelOption('gpt-slow'), grokFast(fast)] : [modelOption('gpt-slow'), grokFast(value)],
    )

/** A session the registry started, having shown `shown` for the selected model `gpt-slow`. */
const shownWith = (shown: CliSpeedList | null, extra: Partial<CliSessionOptions> = {}) =>
  setupWith({ knownModels: () => grokKnown, shownSpeed: shown, ...extra }, end, end)

const toSlow = { messages: [user('1', 'hi')], model: 'gpt-slow' }

describe("CliSession with Grok Build's fast mode", () => {
  it('switches a running CLI by the values it reported', async () => {
    const { fake, session } = setupWith({}, end)
    fake.configOptions = [modelOption(), grokFast('false')]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    fake.setConfigResult = [modelOption(), grokFast('true')]
    await expect(session.switchSpeed('true')).resolves.toMatchObject({ current: 'true' })
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'fast', value: 'true' }])
  })

  it('words a refused pick of true as turning fast mode on', async () => {
    const { fake, session } = setupWith({ knownModels: () => grokKnown, initialSpeed: 'true' }, end)
    fake.configOptions = [modelOption(), grokFast('false')]
    fake.setConfigError = new Error('tier unavailable')
    const chunks = await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(textOf(chunks)).toContain('OpenCode 无法开启快速模式：tier unavailable')
    expect(textOf(chunks)).toContain('快速模式关闭')
  })

  // Starting can take seconds; the bolt must not jump to the default model's value meanwhile.
  it('shows what the composer showed until the CLI reports', () => {
    const { session } = shownWith(grokSpeed('false'))
    expect(session.speed?.current).toBe('false')
    expect(shownWith(null).session.speed).toBeUndefined()
  })

  // The composer showed fast mode off for the selected model; switching to it carried it on.
  it('sends the fast mode shown before the CLI started when the switch carried another', async () => {
    const { fake, session } = shownWith(grokSpeed('false'))
    fake.configOptions = [modelOption(), grokFast('true')]
    fake.setConfigAnswer = carryingSwitch('true')
    const chunks = await collect(session.stream(toSlow))
    expect(fake.setConfigCalls).toEqual([
      { sessionId: 'acp-1', configId: 'model', value: 'gpt-slow' },
      { sessionId: 'acp-1', configId: 'fast', value: 'false' },
    ])
    expect(session.speed?.current).toBe('false')
    expect(textOf(chunks)).not.toContain('快速模式')
  })

  it('leaves the CLI alone when it comes up on what was shown', async () => {
    const { fake, session } = shownWith(grokSpeed('true'))
    fake.configOptions = [modelOption(), grokFast('true')]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    expect(fake.setConfigCalls).toEqual([])
  })

  // Fast mode uses more, so it must never run while nothing on screen said it was on.
  it('turns fast mode off when the composer showed no bolt', async () => {
    const { fake, session } = shownWith(null)
    fake.configOptions = [modelOption(), grokFast('true')]
    fake.setConfigAnswer = carryingSwitch('true')
    await collect(session.stream(toSlow))
    expect(fake.setConfigCalls.at(-1)).toEqual({ sessionId: 'acp-1', configId: 'fast', value: 'false' })
  })

  it('sends a pick made before the CLI started rather than what was shown', async () => {
    const { fake, session } = shownWith(grokSpeed('false'), { initialSpeed: 'true' })
    fake.configOptions = [modelOption(), grokFast('true')]
    fake.setConfigAnswer = carryingSwitch('false')
    await collect(session.stream(toSlow))
    expect(fake.setConfigCalls.at(-1)).toEqual({ sessionId: 'acp-1', configId: 'fast', value: 'true' })
  })

  // Once the CLI runs, the composer shows what it reports, so only the first message has a
  // shown value to keep.
  it('follows the CLI after the first message', async () => {
    const { fake, session } = shownWith(grokSpeed('true'))
    fake.configOptions = [modelOption(), grokFast('true')]
    await collect(session.stream({ messages: [user('1', 'hi')] }))
    fake.setConfigAnswer = carryingSwitch('true')
    await collect(session.stream({ messages: [user('1', 'hi'), user('2', 'again')], model: 'gpt-slow' }))
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'model', value: 'gpt-slow' }])
    expect(session.speed?.current).toBe('true')
  })

  it('says nothing when the model shown with fast mode off turns out to have none', async () => {
    const { fake, session } = shownWith(grokSpeed('false'))
    fake.configOptions = [modelOption(), grokFast('true')]
    fake.setConfigResult = [modelOption('gpt-slow')]
    const chunks = await collect(session.stream(toSlow))
    expect(fake.setConfigCalls).toEqual([{ sessionId: 'acp-1', configId: 'model', value: 'gpt-slow' }])
    expect(textOf(chunks)).not.toContain('快速模式')
  })

  // The bolt showed on, so the user hears that this message ran at normal speed.
  it('says so when the model shown with fast mode on turns out to have none', async () => {
    const { fake, session } = shownWith(grokSpeed('true'))
    fake.configOptions = [modelOption(), grokFast('true')]
    fake.setConfigResult = [modelOption('gpt-slow')]
    const chunks = await collect(session.stream(toSlow))
    expect(textOf(chunks)).toContain('OpenCode 无法开启快速模式：当前模型不支持快速模式。这条消息按普通速度发送。')
  })
})
