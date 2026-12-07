import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// DSH's install dialog shows the registry's copy of `description`, and some npm mirrors strip every
// non-ASCII character from that copy. A Chinese character or full-width mark standing between two
// English words then vanishes and glues them together ("Claude Code、Kimi" read "Claude CodeKimi").
const GLUED_BY_STRIPPING = /[A-Za-z0-9][^\p{ASCII}]+[A-Za-z0-9]/u

const root = fileURLToPath(new URL('..', import.meta.url))

function declaredDescription(): string {
  const parsed: unknown = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  if (typeof parsed !== 'object' || parsed === null) throw new Error('package.json is not an object')
  const description: unknown = Reflect.get(parsed, 'description')
  if (typeof description !== 'string') throw new Error('package.json: description must be a string')
  return description
}

describe('package description', () => {
  it('keeps its English words apart when a mirror strips non-ASCII characters', () => {
    expect(declaredDescription()).not.toMatch(GLUED_BY_STRIPPING)
  })
})
