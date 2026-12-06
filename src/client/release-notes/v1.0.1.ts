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
