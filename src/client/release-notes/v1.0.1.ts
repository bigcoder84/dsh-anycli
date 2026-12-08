/**
 * The 版本记录 page for v1.0.1, written alongside docs/release-notes/v1.0.1.md.
 * @module dsh-anycli/client/release-notes/v1.0.1
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_1: ReleaseNote = {
  version: '1.0.1',
  date: '2026-12-08',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: '接入 Grok Build',
          text: '模型选择器顶部多了 Grok Build（原 Cursor 的命令行产品）的标签。要先用官方脚本安装 `grok`（`curl -fsSL https://x.ai/cli/install.sh | bash`），再运行 `grok login` 登录。Grok 系列模型显示 Grok 的图标。尚未用真实账号完整验证。',
        },
        {
          title: '在设置里下载 CLI',
          text: '「AnyCLI 设置 → CLI 列表」里每个 CLI 名字后面写着它准备好没有，没下载的点右边的下载图标即可：用 npx 启动的 CLI 下载它的 ACP 包，自带 ACP 的 CLI（OMP、OpenCode、CodeBuddy、Grok Build）用官方安装命令装好，PI 会顺带装上它需要的 pi。下完显示「已就绪」，并在后台读好模型列表，之后在模型选择器里点它不用再等下载。下载过程中显示已用时间，可以取消；失败时写一行原因，鼠标移上去能看完整输出。',
        },
        {
          title: '拖动调整提供方顺序',
          text: 'CLI 列表去掉了上下箭头，改成拖动每行左边的手柄调整顺序；也可以选中手柄后按 ↑ ↓。',
        },
      ],
    },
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
          text: 'Codex 跑命令时，适配器会把运行中的命令都报成后台任务，连这一轮正等着出结果的也算在内，于是输入框上方的「后台任务」栏里会闪过一些普通命令（比如几秒钟的 `find`、`rg`）。现在只有 CLI 放手不管的命令才算后台任务：调用已经返回或者这一轮结束了、命令还在跑。Codex 等着跑完的命令不再进任务栏。',
        },
      ],
    },
    {
      heading: '🔧 维护',
      items: [
        {
          title: '去掉「后台任务结束后自动续话」',
          text: '「AnyCLI 设置 → 界面交互」里的「后台任务结束后自动续话」开关去掉了。Codex 这类不会自己接着干活的 CLI，后台命令结束后插件不再替你发消息让它继续，需要时请自己说一句；Claude Code 会自己接着干活，不受影响。',
        },
        {
          title: '新图标',
          text: '插件图标换成了 Claude Code、Codex、PI 三个 CLI 的图标叠在终端提示符上方，在插件列表和 README 里一眼能看出它是用来接 Agent CLI 的。',
        },
      ],
    },
  ],
}
