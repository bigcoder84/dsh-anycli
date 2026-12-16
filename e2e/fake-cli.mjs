// Deterministic scenarios against tests/fixtures/fake-acp-agent.mjs.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { openHarness, sessionEvents, turnEnds, WORKSPACE } from './lib.mjs'

const {
  page,
  sleep,
  bodyText,
  shot,
  until,
  newSession,
  newCliSession,
  chooseCli,
  modelTrigger,
  pickerPopover,
  pickerTab,
  openPicker,
  closePicker,
  modelRows,
  modelNames,
  chooseModel,
  send,
  scenario,
  finish,
  openAnycliSettings,
  closeSettings,
} = await openHarness()
const FAKE = 'Fake CLI'
/** The fake CLI started to answer as Grok Build does; see fake-acp-agent.mjs. */
const FAKE_GROK = 'Fake Grok'
const FAILED_PROMPT = 'CRASH before restart'
const inWorkspace = (file) => join(WORKSPACE, file)
const untilText = (text, timeout) => until(async () => (await bodyText()).includes(text), `text "${text}"`, timeout)
const idle = (prompt, turns = 1) => until(() => turnEnds(prompt).length >= turns, `turn end of ${prompt}`)
const harnessSeatDisplays = () =>
  page
    .locator('[data-slot="conversation.input.model"]')
    .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).display))
// The CLI's native modes, the last row of the model picker; open the picker first.
const modeRow = () => pickerPopover().getByRole('button', { name: /^CLI 模式/ })
const modeOption = (name) =>
  pickerPopover().getByRole('menu', { name: 'CLI 模式' }).getByRole('menuitemradio', { name })
// Codex's fast mode, the bolt beside the reasoning level, which the fake CLI offers on its
// default model only; open the picker first.
const speedToggle = () => pickerPopover().getByRole('button', { name: /^(开启快速模式|快速模式已开启)/ })
const speedPressed = async () => (await speedToggle().getAttribute('aria-pressed')) === 'true'
const PENDING = '下一条消息发送时生效'
/** The bolt's hint is the harness's tooltip, shown while the pointer rests on the bolt. */
async function speedHint() {
  await page.mouse.move(0, 0)
  await speedToggle().hover()
  const tip = page.getByRole('tooltip').filter({ hasText: '快速模式' })
  await tip
    .first()
    .waitFor({ timeout: 3000 })
    .catch(() => {})
  const text = (await tip.allInnerTexts()).join(' ')
  await page.mouse.move(0, 0)
  return text
}
/** Read an attribute of something in the picker, opening it and closing it again. */
async function inPicker(read) {
  await openPicker()
  const value = await read()
  await closePicker()
  return value
}

/** Switch the harness's access mode, confirming 完全权限's own risk dialog. */
async function setAccessMode(name) {
  await page
    .getByRole('button', { name: /^访问模式/ })
    .last()
    .click()
  await sleep(400)
  await page.getByRole('menuitemradio', { name }).or(page.getByRole('menuitem', { name })).first().click()
  await sleep(600)
  const confirm = page.getByRole('button', { name: /启用完全权限|确定|确认/ }).first()
  if (await confirm.isVisible().catch(() => false)) {
    const box = page.getByRole('checkbox').first()
    if (await box.isVisible().catch(() => false)) await box.click()
    await confirm.click()
    await sleep(600)
  }
  await until(
    async () =>
      (
        await page
          .getByRole('button', { name: /^访问模式/ })
          .last()
          .innerText()
      ).includes(name),
    `access mode ${name}`,
  )
}

// Must stay first, on a fresh server: for `npx` commands, starting a CLI downloads and runs
// a package, which nobody should get just by opening the app.
await scenario('lazy: opening the app starts no CLI', async () => {
  await sleep(2000)
  await newSession('标准模式')
  await sleep(1000)
  const running = (() => {
    try {
      return execFileSync('pgrep', ['-f', 'fixtures/fake-acp-agent.mjs']).toString().trim()
    } catch {
      return ''
    }
  })()
  if (running !== '') throw new Error(`already running: ${running}`)
})

// The picker takes the harness's own model seat on every session, the harness's included:
// there it lists the harness's providers and carries the agent-team switch.
await scenario('seat: a harness session gets the picker in place of the native model control', async () => {
  const seats = await harnessSeatDisplays()
  if (!seats.every((display) => display === 'none')) throw new Error(`harness seat: ${seats.join()}`)
  if ((await page.getByRole('button', { name: /^选择模型和思考深度/ }).count()) !== 1)
    throw new Error('not exactly one model control')
  await openPicker()
  if ((await pickerTab('DeepSeek').getAttribute('aria-selected')) !== 'true') throw new Error('not on the harness tab')
  if ((await pickerTab(FAKE).count()) !== 1) throw new Error('the CLI has no tab')
  await shot('picker-harness')
  await closePicker()
  // This session is the harness's own, so the access control keeps the composer's seat.
  if ((await page.getByRole('button', { name: /^访问模式/ }).count()) === 0) throw new Error('no access control')
  if ((await modelTrigger().getAttribute('data-cli-session')) !== null)
    throw new Error('a harness session claims the access control seat')
})

// The access mode is DSH's stance for sessions it runs. A CLI decides for itself whether to
// ask, so even 完全权限 must not answer its question with a silent refusal. This runs on the
// harness session the previous scenario left open: the preset belongs to it, so it cannot
// follow the suite into later scenarios.
await scenario('approvals: a 完全权限 session still lets the CLI ask', async () => {
  await setAccessMode('完全权限')
  await chooseCli(FAKE)
  await send('WRITE full.txt')
  await untilText('等待审批')
  if (existsSync(inWorkspace('full.txt'))) throw new Error('written before anyone answered')
  await page.getByRole('button', { name: '允许一次' }).click()
  await untilText('done')
  await idle('WRITE full.txt')
  if (!existsSync(inWorkspace('full.txt'))) throw new Error('missing after approval')
  // The stance is the user's setting: lifted only while the CLI asked, then put back.
  const policies = sessionEvents('WRITE full.txt')
    .filter((event) => event.type === 'approval/policy')
    .map((event) => event.data.policy)
  if (policies.slice(-2).join() !== 'ask,never') throw new Error(`access mode not restored: ${policies.join()}`)
  await shot('full-access-asked')
})

