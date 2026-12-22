/**
 * The 版本记录 page for v1.0.5, written alongside docs/release-notes/v1.0.5.md.
 * @module dsh-anycli/client/release-notes/v1.0.5
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_5: ReleaseNote = {
  version: '1.0.5',
  date: '2026-12-22',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: 'Claude Code 会话可以用 Opus 5.6 和 Sonnet 5.6',
          text: '模型选择器里现在有 Opus 5.6 和 Sonnet 5.6。之前选的是 Opus 或 Sonnet 的会话，下一条消息起分别用 Opus 5.6、Sonnet 5.6；Opus 5.5 和 Sonnet 5.5 是旧版本，不再单独列出。',
        },
        {
          text: 'Claude Code 目前没有给 Opus 5.6 提供快速模式，选它时没有闪电按钮；Fable 5.2 有。',
        },
        {
          text: 'Claude Code 的适配器（claude-agent-acp）从 0.101.0 升到 0.119.1。更新后第一次用 Claude Code 会重新下载适配器，约 400MB；也可以先在「AnyCLI 设置」里点下载。',
        },
        {
          title: '给 Claude Code 插话不再打断正在跑的命令',
          text: 'Claude Code 正在跑命令时插话，命令会先跑完，它再接着处理你的话。之前命令会被中断，可能要从头再跑一遍。',
        },
      ],
    },
    {
      heading: '🐛 修复',
      items: [
        {
          title: 'CLI 更新后给模型换了编号，之前选的模型照常能用',
          text: '新的适配器给 Fable 5.2 换了编号。之前选了 Fable 5.2 的会话可以照常发消息，选择器按钮也照常显示它的名字，不用重新选一次。其他 CLI 以后给模型换编号时也一样。',
        },
      ],
    },
    {
      heading: '📄 文档',
      items: [
        {
          text: 'README 里模型选择器、后台任务和子代理的配图换成了现在的模型：Claude Code 是 Opus 5.6、Fable 5.2、Sonnet 5.6 和 Haiku 5.5，Codex CLI 是 6.3 Astra、6.2 Sol、6.1 Terra 和 6 Luna。',
        },
      ],
    },
  ],
}
