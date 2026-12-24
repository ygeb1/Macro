import { Link } from 'react-router-dom'
import { CALLOUT_STYLES, chapterName, hasContent, videoSrc } from './guideBlocks'

export function Video({ block }) {
  return (
    <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
      <iframe
        src={videoSrc(block)}
        className="w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        title={block.caption || 'Video'}
      />
    </div>
  )
}

function Caption({ text }) {
  if (!text) return null
  return <figcaption className="text-zinc-500 text-sm text-center mt-2 wrap-anywhere">{text}</figcaption>
}

function Block({ block }) {
  switch (block.type) {
    case 'paragraph':
      return <p className="text-zinc-300 leading-relaxed whitespace-pre-wrap wrap-anywhere">{block.content}</p>

    case 'heading':
      if (block.level === 3) {
        return <h4 className="text-lg font-semibold text-white mt-4 mb-2 wrap-anywhere">{block.content}</h4>
      }
      return <h3 className="text-xl font-bold text-white mt-6 mb-2 wrap-anywhere">{block.content}</h3>

    case 'image':
      return (
        <figure className="my-4">
          <img src={block.url} alt={block.caption || ''} className="w-full rounded-xl" />
          <Caption text={block.caption} />
        </figure>
      )

    case 'video':
      return (
        <figure className="my-4">
          <Video block={block} />
          <Caption text={block.caption} />
        </figure>
      )

    case 'tip':
      return (
        <div className={`border rounded-xl px-4 py-3 my-3 text-sm whitespace-pre-wrap wrap-anywhere ${CALLOUT_STYLES[block.variant || 'tip']}`}>
          <span className="font-semibold capitalize mr-2">{block.variant || 'tip'}:</span>
          {block.content}
        </div>
      )

    case 'ordered_list':
    case 'unordered_list': {
      const List = block.type === 'ordered_list' ? 'ol' : 'ul'
      return (
        <List className={`${block.type === 'ordered_list' ? 'list-decimal' : 'list-disc'} pl-6 text-zinc-300 space-y-1 my-2`}>
          {block.items.filter(item => item.trim()).map((item, i) => (
            <li key={i} className="wrap-anywhere">{item}</li>
          ))}
        </List>
      )
    }

    case 'divider':
      return <hr className="border-purple-900/30 my-6" />

    default:
      return null
  }
}

export function GuideIntro({ igdbId, gameTitle, title, summary }) {
  return (
    <>
      <div className="flex items-center gap-2 text-sm text-zinc-500 mb-3">
        <Link to={`/games/${igdbId}`} className="text-[#B68EDA] hover:underline">{gameTitle}</Link>
        <span>•</span>
        <span>Guide</span>
      </div>
      <h1 className="text-3xl font-bold text-white mb-3 wrap-anywhere">{title}</h1>
      {summary && (
        <p className="text-zinc-400 text-lg leading-relaxed mb-4 wrap-anywhere">{summary}</p>
      )}
    </>
  )
}

export function GuideChapters({ chapters = [] }) {
  return chapters.map((chapter, i) => (
    <section key={chapter.id} id={`chapter-${i}`} className="mb-10 scroll-mt-6">
      {/* A single chapter doesn't need a name */}
      {(chapter.title?.trim() || chapters.length > 1) && (
        <h2 className="text-2xl font-bold text-white mb-4 pb-2 border-b border-purple-900/30 wrap-anywhere">
          {chapterName(chapter, i)}
        </h2>
      )}
      <div className="space-y-4">
        {chapter.blocks?.filter(hasContent).map(block => <Block key={block.id} block={block} />)}
      </div>
    </section>
  ))
}
