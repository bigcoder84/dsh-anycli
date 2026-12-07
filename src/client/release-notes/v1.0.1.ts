/**
 * The 版本记录 page for v1.0.1, written alongside docs/release-notes/v1.0.1.md.
 * @module dsh-anycli/client/release-notes/v1.0.1
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_1: ReleaseNote = {
  version: '1.0.1',
  date: '2026-12-06',
  sections: [
    {
      heading: '🐛 修复',
      items: [
        {
          title: '新版 DSH 里设置页报「请求失败（400）」',
          text: '在 DSH 0.2.3 及以上版本（例如用 `dsh web` 打开的网页端）里，AnyCLI 设置页的「CLI 列表」「提交信息」「额度圆环」等页签能正常加载了；变更面板、模式切换、上下文圆环和后台任务也同样恢复。旧版 DSH 不受影响。',
        },
        {
          title: '输入框上方的后台任务栏和排队消息叠在一起',
          text: '输入框上方同时有后台任务和排队消息时，后台任务栏不再被排队消息压住一截，左右也不再比排队消息宽出来：两者宽度对齐，后台任务栏作为一张独立的卡片显示在排队消息上方。只有后台任务时，它照旧贴着输入框显示。',
        },
        {
          title: 'Codex 正在等结果的命令被当成后台任务',
          text: 'Codex 跑命令时，适配器会把运行中的命令都报成后台任务，连这一轮正等着出结果的也算在内，于是输入框上方的「后台任务」栏里会闪过一些普通命令（比如几秒钟的 `find`、`rg`），开着「后台任务结束后自动续话」时，Codex 还会多收到一条「[后台任务通知]」。现在只有 CLI 放手不管的命令才算后台任务：调用已经返回或者这一轮结束了、命令还在跑。Codex 等着跑完的命令不再进任务栏，也不再触发续话通知。',
        },
        {
          title: '安装弹窗里简介的 CLI 名字连在一起',
          text: '有些 npm 镜像会去掉插件简介里的中文和中文标点，安装弹窗里的简介于是显示成「Claude CodeKimiCodexPIOMP」。简介里的 CLI 名字改用英文逗号分隔，经过这类镜像也能分开显示。',
        },
      ],
    },
    {
      heading: '🔧 维护',
      items: [
        {
          title: '新图标',
          text: '插件图标换成了 Claude Code、Codex、PI 三个 CLI 的图标叠在终端提示符上方，在插件列表和 README 里一眼能看出它是用来接 Agent CLI 的。',
        },
      ],
    },
  ],
}