await scenario('allow: permission gates the write, then the file appears', async () => {
  await newCliSession(FAKE)
  await send('WRITE allow.txt')
  await untilText('等待审批')
  if (existsSync(inWorkspace('allow.txt'))) throw new Error('file written before approval')
  await page.getByRole('button', { name: '允许一次' }).click()
  await untilText('done')
  await idle('WRITE allow.txt')
  if (!existsSync(inWorkspace('allow.txt'))) throw new Error('file missing after approval')
})

await scenario('diff: the turn shows the CLI file change in the native card', async () => {
  await until(async () => /已编辑\s*allow\.txt/.test(await bodyText()), 'diff summary card')
  const types = sessionEvents('WRITE allow.txt').map((event) => event.type)
  if (!types.includes('tool/call') || !types.includes('tool/result'))
    throw new Error(`tool events missing: ${types.join(',')}`)
})

await scenario('reject: the CLI is told no and the file never appears', async () => {
  await newCliSession(FAKE)
  await send('WRITE reject.txt')
  await untilText('等待审批')
  await page.getByRole('button', { name: '拒绝' }).click()
  await untilText('The write was rejected.')
  await idle('WRITE reject.txt')
  if (existsSync(inWorkspace('reject.txt'))) throw new Error('file written after rejection')
})

await scenario('auto: a call the CLI does not ask about still shows and finishes', async () => {
  await newCliSession(FAKE)
  await send('AUTO auto.txt')
  await untilText('done')
  await idle('AUTO auto.txt')
  if (!existsSync(inWorkspace('auto.txt'))) throw new Error('file missing')
  const toolResults = sessionEvents('AUTO auto.txt').filter((event) => event.type === 'tool/result')
  if (toolResults.length !== 1 || toolResults[0].data.isError) throw new Error('bad tool result')
})

await scenario('silent end: a turn ending after a tool with no text is not an error', async () => {
  await newCliSession(FAKE)
  await send('READ')
  await idle('READ')
  const [end] = turnEnds('READ')
  if (end.data.reason.kind !== 'completed')
    throw new Error(`turn ended as ${JSON.stringify(end.data.reason).slice(0, 200)}`)
})

await scenario('cancel: stop ends the turn and the session still works', async () => {
  await newCliSession(FAKE)
  await send('HANG')
  await untilText('working')
  await sleep(300)
  await page
    .getByRole('button', { name: /停止|中断|取消/ })
    .last()
    .click()
  await idle('HANG')
  const [end] = turnEnds('HANG')
  if (end.data.reason.kind !== 'aborted')
    throw new Error(`turn ended as ${JSON.stringify(end.data.reason).slice(0, 200)}`)
  await sleep(500)
  await send('after cancel')
  await untilText('echo: after cancel')
  await idle('HANG', 2)
})

await scenario('crash: a dead CLI reports an error and the next message recovers without replaying', async () => {
  await newCliSession(FAKE)
  await send('CRASH')
  await untilText('退出码 3')
  await sleep(500)
  await send('after crash')
  // The fake CLI crashes again if it receives CRASH twice, so this also proves no replay.
  await untilText('echo: after crash')
  await idle('CRASH', 2)
})

await scenario('approval text: the person deciding sees what would be written', async () => {
  await newCliSession(FAKE)
  await send('WRITE shown.txt')
  await untilText('等待审批')
  const text = await bodyText()
  if (!text.slice(text.indexOf('等待审批')).includes('shown.txt:'))
    throw new Error('no file preview in the approval card')
  await page.getByRole('button', { name: '拒绝' }).click()
  await idle('WRITE shown.txt')
})

// Left in this state on purpose; e2e/fake-cli-resume.mjs reopens it after a restart.
await scenario('setup: leave a session whose last turn failed', async () => {
  await newCliSession(FAKE)
  await send(FAILED_PROMPT)
  await untilText('退出码 3')
  await idle(FAILED_PROMPT)
})

// The harness's access control is its stance for sessions it runs and never decides what a CLI
// does, so it steps out of the row on every CLI session.
await scenario('position: the picker sits after the + button, and the access control steps aside', async () => {
  await newCliSession(FAKE)
  const left = (await page.getByRole('button', { name: '添加文件或调用指令' }).last().boundingBox())?.x
  const picker = await modelTrigger().boundingBox()
  if (!(left < picker.x)) throw new Error(`order: + ${left}, picker ${picker.x}`)
  await until(async () => (await modelTrigger().getAttribute('data-cli-session')) !== null, 'the CLI session', 30_000)
  await shot('picker-trigger')
  const access = await page.getByRole('button', { name: /^访问模式/ }).count()
  if (access !== 0) throw new Error('the access control is still in the row')
})

// The default row stands for Fake Small, so Fake Small gets no second row of its own. The
// row comes first and the picker shows it without the catalog's 「（默认）」.
await scenario('models: the picker shows what the CLI reports, its own setting first', async () => {
  await newCliSession(FAKE)
  await until(async () => (await modelNames(FAKE)).length === 2, 'two model rows', 30_000)
  const rows = await modelRows(FAKE)
  const shown = rows.map(({ id, name }) => `${id}:${name}`).join()
  if (shown !== 'default:Fake Small,fake-large:Fake Large') throw new Error(`rows: ${shown}`)
})

await scenario("picker: one click shows this CLI's models and its own setting, and Escape closes it", async () => {
  await openPicker()
  if ((await modeRow().count()) !== 1) throw new Error('no CLI mode row')
  await shot('model-picker')
  await page.keyboard.press('Escape')
  await sleep(250)
  if (await pickerPopover().isVisible()) throw new Error('Escape left the picker open')
})

// A CLI's own logo names the CLI, not the maker of every model it happens to list.
await scenario('model marks: an unidentifiable model gets a neutral mark, never a brand', async () => {
  const marks = await inPicker(() =>
    pickerPopover()
      .getByRole('menu', { name: '模型' })
      .getByRole('menuitemradio')
      .evaluateAll((rows) => rows.map((row) => row.querySelector('[data-cli-mark]')?.getAttribute('data-cli-mark'))),
  )
  if (marks.join() !== 'unknown,unknown') throw new Error(`model marks: ${marks.join()}`)
})

