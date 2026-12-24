import { useEffect, useRef, useState } from 'react'

const SCROLL_EDGE = 70 // pixels from the screen edge where the page starts scrolling
const SCROLL_SPEED = 10

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// Drag and drop for a vertical list
export function useDragSort(count, onMove) {
  const listRef = useRef(null)
  const stopRef = useRef(null)
  const [drag, setDrag] = useState(null)

  useEffect(() => () => stopRef.current?.(), [])

  function startDrag(e, from) {
    if (e.button !== 0 || count < 2 || stopRef.current) return
    const rows = [...listRef.current.children].map(({ offsetTop: top, offsetHeight: height }) =>
      ({ top, bottom: top + height, middle: top + height / 2 }))
    const row = rows[from]
    // How far the other rows move to make room
    const step = row.bottom - row.top + rows[1].top - rows[0].bottom
    const startY = e.clientY + window.scrollY
    const listeners = new AbortController()
    const { signal } = listeners
    let pointerY = e.clientY
    let to = from
    let frame

    // Keeps the drag going over embedded videos
    e.currentTarget.setPointerCapture(e.pointerId)

    function update() {
      const offset = clamp(pointerY + window.scrollY - startY, rows[0].top - row.top, rows.at(-1).bottom - row.bottom)
      const isAbove = ({ middle }, i) => (i < from ? middle <= row.top + offset : i > from && middle <= row.bottom + offset)
      to = rows.filter(isAbove).length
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
