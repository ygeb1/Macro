import { Menu, MenuHandler, MenuItem, MenuList } from '@material-tailwind/react'
import { LOGOUT_ITEM, MENU_ITEM, MENU_LIST } from '../../components/menuStyles'
import { useDragSort } from '../../components/useDragSort'
import BlockEditor from './BlockEditor'
import GrowingText from './GrowingText'

const ICON_BUTTON = 'flex items-center justify-center w-7 h-7 shrink-0 rounded-lg text-zinc-600 hover:text-[#B68EDA] hover:bg-purple-500/10 focus-visible:text-[#B68EDA] aria-expanded:text-[#B68EDA] transition-colors'

// items are { label, onClick, disabled, isDelete }
function OptionsMenu({ label, items }) {
  return (
    <Menu placement="bottom-end" offset={4}>
      <MenuHandler>
        <button type="button" aria-label={label} title="Options" className={`${ICON_BUTTON} cursor-pointer`}>
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="w-5 h-5">
            {[4, 10, 16].map(x => <circle key={x} cx={x} cy="10" r="1.6" />)}
          </svg>
        </button>
      </MenuHandler>
      <MenuList className={MENU_LIST}>
        {items.map(({ label: text, onClick, disabled, isDelete }) => (
          <MenuItem key={text} disabled={disabled} onClick={onClick} className={`${MENU_ITEM} ${isDelete ? LOGOUT_ITEM : ''}`}>
            {text}
          </MenuItem>
        ))}
      </MenuList>
    </Menu>
  )
}

function ChapterEditor({ chapter, index, chapterCount, uploads, onUpload, onDeleteBlock, onDeleteChapter, actions }) {
  const { blocks } = chapter
  const { listRef, draggedIndex, startDrag, moveWithKeys, rowStyle } =
    useDragSort(blocks.length, (from, to) => actions.reorder(chapter.id, from, to))
  const isFirst = index === 0
  const isLast = index === chapterCount - 1
  const lastBlock = blocks.at(-1)
  const endsWithEmptyLine = lastBlock.type === 'paragraph' && !lastBlock.content

  function blockOptions(block, i) {
    return [
      { label: 'Add below', onClick: () => actions.addLine(block.id) },
      block.type === 'heading' && {
        label: block.level === 3 ? 'Make it bigger' : 'Make it smaller',
        onClick: () => actions.update(block.id, { level: block.level === 3 ? 2 : 3 }),
      },
      { label: 'Move up', disabled: isFirst && i === 0, onClick: () => actions.move(block.id, -1) },
      { label: 'Move down', disabled: isLast && i === blocks.length - 1, onClick: () => actions.move(block.id, 1) },
      { label: 'Delete', isDelete: true, onClick: () => onDeleteBlock(block) },
    ].filter(Boolean)
  }

  return (
    <section aria-label={`Chapter ${index + 1}`} className="mb-10">
      <div className="flex items-start gap-1 sm:gap-2 mb-4 pb-2 border-b border-purple-900/40">
        <GrowingText
          value={chapter.title || ''}
          onChange={e => actions.setChapterTitle(chapter.id, e.target.value)}
          data-field={chapter.id}
          data-enter="next"
          aria-label={`Chapter ${index + 1} title`}
          placeholder={chapterCount > 1 ? `Chapter ${index + 1}` : 'Chapter title (optional)'}
          className="flex-1 ml-8 sm:ml-9 text-2xl font-bold text-white"
        />
        {chapterCount > 1 && (
          <OptionsMenu
            label={`Chapter ${index + 1} options`}
            items={[
              { label: 'Move chapter up', disabled: isFirst, onClick: () => actions.moveChapter(chapter.id, -1) },
              { label: 'Move chapter down', disabled: isLast, onClick: () => actions.moveChapter(chapter.id, 1) },
              { label: 'Delete chapter', isDelete: true, onClick: () => onDeleteChapter(chapter, index) },
            ]}
          />
        )}
      </div>

      <div ref={listRef} className="flex flex-col gap-4">
        {blocks.map((block, i) => (
          <div
            key={block.id}
            data-block={block.id}
            style={rowStyle(i)}
            className={`group/block relative flex items-start gap-1 sm:gap-2 rounded-lg ${
              draggedIndex === i ? 'bg-[#1a1025] shadow-lg shadow-black/60' : ''
            }`}
          >
            <button
              type="button"
              disabled={blocks.length < 2}
              onPointerDown={e => startDrag(e, i)}
              onKeyDown={e => moveWithKeys(e, i)}
              aria-label="Move"
              title="Drag, or use the up and down arrow keys"
              className={`${ICON_BUTTON} touch-none select-none cursor-grab active:cursor-grabbing disabled:invisible`}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                {[6, 12, 18].map(y => [9, 15].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
              </svg>
            </button>

            <div className="flex-1 min-w-0">
              <BlockEditor
                block={block}
                isOnly={blocks.length === 1}
                uploading={uploads.includes(block.id)}
                onUpload={onUpload}
                actions={actions}
              />
            </div>

            <OptionsMenu label="Options" items={blockOptions(block, i)} />

            {/* Appears when pointing between two blocks */}
            {i < blocks.length - 1 && draggedIndex === undefined && (
              <button
                type="button"
                onClick={() => actions.addLine(block.id)}
                aria-label="Add here"
                title="Add here"
                className="absolute inset-x-8 sm:inset-x-9 top-full z-10 h-4 hidden pointer-fine:flex items-center opacity-0 hover:opacity-100 focus-visible:opacity-100 focus:outline-none transition-opacity cursor-pointer"
              >
                <span className="flex-1 h-px bg-purple-500/50" />
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-purple-700 text-white text-sm leading-none">+</span>
                <span className="flex-1 h-px bg-purple-500/50" />
              </button>
            )}
          </div>
        ))}
      </div>

      {!endsWithEmptyLine && (
        <button
          type="button"
          onClick={() => actions.addLine(lastBlock.id)}
          className="ml-8 sm:ml-9 mt-4 px-3 py-1.5 text-sm font-semibold text-[#B68EDA] rounded-lg bg-purple-500/10 hover:bg-purple-500/20 hover:text-white transition-colors cursor-pointer"
        >
          + Add
        </button>
      )}
    </section>
  )
}

export default ChapterEditor