await scenario('picker: the search takes the keys, and Enter picks the first match', async () => {
  await openPicker()
  await page.keyboard.type('Large')
  await page.keyboard.press('Enter')
  await until(
    async () => ((await modelTrigger().textContent()) ?? '').includes('Fake Large'),
    'trigger naming Fake Large',
  )
  // The picker stays open for the slider and the bolt.
  if (!(await pickerPopover().isVisible())) throw new Error('choosing a model closed the picker')
  await closePicker()
  await chooseModel(FAKE, 'Fake Small')
})

await scenario('picker: a press elsewhere closes it', async () => {
  await openPicker()
  await page.mouse.click(5, 5)
  await sleep(250)
  if (await pickerPopover().isVisible()) throw new Error('picker still open')
})

await scenario('picker: a press inside it keeps it open', async () => {
  await openPicker()
  // Somewhere on the card but on no control. The tab row fills up as CLIs are added, so the
  // spot is looked for rather than assumed.
  const spot = await pickerPopover().evaluate((card) => {
    const box = card.getBoundingClientRect()
    const free = (x, y) => {
      const hit = document.elementFromPoint(x, y)
      return (
        hit !== null &&
        card.contains(hit) &&
        hit.closest('button, input, label, [role="tab"], [role="slider"], [role="switch"], [role^="menuitem"]') === null
      )
    }
    for (let y = box.top + 4; y < box.bottom - 2; y += 6) {
      for (let x = box.left + 4; x < box.right - 2; x += 6) if (free(x, y)) return { x, y }
    }
    return null
  })
  if (spot === null) throw new Error('the popover has no spot off its controls')
  await page.mouse.click(spot.x, spot.y)
  await sleep(250)
  if (!(await pickerPopover().isVisible())) throw new Error('the press closed the picker')
  await closePicker()
})

await scenario('model switch: the chosen model reaches the CLI before the prompt', async () => {
  await newCliSession(FAKE)
  await chooseModel(FAKE, 'Fake Large')
  await send('WHICH MODEL')
  await untilText('model=fake-large')
  await idle('WHICH MODEL')
})

await scenario('model switch mid-session: the next message runs on the new model', async () => {
  await chooseModel(FAKE, 'Fake Small')
  await send('WHICH MODEL')
  await untilText('model=fake-small')
})

// A refusal has no field of its own in ACP. A CLI that explains itself nowhere in the
// stream must still not leave the user with "未说明原因" when the reason is right there.
await scenario('refusal: CodeBuddy’s attached request error reaches the failure', async () => {
  await newCliSession(FAKE)
  await send('REFUSE META')
  await untilText('可消耗积分继续使用该模型')
  await idle('REFUSE META')
  const body = await bodyText()
  if (!body.includes('拒绝继续这个请求')) throw new Error('not reported as a refusal')
  if (body.includes('-32003') || body.includes('requestId')) throw new Error('bookkeeping ids leaked on screen')
})

await scenario('refusal: the log is quoted when the CLI attached nothing', async () => {
  await send('REFUSE')
  await untilText('quota exceeded for hy4-free')
  await idle('REFUSE', 2)
})

// A wall of _meta JSON is worse than the plain failure. When neither the answer
// nor the log has a human sentence, the user must see "未说明原因" again.
await scenario('refusal: a telemetry dump falls back to the plain failure', async () => {
  await send('REFUSE NOISE')
  await untilText('未说明原因')
  await idle('REFUSE NOISE')
  const body = await bodyText()
  if (body.includes('traceparent') || body.includes('FAILED_MODEL_REQUEST')) {
    throw new Error('diagnostic dump leaked onto the screen')
  }
})

await scenario('locked: a started session keeps its CLI, and says how to change', async () => {
  const [disabled, title] = await inPicker(async () => [
    await pickerTab('DeepSeek').isDisabled(),
    await pickerTab('DeepSeek').getAttribute('title'),
  ])
  if (!disabled) throw new Error('other providers still enabled after the session started')
  if (!title.includes('新建会话')) throw new Error(`hint: ${title}`)
})

// The CLI's modes are its own: the picker shows the names it reported and sends the id back.
await scenario('mode: the CLI lists its own modes, and a pick made before it runs waits', async () => {
  await newCliSession(FAKE)
  await until(() => inPicker(async () => (await modeRow().count()) > 0), 'the CLI mode row', 30_000)
  await openPicker()
  const label = await modeRow().textContent()
  if (!label.includes('Default')) throw new Error(`row: ${label}`)
  await modeRow().click()
  const rows = await pickerPopover()
    .getByRole('menu', { name: 'CLI 模式' })
    .getByRole('menuitemradio')
    .evaluateAll((nodes) => nodes.map((node) => node.textContent))
  if (rows.join() !== 'Default,Plan') throw new Error(`rows: ${rows.join()}`)
  await modeOption('Plan').click()
  // Nothing to change before the CLI session exists, so the pick says when it will apply.
  await until(async () => ((await modeRow().getAttribute('title')) ?? '').includes(PENDING), 'the pending hint')
  await closePicker()
  await send('WHICH MODE')
  await untilText('mode=plan')
  await idle('WHICH MODE')
  await until(
    () => inPicker(async () => !((await modeRow().getAttribute('title')) ?? '').includes(PENDING)),
    'the pick to be confirmed',
  )
})

await scenario('mode switch mid-session: the live CLI changes before the next prompt', async () => {
  await openPicker()
  await modeRow().click()
  await modeOption('Default').click()
  await sleep(500)
  const title = (await modeRow().getAttribute('title')) ?? ''
  if (title.includes(PENDING)) throw new Error('a running CLI should apply at once')
  await closePicker()
  await send('WHICH MODE')
  await untilText('mode=default')
})

