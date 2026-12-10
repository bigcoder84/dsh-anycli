/**
 * The 版本记录 page for v1.0.2, written alongside docs/release-notes/v1.0.2.md.
 * @module dsh-anycli/client/release-notes/v1.0.2
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_2: ReleaseNote = {
  version: '1.0.2',
  date: '2026-12-10',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: 'Grok Build 支持快速模式',
          text: 'Grok Build 会话里，当前模型有 fast 档时（Grok、Composer、大部分 GPT、Claude Opus 等），思考深度左边会出现闪电按钮，用法和 Codex CLI 一样：点一下开启或关闭，开启后选择器按钮上也多一个闪电。换到没有 fast 档的模型或 Claude 模型时，Grok 会自动关掉快速模式，闪电随之变暗或消失。',
        },
        {
          text: '会话开始前闪电显示什么，第一条消息就按什么发送；没显示闪电时按关闭处理。Grok 换模型时会带上默认模型的快速模式，插件会先把它调成闪电显示的状态，不会在显示关闭时按快速模式发出、多耗用量。CLI 进程退出后，下一条消息启动的新进程也按退出前闪电显示的状态继续。',
        },
        {
          title: 'Grok Build 的子代理显示成一张卡片',
          text: 'Grok Build 派出的子代理现在和 Claude Code、Codex 一样只占一张卡片，运行时输入框上方显示「子代理：任务名」、执行到第几步和耗时，结束后展开卡片能看到每一步和它交回的结果。之前子代理的每一步都散落在对话里，它自己的思考过程也混进了回复。',
        },
        {
          title: 'Grok Build 可以选择「询问」或「始终批准」',
          text: 'Grok Build 会话的模型选择器底部多了「CLI 模式」一行，可以在「询问」和「始终批准」之间切换。「询问」时 Grok 认为有风险的操作（比如派子代理）会弹审批卡片；「始终批准」时什么都不问，选择器按钮上多一个小圆点提醒。',
        },
        {
          text: '新建的 Grok 会话沿用你上次选的那一项，第一次用时是「询问」。两轮之间切换当场生效；Grok 正在回复时切换，要等下一条消息发出前才生效。',
        },
        {
          title: 'Grok Build 显示上下文用量和缓存命中率',
          text: 'Grok Build 会话的输入框下方现在和 Claude Code、Codex 一样，显示上下文圆环和用掉的 token、缓存命中率。',
        },
        {
          title: '新会话沿用上次选的 CLI 模式',
          text: '在某个 CLI 上选过 CLI 模式后，新建的这个 CLI 的会话会从这个模式开始，比如 Grok Build 选过「始终批准」、Claude Code 选过 accept edits。各 CLI 分开记，已经开始的会话不受影响。之前每个新会话都从 CLI 自己的默认模式开始，要重新选一遍。',
        },
        {
          title: '说明选择器按钮上的小圆点',
          text: '选了「完全权限」「始终批准」这类不再询问的模式时，选择器按钮上会多一个小圆点。现在「CLI 模式」这一行和展开的菜单里，这类模式旁边也有同样的圆点，悬停会说明「这个模式下 CLI 不再请求审批」，不用再猜按钮上的点是什么意思。',
        },
      ],
    },
    {
      heading: '🐛 修复',
      items: [
        {
          title: 'CLI 会话里不再显示 DSH 的访问模式',
          text: 'CLI 没报告自己的模式时（比如 Grok Build），输入框里会显示 DSH 的「访问模式」（如「完全权限」），看起来能管住 CLI，其实管不到：CLI 做不做某件事、要不要先问你，由它自己的设置决定。现在 CLI 会话里一律不显示这个控件，需要时仍可用 `/permission` 查看和切换。',
        },
        {
          title: 'DSH 重启后不再给没有 fast 档的模型显示闪电',
          text: 'DSH 刚重启、会话还没加载完时，选择器按 CLI 默认模型显示快速模式：会话用的是没有 fast 档的模型（比如 Grok 会话里的 Gemini 4 Neon），按钮上却亮着默认模型的闪电，第一条消息随后提示这个模型没有 fast 档，点闪电也会被拒绝。现在按输入框显示的模型读取和切换快速模式。',
        },
        {
          title: '第一次用某个 CLI 时，闪电和「CLI 模式」不用再等一轮回复',
          text: '第一次选某个 CLI 时，插件还没读完它的模型列表，选择器里的闪电要等换模型或一轮回复结束后才出现；插件升级后第一次打开时，「CLI 模式」这一行也可能缺少新加的选项，要重启 DSH 才出现。现在模型列表读到时、以及每次打开选择器时都会重新读取。',
        },
      ],
    },
    {
      heading: '🔧 维护',
      items: [
        {
          title: '插件简介加上 Grok Build',
          text: '插件列表和安装弹窗里的简介现在写的是「在 DeepSeek Harness 里直接使用 Claude Code, Kimi, Codex, Grok Build, PI, OMP 等 Agent CLI」。',
        },
      ],
    },
  ],
}
