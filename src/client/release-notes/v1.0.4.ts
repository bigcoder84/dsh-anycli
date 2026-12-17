/**
 * The 版本记录 page for v1.0.4, written alongside docs/release-notes/v1.0.4.md.
 * @module dsh-anycli/client/release-notes/v1.0.4
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_4: ReleaseNote = {
  version: '1.0.4',
  date: '2026-12-17',
  sections: [
    {
      heading: '✨ 新功能',
      items: [
        {
          title: '模型选择器认得更多厂商的模型',
          text: '模型列表里通义千问（Qwen、QwQ）、豆包（Doubao、Seed）、文心（ERNIE）、美团 LongCat、蚂蚁百灵（Ling、Ring）、快手 KAT、Mistral（含 Mixtral、Codestral、Devstral）、Llama、Gemma、NVIDIA Nemotron 的模型，行前现在显示各自厂商的图标，不再是问号。OpenCode 这类汇集多家模型的 CLI 和你在 DSH 里加的 OpenRouter 等提供方都适用。',
        },
        {
          text: 'DeepSeek 和 NVIDIA 在别家模型上做的模型按它们自己显示，比如 DeepSeek R1 Distill Qwen 显示 DeepSeek，Llama Nemotron、Qwen3 Nemotron 显示 NVIDIA。',
        },
        {
          title: 'CLI 会话固定用标准模式，不再显示 Agent 预设',
          text: '输入框选到 CLI 后，新会话页上的「标准模式 / PTC 模式」等 Agent 预设选择器会隐藏，会话头部也不再显示预设标签。这些预设决定 DSH 自己的 Agent 用哪些工具、怎么工作，CLI 带着自己的一套，没有对应的东西。切回 DeepSeek 时选择器重新出现。',
        },
        {
          text: '默认预设是 PTC 等其它模式时，选中 CLI 的新会话会在第一条消息前自动切回标准模式。之前 PTC 模式下的 CLI 在 DSH 0.3.0 上会直接报「不支持当前的 PTC 运行时」，现在不会再遇到。',
        },
        {
          text: '这个版本之前已经在 PTC 模式下开始的会话没法再用 CLI，发消息时会提示新建会话。',
        },
      ],
    },
    {
      heading: '🐛 修复',
      items: [
        {
          title: '模型选择器的搜索框恢复正常',
          text: '在 DSH 0.3.0 上，往模型选择器的搜索框里输入任何字符，选择器就会变回 DSH 原本的模型菜单。现在输入后照常在列表里筛选模型，按回车选中第一个匹配项。',
        },
      ],
    },
  ],
}
