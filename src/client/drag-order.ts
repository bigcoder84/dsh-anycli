/**
 * Reordering the CLI list: drag a row onto another, dropping it above or below by which half
 * the pointer is over, or focus its handle and press the up and down arrows.
 * @module dsh-anycli/client/drag-order
 */

import { useState } from 'react'
import type { DragEvent, KeyboardEvent } from 'react'

/** Where a dragged row would land relative to the row under the pointer. */
type Side = 'before' | 'after'

/** The handlers and marks one row needs. */
export interface DragOrder {
  readonly rowProps: (id: string) => {
    readonly draggable: true
    readonly onDragStart: (event: DragEvent<HTMLElement>) => void
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void
    readonly onDrop: (event: DragEvent<HTMLElement>) => void
    readonly onDragEnd: () => void
  }
  /** `dragging` for the row being moved; the side a drop would land on for the row under it. */
  readonly markOf: (id: string) => 'dragging' | Side | undefined
  readonly onHandleKey: (id: string, event: KeyboardEvent<HTMLElement>) => void
}

/**
 * Where a row dropped beside another ends up.
 * @param listed - the ids in their current order.
 * @param dragged - the row being moved.
 * @param target - the row it was dropped on.
 * @param side - which side of the target it lands on.
 * @returns its index once moved, or undefined when the drop moves nothing.
 */
export function dropIndex(listed: readonly string[], dragged: string, target: string, side: Side): number | undefined {
  const from = listed.indexOf(dragged)
  const at = listed.indexOf(target)
  if (from === -1 || at === -1 || dragged === target) return undefined
  const slot = side === 'before' ? at : at + 1
  // The dragged row leaves its own place first, so every later slot moves up by one.
  const to = slot > from ? slot - 1 : slot
  return to === from ? undefined : to
}

function sideOf(event: DragEvent<HTMLElement>): Side {
  const box = event.currentTarget.getBoundingClientRect()
  return event.clientY < box.top + box.height / 2 ? 'before' : 'after'
}

/**
 * @param listed - the ids in their current order.
 * @param moveTo - moves one id to an index.
 * @returns the handlers for the rows and their handles.
 */
export function useDragOrder(listed: readonly string[], moveTo: (id: string, to: number) => void): DragOrder {
  const [dragged, setDragged] = useState<string | undefined>(undefined)
  const [over, setOver] = useState<{ readonly id: string; readonly side: Side } | undefined>(undefined)
  const reset = (): void => {
    setDragged(undefined)
    setOver(undefined)
  }
  return {
    rowProps: (id) => ({
      draggable: true,
      onDragStart: (event) => {
        const { dataTransfer } = event
        dataTransfer.effectAllowed = 'move'
        // Firefox starts no drag without data.
        dataTransfer.setData('text/plain', id)
        setDragged(id)
      },
      onDragOver: (event) => {
        if (dragged === undefined) return
        event.preventDefault()
        const side = sideOf(event)
        if (over?.id !== id || over.side !== side) setOver({ id, side })
      },
      onDrop: (event) => {
        event.preventDefault()
        const to = dragged === undefined ? undefined : dropIndex(listed, dragged, id, sideOf(event))
        if (dragged !== undefined && to !== undefined) moveTo(dragged, to)
        reset()
      },
      onDragEnd: reset,
    }),
    markOf: (id) => (id === dragged ? 'dragging' : over?.id === id && dragged !== undefined ? over.side : undefined),
    onHandleKey: (id, event) => {
      const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
      if (delta === 0) return
      event.preventDefault()
      const to = listed.indexOf(id) + delta
      if (to >= 0 && to < listed.length) moveTo(id, to)
    },
  }
}
