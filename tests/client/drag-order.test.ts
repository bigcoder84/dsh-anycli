import { describe, expect, it } from 'vitest'
import { dropIndex } from '../../src/client/drag-order.ts'

const LISTED = ['a', 'b', 'c', 'd']

describe('dropIndex', () => {
  it('lands a row above or below the one it is dropped on, moving up or down', () => {
    expect(dropIndex(LISTED, 'd', 'b', 'before')).toBe(1)
    expect(dropIndex(LISTED, 'd', 'a', 'after')).toBe(1)
    expect(dropIndex(LISTED, 'a', 'c', 'after')).toBe(2)
    expect(dropIndex(LISTED, 'a', 'd', 'after')).toBe(3)
    expect(dropIndex(LISTED, 'a', 'c', 'before')).toBe(1)
  })

  it('moves nothing for a drop onto itself, onto its own place, or of an unknown row', () => {
    expect(dropIndex(LISTED, 'b', 'b', 'after')).toBeUndefined()
    expect(dropIndex(LISTED, 'b', 'c', 'before')).toBeUndefined()
    expect(dropIndex(LISTED, 'b', 'a', 'after')).toBeUndefined()
    expect(dropIndex(LISTED, 'x', 'a', 'before')).toBeUndefined()
    expect(dropIndex(LISTED, 'a', 'x', 'before')).toBeUndefined()
  })
})
