import { describe, expect, it } from 'vitest'
import {
  ALWAYS_APPROVE_CONFIG_ID,
  AlwaysApproveSessions,
  alwaysApproveOption,
  changesBetweenTurns,
  readAlwaysApproveReports,
  speaksXaiExtensions,
} from '../src/always-approve.ts'
import { readModeList } from '../src/model-options.ts'

const MODEL = {
  id: 'model',
  name: 'Model',
  category: 'model',
  type: 'select' as const,
  currentValue: 'grok-4.7',
  options: [{ value: 'grok-4.7', name: 'Grok 4.7' }],
}

/** What Grok Build 2.0.15 answers `initialize` with, cut down to the parts read. */
const GROK_INITIALIZE = {
  _meta: { agentVersion: '2.0.15', 'x.ai/pluginDirs': false },
  agentCapabilities: { loadSession: true, _meta: { 'x.ai/fs_notify': true } },
}

function grokSessions(): AlwaysApproveSessions {
  const sessions = new AlwaysApproveSessions()
  sessions.noteInitialize(GROK_INITIALIZE)
  return sessions
}

describe('speaksXaiExtensions', () => {
  it('recognises xAI extensions named in either place Grok names them', () => {
    expect(speaksXaiExtensions(GROK_INITIALIZE)).toBe(true)
    expect(speaksXaiExtensions({ _meta: { 'x.ai/mcp/sdk': false } })).toBe(true)
    expect(speaksXaiExtensions({ agentCapabilities: { _meta: { 'x.ai/hooks': {} } } })).toBe(true)
  })

  it('does not take other extensions, or a missing one, for them', () => {
    expect(speaksXaiExtensions({})).toBe(false)
    expect(speaksXaiExtensions({ _meta: { steering: true }, agentCapabilities: null })).toBe(false)
    expect(speaksXaiExtensions({ _meta: 'x.ai/fs_notify' })).toBe(false)
  })
})

describe('alwaysApproveOption', () => {
  // The rest of the plugin reads it as any CLI's mode option; `yolo` marks the picker as risky.
  it('reads as a mode list with ask and always-approve', () => {
    expect(readModeList([MODEL, alwaysApproveOption(false)])).toEqual({
      configId: ALWAYS_APPROVE_CONFIG_ID,
      current: 'ask',
      options: [
        { value: 'ask', name: '询问' },
        { value: 'yolo', name: '始终批准' },
      ],
    })
    expect(readModeList([alwaysApproveOption(true)])?.current).toBe('yolo')
  })

  it('only holds back its own option until a turn ends', () => {
    expect(changesBetweenTurns(ALWAYS_APPROVE_CONFIG_ID)).toBe(true)
    expect(changesBetweenTurns('mode')).toBe(false)
    expect(changesBetweenTurns(undefined)).toBe(false)
  })
})

describe('readAlwaysApproveReports', () => {
  it('reads each row that says whether always-approve is on, as a partial option update', () => {
    const params = {
      upserted: [
        { sessionId: 's-1', yolo: true, activity: 'working' },
        { sessionId: 's-2', yolo: false },
      ],
    }
    expect(readAlwaysApproveReports(params)).toEqual([
      {
        sessionId: 's-1',
        update: { sessionUpdate: 'config_option_update', configOptions: [alwaysApproveOption(true)] },
      },
      {
        sessionId: 's-2',
        update: { sessionUpdate: 'config_option_update', configOptions: [alwaysApproveOption(false)] },
      },
    ])
  })

  it('skips rows and notifications that do not say', () => {
    expect(readAlwaysApproveReports(undefined)).toEqual([])
    expect(readAlwaysApproveReports({ upserted: 'nope' })).toEqual([])
    expect(readAlwaysApproveReports({ removed: ['s-1'] })).toEqual([])
    const rows = [null, { sessionId: 's-1' }, { sessionId: 's-1', yolo: 'true' }, { sessionId: 7, yolo: true }]
    expect(readAlwaysApproveReports({ upserted: rows })).toEqual([])
  })
})

describe('AlwaysApproveSessions', () => {
  it('leaves a CLI without xAI extensions as it is', () => {
    const sessions = new AlwaysApproveSessions()
    sessions.noteInitialize({ _meta: { steering: true } })
    expect(sessions.openMeta()).toEqual({})
    expect(sessions.opened('s-1', '/repo', [MODEL])).toEqual([MODEL])
    expect(sessions.owns(ALWAYS_APPROVE_CONFIG_ID)).toBe(false)
    expect(sessions.reports({ upserted: [{ sessionId: 's-1', yolo: true }] })).toEqual([])
  })

  // Without the field a session follows the user's Grok config, which may say always-approve.
  it('opens every session in ask, and offers the option with it', () => {
    const sessions = grokSessions()
    expect(sessions.openMeta()).toEqual({ _meta: { yoloMode: false } })
    expect(sessions.opened('s-1', '/repo', [MODEL])).toEqual([MODEL, alwaysApproveOption(false)])
    expect(sessions.opened('s-2', '/repo', undefined)).toEqual([alwaysApproveOption(false)])
  })

  it('switches a session it opened by resuming it in its own folder', () => {
    const sessions = grokSessions()
    sessions.opened('s-1', '/repo', [MODEL])
    expect(sessions.owns(ALWAYS_APPROVE_CONFIG_ID)).toBe(true)
    expect(sessions.owns('model')).toBe(false)
    expect(sessions.switchRequest('s-1', 'yolo')).toEqual({
      sessionId: 's-1',
      cwd: '/repo',
      mcpServers: [],
      _meta: { yoloMode: true },
    })
    expect(sessions.switchRequest('s-1', 'ask')._meta).toEqual({ yoloMode: false })
    expect(sessions.switched('yolo', [MODEL])).toEqual([MODEL, alwaysApproveOption(true)])
    expect(sessions.switched('ask', null)).toEqual([alwaysApproveOption(false)])
  })

  it('refuses to switch a session it never opened', () => {
    expect(() => grokSessions().switchRequest('s-9', 'yolo')).toThrow('没有打开过会话 s-9')
  })

  // The same Grok can report sessions of its other clients; only this connection's count.
  it('keeps only the reports about its own sessions', () => {
    const sessions = grokSessions()
    sessions.opened('s-1', '/repo', [MODEL])
    const reports = sessions.reports({
      upserted: [
        { sessionId: 'other', yolo: true },
        { sessionId: 's-1', yolo: true },
      ],
    })
    expect(reports.map(({ sessionId }) => sessionId)).toEqual(['s-1'])
  })
})
