const FONT = 'Nunito, ui-sans-serif, system-ui, sans-serif'
const LOAD_TIMEOUT = 10000

const images = new Map()

async function fetchImage(url) {
  // A copy cached by the page can't be exported
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(LOAD_TIMEOUT) })
  if (!res.ok) throw new Error(`Image error: ${res.status}`)
  return createImageBitmap(await res.blob())
}

// Returns null for images that can't be exported
export async function loadImage(url) {
  if (!url) return null
  const fullUrl = url.replace('/t_cover_big/', '/t_cover_big_2x/')
  if (!images.has(fullUrl)) images.set(fullUrl, fetchImage(fullUrl))
  try {
    return await images.get(fullUrl)
  } catch {
    images.delete(fullUrl)
    return null
  }
}

// The text decides which letters of the font get loaded
export async function loadFont(text) {
  await document.fonts.load(`700 40px ${FONT}`, text).catch(() => {})
}

export function setFont(ctx, weight, size, color) {
  ctx.font = `${weight} ${size}px ${FONT}`
  ctx.fillStyle = color
}

export function shorten(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text
  const letters = Array.from(text)
  while (letters.length > 0 && ctx.measureText(`${letters.join('').trimEnd()}…`).width > width) letters.pop()
  return `${letters.join('').trimEnd()}…`
}

export function wrap(ctx, text, width) {
  const lines = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word
      if (ctx.measureText(joined).width <= width) {
        line = joined
        continue
      }
      if (line) lines.push(line)
      line = ''
      // Break words that are wider than the line
      for (const letter of word) {
        if (line && ctx.measureText(line + letter).width > width) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

// Uses the biggest size that fits, and cuts the text off at the smallest
export function fitText(ctx, text, { width, height, weight, sizes, lineHeight, color }) {
  for (const size of sizes) {
    setFont(ctx, weight, size, color)
    const step = size * lineHeight
    const maxLines = Math.floor(height / step)
    const lines = wrap(ctx, text, width)
    if (lines.length <= maxLines) return { lines, step, size }
    if (size === sizes.at(-1)) {
      const shown = lines.slice(0, maxLines)
      shown[maxLines - 1] = shorten(ctx, `${shown[maxLines - 1]} ${lines[maxLines]}`, width)
      return { lines: shown, step, size }
    }
  }
}

// Draws lines downwards from the top and returns the bottom
export function drawLines(ctx, { lines, step, size }, x, top) {
  lines.forEach((line, i) => ctx.fillText(line, x, top + size * 0.8 + i * step))
  return top + lines.length * step
}

// Fills the box and crops what doesn't fit
export function drawCropped(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height)
  const cropWidth = width / scale
  const cropHeight = height / scale
  ctx.drawImage(
    image,
    (image.width - cropWidth) / 2, (image.height - cropHeight) / 2, cropWidth, cropHeight,
    x, y, width, height
  )
}

export function roundedBox(ctx, x, y, width, height, radius) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
}
