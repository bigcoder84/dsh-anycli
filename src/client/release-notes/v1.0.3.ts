/**
 * The 版本记录 page for v1.0.3, written alongside docs/release-notes/v1.0.3.md.
 * @module dsh-anycli/client/release-notes/v1.0.3
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_3: ReleaseNote = {
  version: '1.0.3',
  date: '2026-12-14',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: '输入框里的下一句建议，按 Tab 填入',
          text: 'Claude Code 和 Codex 会话回复完一轮后，空的输入框里会以灰色文字显示 CLI 预测的下一句话，后面跟着一个 Tab 键帽。按 Tab 把这句话填进输入框，可以接着修改，不会直接发送；开始打字时建议先隐藏，清空输入框后重新出现，下一轮开始后换成新的建议。',
        },
        {
          text: '建议由 CLI 自己生成：Claude Code 在回复后一秒左右给出，Codex 要等十秒上下。CLI 觉得没什么可建议的时候（比如任务已经做完、会话第一轮、计划模式）就不显示。其他 CLI 目前不提供这项能力。',
        },
        {
          text: '可以在「AnyCLI 设置 › 界面交互」里关掉「输入框里的下一句建议」。关闭后立即不再显示，之后启动的 CLI 也不再生成建议；Codex 生成建议要在每轮结束后额外请求一次模型，关掉可以省下这部分用量。',
        },
        {
          title: 'Codex 会话可以选 GPT-6.3-Astra',
          text: 'OpenAI 只把 GPT-6.3-Astra 提供给新版 Codex，之前的版本在模型菜单里看不到它。Codex 的适配器升级后，它排在 Codex 模型列表的第一位，思考深度比其他模型多一档 Persistent。',
        },
      ],
    },
    {
      heading: '🐛 修复',
      items: [
        {
          title: '会话标题栏的启动脚本和终端按钮恢复正常大小',
          text: '会话标题栏右侧的「启动脚本」和「终端」两个按钮，打开页面后图标会被挤成很小一团、颜色也比旁边的按钮深。现在和宿主自己的按钮一样大、一样颜色；终端图标换成和宿主「后台任务」同一套的样式。',
        },
        {
          text: '保存过启动脚本后，运行按钮右边的下拉箭头也能正常显示了；启动脚本列表里的运行、编辑、删除按钮同样恢复正常大小。',
        },
      ],
    },
  ],
}