// The bolt sends the CLI's own on/off; picked before the CLI runs, it waits for the first turn.
await scenario('fast mode: a pick made before the CLI runs reaches its first turn', async () => {
  await newCliSession(FAKE)
  await until(() => inPicker(async () => (await speedToggle().count()) > 0), 'the fast-mode bolt', 30_000)
  await openPicker()
  if (await speedPressed()) throw new Error('fast mode should start off')
  await speedToggle().click()
  await until(speedPressed, 'the bolt to show the pick')
  const pending = await speedHint()
  if (!pending.includes(PENDING)) throw new Error(`pending hint: ${pending}`)
  await shot('fast-mode-pending')
  await closePicker()
  // The button keeps the CLI's mark and adds the bolt after the level.
  if ((await modelTrigger().locator('[data-cli-mark]').count()) !== 1) throw new Error('the mark left the button')
  await send('WHICH SPEED')
  await untilText('fast=on')
  await idle('WHICH SPEED')
  await until(() => inPicker(async () => !(await speedHint()).includes(PENDING)), 'the pick to be confirmed')
})

// Fast mode belongs to the model: once a turn has moved the CLI to one without a fast tier,
// the bolt goes, and the turn ran at normal speed.
await scenario('fast mode: a model without a fast tier takes the bolt away', async () => {
  await chooseModel(FAKE, 'Fake Large')
  await send('WHICH SPEED')
  await untilText('fast=off')
  await idle('WHICH SPEED', 2)
  await until(() => inPicker(async () => (await speedToggle().count()) === 0), 'the bolt to go')
})

// Grok Build values its fast mode by the strings true and false; the bolt sends back whichever
// the CLI reported, before the CLI runs and while it does.
await scenario('grok fast mode: the bolt sends the CLI’s own true and false', async () => {
  await newCliSession(FAKE_GROK)
  await until(() => inPicker(async () => (await speedToggle().count()) > 0), 'the fast-mode bolt', 30_000)
  await openPicker()
  if (await speedPressed()) throw new Error('fast mode should start off')
  await speedToggle().click()
  await until(speedPressed, 'the bolt to show the pick')
  await closePicker()
  await send('WHICH SPEED grok')
  await untilText('fast=true')
  await idle('WHICH SPEED grok')
  await openPicker()
  await speedToggle().click()
  await until(async () => !(await speedPressed()), 'the bolt to turn off')
  await closePicker()
  await send('WHICH SPEED grok again')
  await untilText('fast=false')
  await idle('WHICH SPEED grok', 2)
})

// The access mode is DSH's stance for sessions DSH runs and never decides what a CLI does, so
// it steps aside on a CLI that reports no modes of its own too (Grok Build, whose always-approve
// the plugin stands in for), and comes back off the CLI.
await scenario('access: a CLI that reports no modes still hides the access control', async () => {
  await newCliSession(FAKE_GROK)
  await until(async () => (await modelTrigger().getAttribute('data-cli-session')) !== null, 'the CLI session')
  if ((await page.getByRole('button', { name: /^访问模式/ }).count()) !== 0)
    throw new Error('the access control is still in the row')
  await shot('access-hidden')
  await chooseCli('DeepSeek')
  await until(
    async () => (await page.getByRole('button', { name: /^访问模式/ }).count()) > 0,
    'the access control back',
  )
})

// Grok Build reports no permission mode; the plugin offers its always-approve as a CLI mode. A
// pick made before the CLI runs reaches its first turn, the button warns while it is on, a new
// session starts on it, and a pick made between turns applies at once.
await scenario('grok always-approve: the CLI mode row turns approvals off and on', async () => {
  await newCliSession(FAKE_GROK)
  await until(() => inPicker(async () => (await modeRow().count()) > 0), 'the CLI mode row', 30_000)
  await openPicker()
  const label = await modeRow().textContent()
  if (!label.includes('询问')) throw new Error(`row: ${label}`)
  await modeRow().click()
  const rows = await pickerPopover()
    .getByRole('menu', { name: 'CLI 模式' })
    .getByRole('menuitemradio')
    .evaluateAll((nodes) => nodes.map((node) => node.textContent))
  if (rows.join() !== '询问,始终批准') throw new Error(`rows: ${rows.join()}`)
  await modeOption('始终批准').click()
  await until(async () => ((await modeRow().getAttribute('title')) ?? '').includes(PENDING), 'the pending hint')
  await closePicker()
  await until(async () => ((await modelTrigger().getAttribute('aria-label')) ?? '').includes('始终批准'), 'the warning')
  await shot('grok-always-approve')
  await send('WRITE yolo.txt')
  await idle('WRITE yolo.txt')
  if (!existsSync(inWorkspace('yolo.txt'))) throw new Error('not written under always-approve')
  if ((await bodyText()).includes('等待审批')) throw new Error('asked although always-approve was on')
  // A new session starts on the mode last picked for its CLI, and the row shows the button's dot.
  await newCliSession(FAKE_GROK)
  await until(async () => ((await modelTrigger().getAttribute('aria-label')) ?? '').includes('始终批准'), 'the recall')
  await openPicker()
  if (!((await modeRow().getAttribute('title')) ?? '').includes('不再请求审批'))
    throw new Error('the row hides the dot')
  await closePicker()
  await send('WRITE recalled.txt')
  await idle('WRITE recalled.txt')
  if (!existsSync(inWorkspace('recalled.txt'))) throw new Error('not written under the recalled mode')
  if ((await bodyText()).includes('等待审批')) throw new Error('the recalled always-approve was not sent')
  await openPicker()
  await modeRow().click()
  await modeOption('询问').click()
  await sleep(500)
  if (((await modeRow().getAttribute('title')) ?? '').includes(PENDING)) throw new Error('should apply between turns')
  await closePicker()
  if (((await modelTrigger().getAttribute('aria-label')) ?? '').includes('始终批准')) throw new Error('still warns')
  await send('WRITE ask.txt')
  await untilText('等待审批')
  await page.getByRole('button', { name: '允许一次' }).click()
  await idle('WRITE ask.txt')
  if (!existsSync(inWorkspace('ask.txt'))) throw new Error('missing after approval')
})

// Grok Build reports its context only on its status line, which the plugin asks for; the meter
// under the input shows it as it shows any other CLI's.
await scenario('context: a status line fills the context meter', async () => {
  await newCliSession(FAKE_GROK)
  await send('STATUS grok')
  await idle('STATUS grok')
  const meter = page.getByRole('button', { name: '上下文已用 16%' })
  await until(() => meter.isVisible(), 'the context meter at 16%')
  await shot('context-status-line')
})

