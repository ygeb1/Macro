import { useEffect, useMemo, useRef, useState } from 'react'
import { isList, newBlock, newChapter } from './guideBlocks'

const isEmptyText = block => block.type === 'paragraph' && !block.content

const lastField = block => (isList(block) ? `${block.id}-${block.items.length - 1}` : block.id)

const moveItem = (list, from, to) => {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

// The chapters being edited and everything that can be done to them
export default function useChapters() {
  const [chapters, setChapters] = useState(() => [newChapter()])
  const latest = useRef(chapters)
  const nextFocus = useRef(null)

  // Move the cursor once the new blocks are on the page
  useEffect(() => {
    if (!nextFocus.current) return
    const { field, at } = nextFocus.current
    nextFocus.current = null
    const element = document.querySelector(`[data-field="${field}"]`)
    if (!element) return
    element.focus()
    const position = at ?? element.value?.length
    if (element.tagName === 'TEXTAREA') element.setSelectionRange(position, position)
  }, [chapters])

  const actions = useMemo(() => {
    // focus is { field, at }, and leaving out at means the end of the text
    function change(next, focus) {
      latest.current = next
      if (focus) nextFocus.current = focus
      setChapters(next)
    }

    function find(blockId) {
      const chapterIndex = latest.current.findIndex(c => c.blocks.some(b => b.id === blockId))
      const chapter = latest.current[chapterIndex]
      return { chapterIndex, chapter, index: chapter?.blocks.findIndex(b => b.id === blockId) }
    }

    function changeBlocks(chapterId, getBlocks, focus) {
      change(latest.current.map(c => (c.id === chapterId ? { ...c, blocks: getBlocks(c.blocks) } : c)), focus)
    }

    // Swaps a block for other blocks
    function replace(blockId, getBlocks, focus) {
      const { chapter } = find(blockId)
      if (!chapter) return
      changeBlocks(chapter.id, blocks => blocks.flatMap(b => (b.id === blockId ? getBlocks(b) : b)), focus)
    }

    return {
      load: next => change(next),

      update: (blockId, changes, focus) => replace(blockId, b => ({ ...b, ...changes }), focus),

      setType(blockId, type) {
        const block = { ...newBlock(type), id: blockId }
        if (type !== 'divider') {
          return replace(blockId, () => block, { field: isList(block) ? lastField(block) : blockId })
        }
        const line = newBlock()
        replace(blockId, () => [block, line], { field: line.id })
      },

      addLine(blockId) {
        const { chapter, index } = find(blockId)
        const nearby = [chapter.blocks[index], chapter.blocks[index + 1]].find(b => b && isEmptyText(b))
        const line = nearby || newBlock()
        replace(blockId, b => (nearby ? b : [b, line]), { field: line.id })
      },

      addImage(blockId) {
        const image = newBlock('image')
        replace(blockId, b => (isEmptyText(b) ? image : [b, image]))
        return image.id
      },

      split(blockId, before, after) {
        const line = { ...newBlock(), content: after }
        replace(blockId, b => [{ ...b, content: before }, line], { field: line.id, at: 0 })
      },

      // Backspace at the start of a line
      joinPrevious(blockId) {
        const { chapter, index } = find(blockId)
        const block = chapter.blocks[index]
        const previous = chapter.blocks[index - 1]
        if (!previous) return
        const isText = previous.type === 'paragraph' || previous.type === 'heading'
        if (block.content && !isText) return
        const content = previous.content || ''
        changeBlocks(
          chapter.id,
          blocks => blocks
            .filter(b => b.id !== blockId)
            .map(b => (b.id === previous.id && block.content ? { ...b, content: content + block.content } : b)),
          { field: lastField(previous), at: isText ? content.length : undefined }
        )
      },

      // Enter on an empty last item
      leaveList(blockId) {
        const line = newBlock()
        replace(blockId, b => [{ ...b, items: b.items.slice(0, -1) }, line], { field: line.id })
      },

      // Returns a way to put the block back
      remove(blockId) {
        const { chapter, index } = find(blockId)
        const block = chapter.blocks[index]
        changeBlocks(chapter.id, blocks => (blocks.length > 1 ? blocks.filter(b => b.id !== blockId) : [newBlock()]))
        return () => {
          const target = latest.current.find(c => c.id === chapter.id) || latest.current.at(-1)
          changeBlocks(target.id, blocks => blocks.toSpliced(index, 0, block))
        }
      },

      reorder: (chapterId, from, to) => changeBlocks(chapterId, blocks => moveItem(blocks, from, to)),

      // Moves past the edge of a chapter into the next one
      move(blockId, direction) {
        const { chapterIndex, chapter, index } = find(blockId)
        const target = index + direction
        if (chapter.blocks[target]) {
          return changeBlocks(chapter.id, blocks => moveItem(blocks, index, target))
        }
        const neighbour = latest.current[chapterIndex + direction]
        if (!neighbour) return
        const block = chapter.blocks[index]
        const rest = chapter.blocks.filter(b => b.id !== blockId)
        change(latest.current.map(c => {
          if (c.id === chapter.id) return { ...c, blocks: rest.length ? rest : [newBlock()] }
          if (c.id === neighbour.id) return { ...c, blocks: direction > 0 ? [block, ...c.blocks] : [...c.blocks, block] }
          return c
        }))
      },

      setChapterTitle: (chapterId, title) =>
        change(latest.current.map(c => (c.id === chapterId ? { ...c, title } : c))),

      addChapter() {
        const chapter = newChapter()
        change([...latest.current, chapter], { field: chapter.id })
      },

      removeChapter: chapterId => change(latest.current.filter(c => c.id !== chapterId)),

      moveChapter(chapterId, direction) {
        const index = latest.current.findIndex(c => c.id === chapterId)
        change(moveItem(latest.current, index, index + direction))
      },
    }
  }, [])

  return { chapters, actions }
}
