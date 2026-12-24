import { useEffect, useRef, useState } from 'react'

const SCROLL_EDGE = 70 // pixels from the screen edge where the page starts scrolling
const SCROLL_SPEED = 10

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// Drag and drop for a vertical list of equally tall rows
export function useDragSort(count, onMove) {
  const listRef = useRef(null)
  const stopRef = useRef(null)
  const [drag, setDrag] = useState(null)

  useEffect(() => () => stopRef.current?.(), [])

  function startDrag(e, from) {
    if (e.button !== 0 || count < 2 || stopRef.current) return
    const [first, second] = listRef.current.children
    const step = second.offsetTop - first.offsetTop
    const startY = e.clientY + window.scrollY
    const listeners = new AbortController()
    const { signal } = listeners
    let pointerY = e.clientY
    let to = from
    let frame

    function update() {
      const offset = clamp(pointerY + window.scrollY - startY, -from * step, (count - 1 - from) * step)
      to = from + Math.round(offset / step)
      setDrag({ from, to, offset, step })
    }

    function scrollNearEdges() {
      const direction = pointerY < SCROLL_EDGE ? -1 : pointerY > window.innerHeight - SCROLL_EDGE ? 1 : 0
      if (direction) {
        window.scrollBy(0, direction * SCROLL_SPEED)
        update()
      }
      frame = requestAnimationFrame(scrollNearEdges)
    }

    function stop() {
      listeners.abort()
      cancelAnimationFrame(frame)
      stopRef.current = null
      setDrag(null)
    }

    window.addEventListener('pointermove', event => {
      if (event.pointerId !== e.pointerId) return
      // Scrolling waits for the first move
      frame ??= requestAnimationFrame(scrollNearEdges)
      pointerY = event.clientY
      update()
    }, { signal })
    window.addEventListener('pointerup', event => {
      if (event.pointerId !== e.pointerId) return
      stop()
      if (to !== from) onMove(from, to)
    }, { signal })
    window.addEventListener('pointercancel', stop, { signal })
    stopRef.current = stop
  }

  function moveWithKeys(e, from) {
    const to = from + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0)
    if (to === from) return
    e.preventDefault()
    if (to >= 0 && to < count) onMove(from, to)
  }

  function rowStyle(index) {
    if (!drag) return undefined
    const { from, to, offset, step } = drag
    if (index === from) return { transform: `translateY(${offset}px)`, position: 'relative', zIndex: 10 }
    // Rows between the old and new place make room
    const shift = index > from && index <= to ? -step : index < from && index >= to ? step : 0
    return { transform: `translateY(${shift}px)`, transition: 'transform 150ms' }
  }

  return { listRef, draggedIndex: drag?.from, startDrag, moveWithKeys, rowStyle }
}