// A CLI has no agent presets: once the composer is on one, DSH's preset picker steps aside, a
// session begun in another mode runs on the standard preset, and its header names no preset.
const presetSeat = () => page.locator('button[title="选择新任务使用的 Agent 预设"]')
const presetLabel = () =>
  page.locator('[data-slot="conversation.session.header.actions"] [data-icon="dsw-icon-agent-preset-outline-regular"]')
await scenario('presets: a CLI hides the preset picker and runs on the standard preset', async () => {
  await newSession('PTC')
  if (!(await presetSeat().isVisible())) throw new Error('no preset picker on a DSH session')
  await chooseModel(FAKE, 'Fake Small')
  await until(async () => !(await presetSeat().isVisible()), 'the preset picker to step aside')
  await shot('preset-cli-new')
  await send('preset echo')
  await untilText('echo: preset echo')
  await idle('preset echo')
  const presets = sessionEvents('preset echo')
    .filter((event) => event.type === 'agent-preset/selected')
    .map((event) => event.data.agentPreset)
  if (presets.at(-1) !== 'standard') throw new Error(`presets: ${presets.join()}`)
  if (await presetLabel().first().isVisible()) throw new Error('the header names a preset')
  await shot('preset-cli-session')
})

await scenario('marks: the picker, its tabs and the session list say which CLI is which', async () => {
  await newCliSession(FAKE)
  if ((await modelTrigger().locator('[data-cli-mark]').count()) !== 1) throw new Error('no mark on the picker')
  const marks = await inPicker(() =>
    pickerPopover()
      .getByRole('tab')
      .evaluateAll((tabs) => tabs.map((tab) => tab.querySelector('[data-cli-mark]')?.getAttribute('data-cli-mark'))),
  )
  for (const mark of ['opencode', 'omp', 'codex', 'pi']) {
    if (!marks.includes(mark)) throw new Error(`tabs lack ${mark}: ${marks.join()}`)
  }
  await send('MARKED ROW')
  await untilText('echo: MARKED ROW')
  await idle('MARKED ROW')
  await sleep(800)
  const row = page.locator('[data-row-key^="session:"]').filter({ hasText: 'MARKED ROW' })
  // The status mark (session-status-mark.tsx) portals a second, hidden copy into the same cell,
  // so count only the leading slot's own mark.
  if ((await row.locator('.dsh-cli-session-mark [data-cli-mark="cli"]').count()) !== 1)
    throw new Error('the session row shows no mark')
  // The row has one 16px cell, so a mark the harness placed first has to keep it.
  const yields = await row.locator('.dsh-cli-session-mark').evaluate((mine) => {
    const earlier = document.createElement('span')
    mine.before(earlier)
    const hidden = getComputedStyle(mine).display === 'none'
    earlier.remove()
    return hidden && getComputedStyle(mine).display !== 'none'
  })
  if (!yields) throw new Error('the mark does not give way to an earlier occupant')
  await shot('marks')
})

await scenario('sidebar: opening it shows 工作区文件 instead of the guide, with 变更 beside it', async () => {
  const expand = page.getByRole('button', { name: '打开右侧边栏' })
  const files = () => page.locator('[data-files-page]').filter({ visible: true }).count()
  await until(() => expand.isVisible(), 'sidebar expand button')
  await expand.click()
  await until(async () => (await files()) === 1, 'files page shown')
  if ((await page.locator('[data-sidebar-right-guide]').count()) !== 0) throw new Error('the guide is still open')
  await shot('sidebar-files')
  // 变更 opens beside 工作区文件, with 文件 in front.
  // Each chip holds its close button, so a tab's name is "变更 关闭"; match the start.
  const changesTab = page.getByRole('tab', { name: /^变更/ })
  await until(async () => (await changesTab.count()) === 1, '变更 tab beside the files page')
  if ((await page.locator('.dsh-anycli-changes').filter({ visible: true }).count()) !== 0)
    throw new Error('变更 is in front of 工作区文件')
  await changesTab.click()
  const branch = page.locator('.dsh-anycli-changes-branch-button').filter({ visible: true })
  await until(async () => (await branch.count()) === 1, '变更 panel with its branch picker')
  await until(async () => /main|master/.test(await branch.innerText()), 'branch name in the picker')
  await shot('sidebar-changes')
  await page.getByRole('tab', { name: /^文件/ }).click()
  await until(async () => (await files()) === 1, 'back on the files page')
  await page.getByRole('button', { name: '收起右侧边栏' }).click()
  await until(async () => (await files()) === 0, 'sidebar collapsed')
})

await scenario('terminal: the header button opens, hides and brings back one terminal', async () => {
  const button = page.getByRole('button', { name: '切换终端' })
  const shown = () => page.locator('[data-sidebar-terminal]').filter({ visible: true }).count()
  await until(() => button.isVisible(), 'terminal button')
  await button.click()
  await until(async () => (await shown()) === 1, 'terminal shown')
  await shot('terminal-open')
  await button.click()
  await until(async () => (await shown()) === 0, 'terminal hidden')
  await button.click()
  await until(async () => (await shown()) === 1, 'terminal shown again')
  // Bringing it back must reuse the shell, not stack a second one.
  if ((await page.locator('[data-sidebar-terminal]').count()) !== 1) throw new Error('a second terminal was opened')
  await button.click()
})

