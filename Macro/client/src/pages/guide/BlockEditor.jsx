import { memo, useRef, useState } from 'react'
import GrowingText from './GrowingText'
import { Video } from './GuideContent'
import { ADDABLE_BLOCKS, CALLOUT_STYLES, isList, parseVideoUrl } from './guideBlocks'

const SMALL_BUTTON = 'px-2 py-1.5 text-xs font-semibold text-[#d9c3ee] bg-[#1a1025] border border-purple-500/30 rounded-lg hover:bg-[#2a1a3f] hover:text-white transition-colors cursor-pointer'

// The cursor is at the start with nothing selected
const isAtStart = ({ selectionStart, selectionEnd }) => selectionStart === 0 && selectionEnd === 0

const isPlainEnter = e => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing

function AddButtons({ blockId, actions, alwaysShown }) {
  return (
    <div className={`${alwaysShown ? 'flex' : 'hidden group-focus-within/block:flex'} flex-wrap gap-1.5 mt-3`}>
      {ADDABLE_BLOCKS.map(({ type, label, icon }) => (
        <button
          key={type}
          type="button"
          // Keeps the buttons open until the click lands
          onMouseDown={e => e.preventDefault()}
          onClick={() => actions.setType(blockId, type)}
          className={`flex items-center gap-1.5 ${SMALL_BUTTON}`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="w-4 h-4">
            <path d={icon} />
          </svg>
          {label}
        </button>
      ))}
    </div>
  )
}

function TextBlock({ block, isOnly, actions }) {
  const isHeading = block.type === 'heading'

  function handleKeyDown(e) {
    const { selectionStart, selectionEnd, value } = e.target
    if (isPlainEnter(e)) {
      e.preventDefault()
      actions.split(block.id, value.slice(0, selectionStart), value.slice(selectionEnd))
    }
    if (e.key === 'Backspace' && isAtStart(e.target)) {
      e.preventDefault()
      if (isHeading && !value) actions.setType(block.id, 'paragraph')
      else actions.joinPrevious(block.id)
    }
  }

  return (
    <>
      <GrowingText
        value={block.content || ''}
        onChange={e => actions.update(block.id, { content: e.target.value })}
        onKeyDown={handleKeyDown}
        data-field={block.id}
        aria-label={isHeading ? 'Heading' : 'Text'}
        placeholder={isHeading ? 'Heading' : isOnly ? 'Start writing, or add something below' : 'Write something'}
        className={isHeading
          ? `text-white ${block.level === 3 ? 'text-lg font-semibold' : 'text-xl font-bold'}`
          : 'text-zinc-300 leading-relaxed'}
      />
      {!isHeading && !block.content && (
        <AddButtons blockId={block.id} actions={actions} alwaysShown={isOnly} />
      )}
    </>
  )
}

function CaptionField({ block, actions }) {
  return (
    <GrowingText
      value={block.caption || ''}
      onChange={e => actions.update(block.id, { caption: e.target.value })}
      onKeyDown={e => {
        if (!isPlainEnter(e)) return
        e.preventDefault()
        actions.addLine(block.id)
      }}
      data-field={`${block.id}-caption`}
      aria-label="Caption"
      placeholder="Add a caption (optional)"
      className="mt-2 text-sm text-zinc-500 [&>*]:text-center"
    />
  )
}

function ImageBlock({ block, uploading, onUpload, actions }) {
  const inputRef = useRef(null)
  const choose = () => inputRef.current.click()

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          const [file] = e.target.files
          e.target.value = ''
          if (file) onUpload(block.id, file)
        }}
      />
      {block.url ? (
        <div className="relative">
          <img src={block.url} alt={block.caption || ''} className="w-full rounded-xl" />
          <button type="button" onClick={choose} disabled={uploading} className={`absolute top-3 right-3 ${SMALL_BUTTON}`}>
            {uploading ? 'Uploading…' : 'Replace'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={choose}
          disabled={uploading}
          data-field={block.id}
          className="w-full px-6 py-10 text-center bg-purple-500/5 border-2 border-dashed border-purple-500/30 rounded-xl hover:border-purple-500 focus-visible:border-purple-500 focus:outline-none transition-colors cursor-pointer"
        >
          <span className="block text-sm font-semibold text-[#B68EDA]">{uploading ? 'Uploading…' : 'Choose an image'}</span>
          {!uploading && <span className="block mt-1 text-xs text-zinc-500">You can also drop or paste one</span>}
        </button>
      )}
      <CaptionField block={block} actions={actions} />
    </div>
  )
}

