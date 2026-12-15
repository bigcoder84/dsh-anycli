/**
 * The 版本记录 page for v1.0.4, written alongside docs/release-notes/v1.0.4.md.
 * @module dsh-anycli/client/release-notes/v1.0.4
 */

import type { ReleaseNote } from './types.ts'

export const V1_0_4: ReleaseNote = {
  version: '1.0.4',
  date: '2026-12-15',
  sections: [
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
