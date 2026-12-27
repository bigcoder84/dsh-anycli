/**
 * The 版本记录 page for v1.0.6, written alongside docs/release-notes/v1.0.6.md.
 * @module dsh-anycli/client/release-notes/v1.0.6
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_6: ReleaseNote = {
  version: '1.0.6',
  date: '2026-12-27',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: '支持 DSH 0.4.0',
          text: '支持的 DSH 版本改为 >=0.3.0-rc.4 <0.5.0，可以装在 DSH 0.3.0 和 0.4.0 上，包括目前的 0.4.0-rc.1。',
        },
        {
          text: '不再支持 DSH 0.2.x。还在用 0.2.x 的话，请先更新 DSH，或者继续使用 v1.0.5。',
        },
      ],
    },
    {
      heading: '🐛 修复',
      items: [
        {
          title: '更新提醒和 DSH「插件」页保持一致',
          text: '从本地目录安装的插件不再检查更新，也不再提醒。',
        },
        {
          text: '从 npm 安装的，只有「插件」页里真的能更新时才会提醒。之前看的是 GitHub 上的最新版本，npm 镜像还没同步时，点「去更新」过去却没有更新。',
        },
        {
          text: '提醒和「AnyCLI 设置」标题旁显示的当前版本，和「插件」页显示的一致。',
        },
        {
          text: '更新完再打开模型选择器，提醒会自动消失，不用等下一次检查。',
        },
        {
          title: '普通会话不再带上 CLI 专用的工具',
          text: '在 DSH 0.3.0 上，DeepSeek 等非 CLI 会话的工具列表里会多出一个只给 CLI 记录用的 cli_tool，白占上下文。现在只有 CLI 会话才有它。',
        },
      ],
    },
  ],
}