function VideoBlock({ block, actions }) {
  const [link, setLink] = useState('')
  const [failed, setFailed] = useState(false)

  function embed(url) {
    const video = parseVideoUrl(url)
    setFailed(!video)
    if (video) actions.update(block.id, video, { field: `${block.id}-caption` })
    return Boolean(video)
  }

  if (block.videoId) {
    return (
      <div>
        <Video block={block} />
        <CaptionField block={block} actions={actions} />
        <button
          type="button"
          onClick={() => {
            setLink('')
            actions.update(block.id, { videoId: null, source: null }, { field: block.id })
          }}
          className="block mx-auto mt-1 text-xs text-zinc-500 underline underline-offset-2 hover:text-[#B68EDA] transition-colors cursor-pointer"
        >
          Use a different video
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={e => {
        e.preventDefault()
        embed(link)
      }}
      className="p-4 bg-purple-500/5 border-2 border-dashed border-purple-500/30 rounded-xl"
    >
      <div className="flex gap-2">
        <input
          value={link}
          onChange={e => {
            setLink(e.target.value)
            setFailed(false)
          }}
          onPaste={e => {
            if (embed(e.clipboardData.getData('text'))) e.preventDefault()
          }}
          data-field={block.id}
          aria-label="Video link"
          placeholder="Paste a video link"
          className="flex-1 min-w-0 px-3 py-2 text-sm bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-200 focus:outline-none focus:border-purple-500"
        />
        <button type="submit" className={SMALL_BUTTON}>Add</button>
      </div>
      <p role={failed ? 'alert' : undefined} className={`mt-2 text-xs ${failed ? 'text-red-400' : 'text-zinc-500'}`}>
        {failed ? "That link didn't work. Use one from YouTube, Twitch clips or Streamable." : 'Works with YouTube, Twitch clips and Streamable'}
      </p>
    </form>
  )
}

function TipBlock({ block, actions }) {
  const variant = block.variant || 'tip'

  return (
    <div className={`flex flex-wrap gap-x-2 gap-y-1 border rounded-xl px-4 py-3 text-sm ${CALLOUT_STYLES[variant]}`}>
      <select
        value={variant}
        onChange={e => actions.update(block.id, { variant: e.target.value })}
        aria-label="Kind of box"
        title="Change the kind of box"
        className="self-start -ml-1 field-sizing-content font-semibold capitalize rounded cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-current"
      >
        {Object.keys(CALLOUT_STYLES).map(v => (
          <option key={v} value={v} className="bg-[#1a1025] text-zinc-200 capitalize">{v}</option>
        ))}
      </select>
      <GrowingText
        value={block.content || ''}
        onChange={e => actions.update(block.id, { content: e.target.value })}
        onKeyDown={e => {
          if (isPlainEnter(e)) {
            e.preventDefault()
            actions.addLine(block.id)
          }
          if (e.key === 'Backspace' && !e.target.value) {
            e.preventDefault()
            actions.setType(block.id, 'paragraph')
          }
        }}
        data-field={block.id}
        aria-label="Tip text"
        placeholder="Something worth pointing out"
        className="flex-1 basis-40"
      />
    </div>
  )
}

function ListBlock({ block, actions }) {
  const items = block.items?.length ? block.items : ['']
  const field = i => `${block.id}-${i}`

  // Swaps one item for others
  function replaceItem(i, newItems, focus) {
    actions.update(block.id, { items: items.toSpliced(i, 1, ...newItems) }, focus)
  }

  function handleKeyDown(e, i) {
    const { selectionStart, selectionEnd, value } = e.target
    if (isPlainEnter(e)) {
      e.preventDefault()
      if (!value && i > 0 && i === items.length - 1) return actions.leaveList(block.id)
      replaceItem(i, [value.slice(0, selectionStart), value.slice(selectionEnd)], { field: field(i + 1), at: 0 })
    }
    if (e.key === 'Backspace' && isAtStart(e.target)) {
      if (i > 0) {
        e.preventDefault()
        const previous = items[i - 1]
        actions.update(
          block.id,
          { items: items.toSpliced(i - 1, 2, previous + value) },
          { field: field(i - 1), at: previous.length }
        )
      } else if (!value && items.length === 1) {
        e.preventDefault()
        actions.setType(block.id, 'paragraph')
      }
    }
  }

  function handlePaste(e, i) {
    const lines = e.clipboardData.getData('text').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    if (lines.length < 2) return
    e.preventDefault()
    const { selectionStart, selectionEnd, value } = e.target
    lines[0] = value.slice(0, selectionStart) + lines[0]
    const at = lines.at(-1).length
    lines[lines.length - 1] += value.slice(selectionEnd)
    replaceItem(i, lines, { field: field(i + lines.length - 1), at })
  }

  return (
    <div className="space-y-1 text-zinc-300">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <span aria-hidden="true" className="w-5 shrink-0 text-right text-zinc-500">
            {block.type === 'ordered_list' ? `${i + 1}.` : '•'}
          </span>
          <GrowingText
            value={item}
            onChange={e => replaceItem(i, [e.target.value])}
            onKeyDown={e => handleKeyDown(e, i)}
            onPaste={e => handlePaste(e, i)}
            data-field={field(i)}
            aria-label={`Item ${i + 1}`}
            placeholder={i === 0 ? 'First item, then press Enter for the next' : 'Next item'}
            className="flex-1"
          />
        </div>
      ))}
    </div>
  )
}

function BlockEditor({ block, isOnly, uploading, onUpload, actions }) {
  if (block.type === 'image') return <ImageBlock block={block} uploading={uploading} onUpload={onUpload} actions={actions} />
  if (block.type === 'video') return <VideoBlock block={block} actions={actions} />
  if (block.type === 'tip') return <TipBlock block={block} actions={actions} />
  if (isList(block)) return <ListBlock block={block} actions={actions} />
  if (block.type === 'divider') return <hr className="my-3 border-purple-500/30" />
  return <TextBlock block={block} isOnly={isOnly} actions={actions} />
}

export default memo(BlockEditor)