await scenario('launch script: saved once, it runs in a terminal tab of its own and restarts there', async () => {
  // Arithmetic, so the echoed command line cannot satisfy the check; only the output can.
  const output = () => page.locator('[data-sidebar-terminal]').filter({ hasText: 'LAUNCH_OK_42' }).count()
  // Count tabs, not mounted terminals: the sidebar mounts only its active tab, so a terminal
  // left open by an earlier scenario is a tab with no [data-sidebar-terminal] on the page.
  const terminals = () =>
    page
      .locator('[data-dockkit-tab]:has([data-sidebar-right-tab])')
      .filter({ hasNotText: /^\s*(文件|变更)\s*$/ })
      .count()
  await page.getByRole('button', { name: '设置启动脚本' }).click()
  const dialog = page.getByRole('dialog', { name: '添加启动脚本' })
  await dialog.getByLabel('名称').fill('回显')
  await dialog.getByLabel('命令').fill('echo LAUNCH_OK_$((40+2))')
  await shot('launch-script-form')
  await dialog.getByRole('button', { name: '保存' }).click()
  const list = page.getByRole('dialog', { name: '启动脚本' })
  await until(() => list.isVisible(), 'script list')
  await shot('launch-script-list')
  await list.getByRole('button', { name: '完成' }).click()
  const before = await terminals()
  await page.getByRole('button', { name: '运行：回显' }).click()
  await until(async () => (await output()) === 1, 'script output in a terminal', 20_000)
  await shot('launch-script-ran')
  if ((await terminals()) !== before + 1) throw new Error('the script did not get a terminal of its own')
  const firstRun = await page.locator('[data-sidebar-terminal]').filter({ hasText: 'LAUNCH_OK_42' }).elementHandle()
  await page.getByRole('button', { name: '启动脚本' }).click()
  await page
    .getByRole('menuitem', { name: /回显/ })
    .or(page.getByRole('menuitemradio', { name: /回显/ }))
    .click()
  await until(() => firstRun.evaluate((node) => !node.isConnected), 'the first run closed', 20_000)
  await until(async () => (await terminals()) === before + 1, 'the rerun replaced its own tab', 20_000)
  await until(async () => (await output()) === 1, 'script output after the rerun', 20_000)
})

await scenario('settings: switching a feature off restores the harness interaction at once', async () => {
  const terminalSwitch = page.getByRole('switch', { name: '会话顶部的终端按钮' })
  const filesSwitch = page.getByRole('switch', { name: '右侧栏默认打开工作区文件' })
  const terminalButton = page.getByRole('button', { name: '切换终端' })
  const openSettings = async () => {
    await openAnycliSettings()
    // The page opens on its CLI 列表 tab; the feature switches live on the next one.
    await page.getByRole('tab', { name: '界面交互' }).click()
    await until(() => terminalSwitch.isVisible(), 'settings page')
  }
  await openSettings()
  await shot('settings-page')
  await page.getByRole('tab', { name: '版本记录' }).click()
  const notesCount = page.locator('.dsh-anycli-notes-count')
  await until(() => notesCount.isVisible(), 'release notes page')
  const firstPage = (await notesCount.textContent()) ?? ''
  const nextPage = page.getByRole('button', { name: '下一页' })
  // With a single release there is nothing to turn to, and the pager disables its step.
  if (await nextPage.isDisabled()) {
    if (firstPage !== '第 1 / 1 页') throw new Error(`the pager is stuck on ${firstPage}`)
  } else {
    await nextPage.click()
    await until(async () => (await notesCount.textContent()) !== firstPage, 'the pager turned the page')
  }
  await shot('settings-notes')
  await page.getByRole('tab', { name: '界面交互' }).click()
  await until(() => terminalSwitch.isVisible(), 'settings page')
  await terminalSwitch.click()
  await filesSwitch.click()
  if ((await terminalSwitch.getAttribute('aria-checked')) !== 'false') throw new Error('the switch did not turn off')
  await closeSettings()
  // A fresh, started session: its right column starts empty, so the harness seeds its guide,
  // and only a started session has a header. The startup script control, still on, shows
  // the header is there.
  await newCliSession(FAKE)
  await send('SETTINGS OFF')
  await idle('SETTINGS OFF')
  await until(() => page.getByRole('button', { name: '启动脚本' }).isVisible(), 'session header')
  if (await terminalButton.isVisible()) throw new Error('the terminal button is still in the header')
  await page.getByRole('button', { name: '打开右侧边栏' }).click()
  await until(
    async () => (await page.locator('[data-sidebar-right-guide]').filter({ visible: true }).count()) === 1,
    'guide shown',
  )
  if ((await page.locator('[data-files-page]').filter({ visible: true }).count()) !== 0)
    throw new Error('the files page replaced the guide while switched off')
  await shot('settings-off')
  await page.getByRole('button', { name: '收起右侧边栏' }).click()
  await openSettings()
  await terminalSwitch.click()
  await filesSwitch.click()
  await closeSettings()
  await page.locator('[data-row-key^="session:"]').filter({ hasText: 'SETTINGS OFF' }).click()
  await until(() => terminalButton.isVisible(), 'terminal button back in the header')
})

await scenario('settings: the CLI list orders the picker tabs and hides what is switched off', async () => {
  const missingSwitch = page.getByRole('switch', { name: '启用 Missing CLI' })
  const rows = () =>
    page
      .locator('.dsh-anycli-cli-prefs li')
      .evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
  // CLIs can start switched off (CodeBuddy does), so the menu is what the switches leave on.
  const shownRows = () =>
    page
      .locator('.dsh-anycli-cli-prefs li')
      .evaluateAll((items) =>
        items
          .filter((item) => item.querySelector('[role="switch"]')?.getAttribute('aria-checked') !== 'false')
          .map((item) => item.getAttribute('aria-label')),
      )
  const menuNames = () =>
    inPicker(() =>
      pickerPopover()
        .getByRole('tab')
        .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('aria-label'))),
    )
  const openSettings = async () => {
    await openAnycliSettings()
    await until(() => missingSwitch.isVisible(), 'CLI list on the settings page')
  }
  // A switch turns once the plugin has stored it, which can wait on the version checks the list
  // runs each time it opens, so it is read only after it has turned.
  const switched = (on) =>
    until(async () => (await missingSwitch.getAttribute('aria-checked')) === String(on), `Missing CLI switched ${on}`)
  await openSettings()
  const before = await rows()
  const lastName = before.at(-1)
  await page.getByRole('button', { name: `调整 ${lastName} 的顺序` }).press('ArrowUp')
  await missingSwitch.click()
  await switched(false)
  const arranged = await rows()
  if (arranged.at(-2) !== lastName) throw new Error(`rows after moving: ${arranged.join()}`)
  const expected = await shownRows()
  if (expected.includes('Missing CLI')) throw new Error('Missing CLI is still switched on')
  await shot('settings-cli-list')
  await closeSettings()
  let restored
  try {
    await newSession('标准模式')
    await until(() => modelTrigger().isVisible(), 'model picker')
    const shown = await menuNames()
    await shot('settings-cli-menu')
    if (shown.join() !== expected.join()) throw new Error(`menu: ${shown.join()} (expected ${expected.join()})`)
  } finally {
    // Put things back, so later scenarios see the configured order and can pick Missing CLI.
    await page.keyboard.press('Escape')
    await openSettings()
    await missingSwitch.click()
    await switched(true)
    await page.getByRole('button', { name: `调整 ${lastName} 的顺序` }).press('ArrowDown')
    restored = await rows()
    // Closed even when the check above failed, so the next scenario is not stuck behind the dialog.
    await closeSettings()
  }
  if (restored.join() !== before.join()) throw new Error('could not restore the order')
})

