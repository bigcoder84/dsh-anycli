/**
 * The release notes the settings page's 版本记录 tab pages through, newest first. They live
 * as data rather than as the repository's `docs/release-notes/v*.md` files because the client is a
 * browser bundle with no markdown reader, and this tab should read the same offline. Each release
 * has a file of its own under release-notes/, beside its notes file.
 * @module dsh-anycli/client/release-notes
 */

import type { ReleaseNote } from './release-notes/types.ts'
import { V1_0_0 } from './release-notes/v1.0.0.ts'
import { V1_0_1 } from './release-notes/v1.0.1.ts'
import { V1_0_2 } from './release-notes/v1.0.2.ts'
import { V1_0_3 } from './release-notes/v1.0.3.ts'
import { V1_0_4 } from './release-notes/v1.0.4.ts'
import { V1_0_5 } from './release-notes/v1.0.5.ts'
import { V1_0_6 } from './release-notes/v1.0.6.ts'

export type { ReleaseNote, ReleaseNoteItem, ReleaseNoteSection } from './release-notes/types.ts'

/** In display order: the first page is the newest release. */
export const RELEASE_NOTES: readonly ReleaseNote[] = [V1_0_6, V1_0_5, V1_0_4, V1_0_3, V1_0_2, V1_0_1, V1_0_0]
