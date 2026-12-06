/**
 * The 版本记录 page for v1.0.0, written alongside docs/release-notes/v1.0.0.md.
 * @module dsh-anycli/client/release-notes/v1.0.0
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_0: ReleaseNote = {
  version: '1.0.0',
  date: '2026-12-06',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: '在 DSH 里用 Agent CLI',
          text: '在输入框旁的模型选择器里选 Claude Code、Kimi CLI、Codex CLI、PI CLI、OMP CLI、OpenCode 或 CodeBuddy CLI，像用模型一样和它对话；工具调用、审批和改动摘要都走 DSH 的原生界面。',
        },
        {
          title: '模型和模式',
          text: '每个 CLI 只列它真实可用的模型，思考深度和 CLI 模式都在同一个选择器里，会话中途也能切换。',
        },
        {
          title: '变更面板',
          text: '右侧栏「变更」按已暂存、未暂存、未跟踪分组列出改动，可以暂存、撤销、提交、推拉和切换分支，提交信息可以交给 AI 生成。',
        },
        {
          title: '工作区工具',
          text: '启动脚本、新建 Worktree、文件右键「添加到对话」和标题栏的终端按钮，常用操作不用离开会话。',
        },
        {
          title: '运行状态',
          text: '会话列表标出每个会话所用的 CLI 和运行状态；后台任务和子代理在输入框上方单独列出；/compact 交给 CLI 压缩它自己的上下文。',
        },
        { title: '额度圆环', text: '左侧栏底部用圆环显示 Claude 与 Codex 订阅的剩余额度。' },
        {
          title: 'AnyCLI 设置',
          text: '在 DSH 设置里调整 CLI 的顺序和开关，插件加的每项界面交互都能单独关掉。',
        },
        {
          title: '新版本提示',
          text: '有新版本时，设置页的版本号和模型弹窗都会提示；点「去更新」直接打开 DSH「插件」页里本插件的详情页更新。',
        },
      ],
    },
  ],
}