// A command the CLI sends to the background outlives its turn. The bar above the input follows
// it, and once it ends the CLI goes back to work by itself: that turn streams into the
// conversation with nobody sending anything, as its own turn in the session log.
const taskBar = () => page.getByRole('region', { name: '后台任务' })
const barText = () =>
  taskBar()
    .innerText()
    .catch(() => '')

await scenario('background: the task shows above the input, and the CLI’s own follow-up turn streams in', async () => {
  await newCliSession(FAKE)
  await send('BACKGROUND 5000')
  await idle('BACKGROUND 5000')
  await until(async () => (await barText()).includes('运行中'), 'task bar shows the running task')
  if (!(await barText()).includes('fake build')) throw new Error(`task bar: ${await barText()}`)
  await shot('background-running')
  await untilText('fake build finished, publishing', 30_000)
  await idle('BACKGROUND 5000', 2)
  const [, followUp] = turnEnds('BACKGROUND 5000')
  if (followUp.data.reason.kind !== 'completed')
    throw new Error(`follow-up ended as ${JSON.stringify(followUp.data.reason).slice(0, 200)}`)
  await until(async () => (await barText()).includes('已完成'), 'task bar shows the task ended')
  await shot('background-finished')
  // The wake-up is a notice, never a prompt: the CLI got one prompt only.
  const prompts = sessionEvents('BACKGROUND 5000').filter(
    (event) => event.type === 'user/message' && event.data.source?.kind === 'user',
  )
  if (prompts.length !== 1) throw new Error(`user prompts: ${prompts.length}`)
})

await scenario('background stop: the bar stops a task, and the CLI does not follow up', async () => {
  await newCliSession(FAKE)
  await send('BACKGROUND 60000')
  await idle('BACKGROUND 60000')
  await until(async () => (await barText()).includes('运行中'), 'task bar shows the running task')
  await taskBar().getByRole('button', { name: '停止 fake build' }).click()
  await until(async () => (await barText()).includes('已停止'), 'task bar shows the task stopped')
  await shot('background-stopped')
  await sleep(1500)
  if (turnEnds('BACKGROUND 60000').length !== 1) throw new Error('the CLI followed up a stopped task')
})

// Only one dock can be the tab the input card closes. With a message queued, the bar stands as
// a card of its own above the harness's queue dock: just as wide, and clear of it.
await scenario('background with a queued message: the bar lines up above the queue dock', async () => {
  await newCliSession(FAKE)
  await send('BACKGROUND 60000')
  await idle('BACKGROUND 60000')
  await until(async () => (await barText()).includes('运行中'), 'task bar shows the running task')
  await send('HANG')
  await untilText('working')
  await page.locator('[contenteditable=true]').first().click()
  await page.keyboard.type('queued behind HANG')
  await page.keyboard.press('Enter')
  const queuePanel = page.locator('[data-queue-dock] > div').first()
  await until(() => queuePanel.isVisible(), 'queue dock shows the queued message')
  await shot('background-queued')
  const bar = await taskBar().locator('.dsh-cli-tasks-panel').boundingBox()
  const queue = await queuePanel.boundingBox()
  if (bar === null || queue === null) throw new Error('the bar or the queue dock has no box')
  if (Math.abs(bar.x - queue.x) > 1 || Math.abs(bar.width - queue.width) > 1)
    throw new Error(`bar ${bar.x}+${bar.width} vs queue dock ${queue.x}+${queue.width}`)
  if (bar.y + bar.height > queue.y)
    throw new Error(`bar ends at ${bar.y + bar.height}, queue dock starts at ${queue.y}`)
  await taskBar().getByRole('button', { name: '停止 fake build' }).click()
  await until(async () => (await barText()).includes('已停止'), 'task bar shows the task stopped')
  await page.getByRole('button', { name: '删除排队消息' }).click()
  await until(async () => !(await queuePanel.isVisible()), 'queue dock empties')
  await page
    .getByRole('button', { name: /停止|中断|取消/ })
    .last()
    .click()
  await idle('HANG')
})

// A subagent's commands run inside its own call. The conversation shows that call as one
// card whose result lists the steps, and the bar above the input follows the subagent live.
await scenario('subagent: one card for the subagent, its progress above the input', async () => {
  await newCliSession(FAKE)
  await send('SUBAGENT 2500')
  await until(async () => (await barText()).includes('子代理'), 'task bar shows the subagent')
  await until(async () => (await barText()).includes('npm test'), 'task bar shows the step')
  await shot('subagent-running')
  await untilText('subagent says all checks pass', 30_000)
  await idle('SUBAGENT 2500')
  const calls = sessionEvents('SUBAGENT 2500').filter((event) => event.type === 'tool/call')
  if (calls.length !== 1) throw new Error(`tool calls: ${calls.length}`)
  const results = sessionEvents('SUBAGENT 2500').filter((event) => event.type === 'tool/result')
  const shown = JSON.stringify(results.map((event) => event.data))
  if (!shown.includes('npm run lint') || !shown.includes('fake checks all pass'))
    throw new Error(`subagent result: ${shown.slice(0, 400)}`)
  await until(async () => (await barText()).includes('已结束'), 'task bar shows the subagent ended')
  await shot('subagent-finished')
})

