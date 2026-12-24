export const ADDABLE_BLOCKS = [
  { type: 'heading', label: 'Heading', icon: 'M6 5v14M18 5v14M6 12h12' },
  { type: 'image', label: 'Image', icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01' },
  { type: 'video', label: 'Video', icon: 'M4 5h16v14H4zM10 9l5 3-5 3z' },
  { type: 'tip', label: 'Tip box', icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V15h7v-1.1A6 6 0 0 0 12 3z' },
  { type: 'ordered_list', label: 'Numbered list', icon: 'M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v4M4 15h2l-2 4h2' },
  { type: 'unordered_list', label: 'Bullet list', icon: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01' },
  { type: 'divider', label: 'Divider', icon: 'M4 12h16' },
]

export const CALLOUT_STYLES = {
  tip: 'bg-green-900/20 border-green-700/40 text-green-300',
  warning: 'bg-yellow-900/20 border-yellow-700/40 text-yellow-300',
  note: 'bg-blue-900/20 border-blue-700/40 text-blue-300',
  important: 'bg-red-900/20 border-red-700/40 text-red-300',
}

const VIDEO_LINKS = {
  youtube: /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})/,
  twitch: /(?:clips\.twitch\.tv\/(?:embed\?clip=)?|twitch\.tv\/\w+\/clip\/)([\w-]+)/,
  streamable: /streamable\.com\/(?:e\/)?(\w+)/,
}

export function parseVideoUrl(url) {
  for (const [source, pattern] of Object.entries(VIDEO_LINKS)) {
    const match = url.match(pattern)
    if (match) return { source, videoId: match[1] }
  }
  return null
}

export function videoSrc({ source, videoId }) {
  if (source === 'youtube') return `https://www.youtube-nocookie.com/embed/${videoId}`
  if (source === 'twitch') return `https://clips.twitch.tv/embed?clip=${videoId}&parent=${window.location.hostname}`
  return `https://streamable.com/e/${videoId}`
}

const newId = () => Math.random().toString(36).substring(2, 10)

export const isList = ({ type }) => type === 'ordered_list' || type === 'unordered_list'

export function newBlock(type = 'paragraph') {
  const block = { id: newId(), type, content: '' }
  if (type === 'heading') block.level = 2
  if (type === 'tip') block.variant = 'tip'
  if (isList(block)) block.items = ['']
  return block
}

export const newChapter = () => ({ id: newId(), title: '', blocks: [newBlock()] })

export const chapterName = (chapter, index) => chapter.title?.trim() || `Chapter ${index + 1}`

// Readers don't see empty blocks
export function hasContent(block) {
  if (block.type === 'divider') return true
  if (block.type === 'image') return Boolean(block.url)
  if (block.type === 'video') return Boolean(block.videoId)
  if (isList(block)) return Boolean(block.items?.some(item => item.trim()))
  return Boolean(block.content?.trim())
}

// Every chapter needs a line to write on
export function withWritingSpace(chapters) {
  if (!chapters?.length) return [newChapter()]
  return chapters.map(chapter => (chapter.blocks?.length ? chapter : { ...chapter, blocks: [newBlock()] }))
}