// Grok Build runs its subagent in a session of its own that names the call starting it: that
// call is the one card, the steps join it, and what the subagent says to itself stays out.
await scenario(
  'grok subagent: the call that starts it is its one card, with its progress above the input',
  async () => {
    await newCliSession(FAKE_GROK)
    await send('SUBAGENT 2400')
    await until(async () => (await barText()).includes('子代理'), 'task bar shows the subagent')
    await until(async () => (await barText()).includes('npm test'), 'task bar shows the step')
    await shot('grok-subagent-running')
    await untilText('subagent says all checks pass', 30_000)
    await idle('SUBAGENT 2400')
    const calls = sessionEvents('SUBAGENT 2400').filter((event) => event.type === 'tool/call')
    if (calls.length !== 1) throw new Error(`tool calls: ${calls.length}`)
    const results = sessionEvents('SUBAGENT 2400').filter((event) => event.type === 'tool/result')
    const shown = JSON.stringify(results.map((event) => event.data))
    if (!shown.includes('npm run lint') || !shown.includes('fake checks all pass'))
      throw new Error(`subagent result: ${shown.slice(0, 400)}`)
    if (shown.includes('subagent_meta')) throw new Error('the result kept the CLI’s notes for its model')
    if ((await bodyText()).includes('talks to itself')) throw new Error('the subagent’s own words reached the reply')
    await until(async () => (await barText()).includes('已结束'), 'task bar shows the subagent ended')
    await shot('grok-subagent-finished')
  },
)

// Codex ends a background command and waits to be asked: the bar shows the end, and no turn follows.
await scenario('idle CLI: a background command that ends is left for the user to follow up', async () => {
  await newCliSession(FAKE)
  await send('BACKGROUND_QUIET 1500')
  await idle('BACKGROUND_QUIET 1500')
  await until(async () => (await barText()).includes('已完成'), 'task bar shows the task ended', 15_000)
  await sleep(3000)
  if (turnEnds('BACKGROUND_QUIET 1500').length !== 1) throw new Error('a turn followed the command')
})

// codex-acp reports a command its turn waits on as a task too. The CLI already has its result:
// the bar leaves it out.
await scenario('waited command: a command the turn waits on stays out of the bar', async () => {
  await newCliSession(FAKE)
  await send('WAITED 4000')
  let shown = ''
  const deadline = Date.now() + 30_000
  while (turnEnds('WAITED 4000').length === 0 && Date.now() < deadline) {
    shown += await barText()
    await sleep(300)
  }
  await idle('WAITED 4000')
  if (shown.includes('find')) throw new Error(`the bar showed the command: ${shown.slice(0, 200)}`)
  await sleep(3000)
  if (turnEnds('WAITED 4000').length !== 1) throw new Error('a turn followed the command')
})

// claude-agent-acp and codex-acp publish the next message they predict after the turn ends; the
// fake CLI does the same for SUGGEST.
const ghost = () => page.locator('.dsh-cli-ghost')
const composerEditor = () => page.locator('[contenteditable=true]').first()
const editorText = async () => ((await composerEditor().textContent()) ?? '').trim()

await scenario(
  'suggestion: the predicted message shows as ghost text, and Tab writes it in without sending',
  async () => {
    const prompt = 'SUGGEST yes, add the tests'
    await newCliSession(FAKE)
    await send(prompt)
    await idle(prompt)
    await until(() => ghost().isVisible(), 'the ghost text', 15_000)
    const shown = (await ghost().textContent()) ?? ''
    if (!shown.includes('yes, add the tests') || !shown.includes('Tab')) throw new Error(`the ghost reads ${shown}`)
    if (await page.locator('[data-composer-placeholder]').first().isVisible())
      throw new Error('the placeholder shows under the ghost')
    await shot('suggestion-ghost')
    await composerEditor().click()
    await page.keyboard.type('x')
    await until(async () => !(await ghost().isVisible()), 'the ghost hidden while typing')
    await page.keyboard.press('Backspace')
    await until(() => ghost().isVisible(), 'the ghost back once the editor is empty')
    await page.keyboard.press('Tab')
    await until(async () => (await editorText()) === 'yes, add the tests', 'the suggestion in the editor')
    if (await ghost().isVisible()) throw new Error('the ghost stayed after Tab')
    await page.keyboard.type(' now')
    if ((await editorText()) !== 'yes, add the tests now') throw new Error('the caret was not after the suggestion')
    await shot('suggestion-accepted')
    await sleep(1500)
    if (turnEnds(prompt).length !== 1) throw new Error('Tab sent the suggestion')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await until(async () => (await editorText()) === '', 'the editor emptied')
    await sleep(1000)
    if (await ghost().isVisible()) throw new Error('the taken suggestion came back')
  },
)

await scenario('suggestion switch: switched off in settings, the ghost text goes at once', async () => {
  const prompt = 'SUGGEST commit it'
  const toggle = page.getByRole('switch', { name: '输入框里的下一句建议' })
  const flip = async (checked) => {
    await openAnycliSettings()
    await page.getByRole('tab', { name: '界面交互' }).click()
    await until(async () => (await toggle.isVisible()) && (await toggle.isEnabled()), 'the suggestion switch')
    await toggle.click()
    await until(async () => (await toggle.getAttribute('aria-checked')) === String(checked), `switch ${checked}`)
    await closeSettings()
  }
  await newCliSession(FAKE)
  await send(prompt)
  await idle(prompt)
  await until(() => ghost().isVisible(), 'the ghost text', 15_000)
  await flip(false)
  await until(async () => !(await ghost().isVisible()), 'the ghost gone once switched off')
  await flip(true)
  await until(() => ghost().isVisible(), 'the ghost back once switched on', 15_000)
})

await scenario('not installed: choosing a CLI that is missing explains what is wrong', async () => {
  await newCliSession('Missing CLI')
  await send('anyone there')
  await until(() => turnEnds('anyone there').length >= 1, 'turn end', 30_000)
  await shot('missing-cli')
  const text = await bodyText()
  if (!/Missing CLI/.test(text) || !/dsh-anycli-no-such-command|启动|安装/.test(text))
    throw new Error('the error does not say which CLI or why')
})

await finish()
