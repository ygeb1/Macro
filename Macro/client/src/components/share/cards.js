import { getUserGenres } from '../../api'
import { heroImg } from '../../assets/assets.js'
import { labelLines, spread } from '../genregraph/genreLabels'
import {
  drawCropped,
  drawLines,
  fitText,
  loadFont,
  loadImage,
  roundedBox,
  setFont,
  shorten,
} from './canvas'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350

const MARGIN = 72
const INNER_WIDTH = CARD_WIDTH - MARGIN * 2
const CENTER = CARD_WIDTH / 2
const FOOTER_TOP = 1256
const COVER_RATIO = 4 / 3
const GAP = 20

const WHITE = '#ffffff'
const PURPLE = '#B68EDA'
const GRAY = '#a1a1aa'

const MIN_GENRES = 3
const GRAPH_HEIGHT = 226
const GRAPH_RINGS = 3

// Every played or reviewed game once, highest rated first
function rankGames(catalog, reviews) {
  const games = new Map()
  for (const entry of catalog) {
    if (entry.status !== 'want_to_play') games.set(entry.igdb_id, { ...entry, rating: 0 })
  }
  for (const review of reviews) {
    const game = games.get(review.igdb_id)
    if (game?.rating) continue
    games.set(review.igdb_id, { play_hours: 0, ...game, ...review, rating: review.rating || 0 })
  }
  return [...games.values()].sort((a, b) => b.rating - a.rating || b.play_hours - a.play_hours)
}

export const getTopRated = reviews => rankGames([], reviews).filter(game => game.rating)

const withCovers = games =>
  Promise.all(games.map(async game => ({ ...game, cover: await loadImage(game.cover_url) })))

function createCard() {
  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

function drawBackground(ctx) {
  ctx.fillStyle = '#0e0a15'
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  ctx.fillStyle = '#1b1226'
  for (let x = 30; x < CARD_WIDTH; x += 60) {
    for (let y = 15; y < CARD_HEIGHT; y += 60) {
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const glow = ctx.createRadialGradient(CARD_WIDTH, 0, 0, CARD_WIDTH, 0, 1100)
  glow.addColorStop(0, 'rgba(126, 34, 206, 0.5)')
  glow.addColorStop(1, 'rgba(126, 34, 206, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
}

// Shrinking the cover first blurs it in every browser
function drawBlurredCover(ctx, cover) {
  let image = cover
  for (const width of [270, 90, 30, 90, 270]) {
    const step = document.createElement('canvas')
    step.width = width
    step.height = width * (CARD_HEIGHT / CARD_WIDTH)
    const stepCtx = step.getContext('2d')
    stepCtx.imageSmoothingQuality = 'high'
    drawCropped(stepCtx, image, 0, 0, step.width, step.height)
    image = step
  }
  drawCropped(ctx, image, 0, 0, CARD_WIDTH, CARD_HEIGHT)

  const shade = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT)
  shade.addColorStop(0, 'rgba(14, 10, 21, 0.72)')
  shade.addColorStop(1, 'rgba(14, 10, 21, 0.94)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
}

function drawFrame(ctx, logo) {
  if (logo) {
    const width = 250
    ctx.save()
    ctx.shadowColor = PURPLE
    ctx.shadowBlur = 8
    ctx.drawImage(logo, MARGIN, 56, width, width * (logo.height / logo.width))
    ctx.restore()
  }

  ctx.fillStyle = 'rgba(182, 142, 218, 0.35)'
  ctx.fillRect(MARGIN, FOOTER_TOP, INNER_WIDTH, 2)
  setFont(ctx, 700, 30, PURPLE)
  ctx.fillText(shorten(ctx, location.host, INNER_WIDTH), MARGIN, FOOTER_TOP + 50)
}

function drawAvatar(ctx, image, user, x, y, size) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.fillStyle = '#581c87'
  ctx.fill()
  ctx.lineWidth = size / 14
  ctx.strokeStyle = '#a855f7'
  ctx.stroke()
  ctx.clip()
  if (image) {
    drawCropped(ctx, image, x, y, size, size)
  } else {
    ctx.textAlign = 'center'
    setFont(ctx, 800, size * 0.45, WHITE)
    ctx.fillText(user.username[0].toUpperCase(), x + size / 2, y + size * 0.65)
  }
  ctx.restore()
}

function drawCover(ctx, game, x, y, width, height) {
  const radius = Math.min(24, width / 12)
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 10
  roundedBox(ctx, x, y, width, height, radius)
  ctx.fillStyle = '#2a1a3d'
  ctx.fill()
  ctx.restore()

  ctx.save()
  roundedBox(ctx, x, y, width, height, radius)
  ctx.clip()
  if (game.cover) {
    drawCropped(ctx, game.cover, x, y, width, height)
  } else {
    const text = fitText(ctx, game.title || 'Untitled game', {
      width: width - 32, height: height - 32, weight: 700, sizes: [36, 30, 24], lineHeight: 1.2, color: WHITE,
    })
    ctx.textAlign = 'center'
    drawLines(ctx, text, x + width / 2, y + (height - text.lines.length * text.step) / 2)
  }
  ctx.restore()
}

// Makes the covers as big as the box allows
function drawCoverGrid(ctx, games, { y, height }) {
  let best = { width: 0 }
  for (let columns = 1; columns <= games.length; columns++) {
    const rows = Math.ceil(games.length / columns)
    const width = Math.min(
      (INNER_WIDTH - GAP * (columns - 1)) / columns,
      (height - GAP * (rows - 1)) / rows / COVER_RATIO
    )
    if (width > best.width) best = { width, columns, rows }
  }

  const { width, columns, rows } = best
  const coverHeight = width * COVER_RATIO
  const top = y + (height - rows * coverHeight - (rows - 1) * GAP) / 2
  games.forEach((game, i) => {
    const row = Math.floor(i / columns)
    const inRow = Math.min(columns, games.length - row * columns)
    const left = CENTER - (inRow * width + (inRow - 1) * GAP) / 2
    drawCover(ctx, game, left + (i % columns) * (width + GAP), top + row * (coverHeight + GAP), width, coverHeight)
  })
}

function drawGenreGraph(ctx, genres, top) {
  const max = Math.max(...genres.map(genre => genre.count))
  const angles = genres.map((_, i) => (i / genres.length) * 2 * Math.PI - Math.PI / 2)
  // Shapes with fewer sides need a bigger radius to be as tall
  const graphRadius = GRAPH_HEIGHT / (1 + Math.max(...angles.map(Math.sin)))
  const centerY = top + graphRadius
  const point = (i, radius) => ({
    x: CENTER + radius * Math.cos(angles[i]),
    y: centerY + radius * Math.sin(angles[i]),
  })
  const trace = radiusOf => {
    ctx.beginPath()
    genres.forEach((genre, i) => {
      const { x, y } = point(i, radiusOf(genre))
      ctx.lineTo(x, y)
    })
    ctx.closePath()
  }

  trace(genre => (genre.count / max) * graphRadius)
  ctx.fillStyle = PURPLE
  ctx.fill()

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.lineWidth = 2
  for (let ring = 1; ring <= GRAPH_RINGS; ring++) {
    trace(() => (graphRadius * ring) / GRAPH_RINGS)
    ctx.stroke()
  }

  const step = 32
  setFont(ctx, 800, 28, WHITE)
  genres.forEach((genre, i) => {
    const end = point(i, graphRadius + 12)
    ctx.beginPath()
    ctx.moveTo(CENTER, centerY)
    ctx.lineTo(end.x, end.y)
    ctx.stroke()

    const { x, y } = point(i, graphRadius + 34)
    const side = Math.round(x - CENTER)
    const lines = labelLines(genre.name)
    const extra = (lines.length - 1) * step
    const shift = y < centerY - graphRadius ? extra : y > centerY + graphRadius ? 0 : extra / 2
    ctx.textAlign = side === 0 ? 'center' : side > 0 ? 'left' : 'right'
    lines.forEach((line, j) => ctx.fillText(line, x, y + 10 - shift + j * step))
  })
  ctx.textAlign = 'left'
}

function drawStats(ctx, stats, y) {
  const width = (INNER_WIDTH - GAP * (stats.length - 1)) / stats.length
  ctx.save()
  ctx.textAlign = 'center'
  stats.forEach(([label, value], i) => {
    const x = MARGIN + i * (width + GAP)
    roundedBox(ctx, x, y, width, 124, 20)
    ctx.fillStyle = 'rgba(36, 22, 54, 0.85)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(182, 142, 218, 0.3)'
    ctx.lineWidth = 2
    ctx.stroke()
    setFont(ctx, 800, 52, WHITE)
    ctx.fillText(value, x + width / 2, y + 64)
    setFont(ctx, 600, 26, GRAY)
    ctx.fillText(label, x + width / 2, y + 102)
  })
  ctx.restore()
}

function getStats(catalog, reviews) {
  const count = (number, one, many) => [number === 1 ? one : many, number.toLocaleString('en-US')]
  const ratings = getTopRated(reviews).map(game => game.rating)
  const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
  const hours = catalog.reduce((sum, entry) => sum + (entry.play_hours || 0), 0)
  return [
    catalog.length > 0 && count(catalog.length, 'game', 'games'),
    hours > 0 && count(Math.round(hours), 'hour', 'hours'),
    reviews.length > 0 && count(reviews.length, 'review', 'reviews'),
    ratings.length > 0 && ['average rating', average.toFixed(1)],
  ].filter(Boolean)
}

export async function drawProfileCard({ user, catalog, reviews }) {
  const name = user.display_name || user.username
  const played = rankGames(catalog, reviews)
  const [genres, logo, avatar] = await Promise.all([
    getUserGenres(user.id).then(spread).catch(() => []),
    loadImage(heroImg),
    loadImage(user.avatar_url),
    loadFont(name),
  ])
  const hasGraph = genres.length >= MIN_GENRES
  const games = await withCovers((played.length > 0 ? played : catalog).slice(0, hasGraph ? 5 : 8))

  const ctx = createCard()
  drawBackground(ctx)
  drawFrame(ctx, logo)

  const textX = MARGIN + 190
  drawAvatar(ctx, avatar, user, MARGIN, 208, 156)
  setFont(ctx, 800, 64, WHITE)
  ctx.fillText(shorten(ctx, name, INNER_WIDTH - 190), textX, 286)
  setFont(ctx, 600, 34, PURPLE)
  ctx.fillText(shorten(ctx, `@${user.username}`, INNER_WIDTH - 190), textX, 336)

  drawStats(ctx, getStats(catalog, reviews), 410)
  if (hasGraph) {
    drawCoverGrid(ctx, games, { y: 582, height: 228 })
    drawGenreGraph(ctx, genres, 922)
  } else {
    drawCoverGrid(ctx, games, { y: 584, height: 624 })
  }
  return ctx.canvas
}

export async function drawTopRatedCard({ user, reviews }) {
  const name = user.display_name || user.username
  const top = getTopRated(reviews).slice(0, 5)
  const [games, logo] = await Promise.all([
    withCovers(top),
    loadImage(heroImg),
    loadFont(name + top.map(game => game.title).join('')),
  ])

  const ctx = createCard()
  drawBackground(ctx)
  drawFrame(ctx, logo)

  setFont(ctx, 600, 34, PURPLE)
  ctx.fillText(shorten(ctx, `${name}'s`, INNER_WIDTH), MARGIN, 220)
  setFont(ctx, 900, 68, WHITE)
  ctx.fillText(games.length > 1 ? 'Top rated games' : 'Top rated game', MARGIN, 288)

  const listStep = 52
  const listTop = FOOTER_TOP - 34 - games.length * listStep
  const coversTop = 326
  const coversHeight = listTop - 30 - coversTop
  if (games.length === 5) {
    // The best game is as tall as two rows
    const smallHeight = (coversHeight - GAP) / 2
    const small = smallHeight / COVER_RATIO
    const big = coversHeight / COVER_RATIO
    const left = CENTER - (big + small * 2 + GAP * 2) / 2
    drawCover(ctx, games[0], left, coversTop, big, coversHeight)
    games.slice(1).forEach((game, i) => {
      const x = left + big + GAP + (i % 2) * (small + GAP)
      drawCover(ctx, game, x, coversTop + Math.floor(i / 2) * (smallHeight + GAP), small, smallHeight)
    })
  } else {
    drawCoverGrid(ctx, games, { y: coversTop, height: coversHeight })
  }

  games.forEach((game, i) => {
    const y = listTop + i * listStep + 34
    setFont(ctx, 800, 32, PURPLE)
    ctx.fillText(i + 1, MARGIN, y)
    setFont(ctx, 700, 32, WHITE)
    ctx.fillText(shorten(ctx, game.title || 'Untitled game', INNER_WIDTH - 170), MARGIN + 44, y)
    ctx.textAlign = 'right'
    ctx.fillText(`${game.rating}/10`, CARD_WIDTH - MARGIN, y)
    ctx.textAlign = 'left'
  })
  return ctx.canvas
}

// Draws the rating in the middle of the given spot
function drawRating(ctx, rating, x, y) {
  ctx.textAlign = 'left'
  setFont(ctx, 900, 130, WHITE)
  const width = ctx.measureText(rating).width
  ctx.fillText(rating, x, y)
  setFont(ctx, 700, 52, PURPLE)
  ctx.fillText('/10', x + width + 8, y)
}

function ratingWidth(ctx, rating) {
  setFont(ctx, 900, 130, WHITE)
  const width = ctx.measureText(rating).width
  setFont(ctx, 700, 52, PURPLE)
  return width + 8 + ctx.measureText('/10').width
}

export async function drawReviewCard({ user, review }) {
  const name = user.display_name || user.username
  const title = review.title || 'Untitled game'
  const body = review.body?.trim()
  const [cover, avatar, logo] = await Promise.all([
    loadImage(review.cover_url),
    loadImage(user.avatar_url),
    loadImage(heroImg),
    loadFont(name + title + (body || '')),
  ])
  const game = { title, cover }

  const ctx = createCard()
  drawBackground(ctx)
  if (cover) drawBlurredCover(ctx, cover)
  drawFrame(ctx, logo)

  const authorTop = FOOTER_TOP - 116
  drawAvatar(ctx, avatar, user, MARGIN, authorTop, 76)
  setFont(ctx, 700, 34, WHITE)
  ctx.fillText(shorten(ctx, `Reviewed by ${name}`, INNER_WIDTH - 100), MARGIN + 100, authorTop + 50)

  if (body) {
    const coverWidth = 330
    const coverHeight = coverWidth * COVER_RATIO
    const top = 200
    const textX = MARGIN + coverWidth + 44
    drawCover(ctx, game, MARGIN, top, coverWidth, coverHeight)
    const heading = fitText(ctx, title, {
      width: CARD_WIDTH - MARGIN - textX, height: 260, weight: 800, sizes: [68, 58, 48, 40], lineHeight: 1.12, color: WHITE,
    })
    const block = heading.lines.length * heading.step + (review.rating ? 130 : 0)
    const headingBottom = drawLines(ctx, heading, textX, top + (coverHeight - block) / 2)
    if (review.rating) drawRating(ctx, review.rating, textX, headingBottom + 116)

    const quoteTop = top + coverHeight + 48
    const height = authorTop - 40 - quoteTop
    const quote = fitText(ctx, body, {
      width: INNER_WIDTH - 40, height, weight: 600, sizes: [60, 52, 44, 38, 33], lineHeight: 1.35, color: '#f4f4f5',
    })
    const quoteHeight = quote.lines.length * quote.step
    const y = quoteTop + (height - quoteHeight) / 2
    drawLines(ctx, quote, MARGIN + 40, y)
    roundedBox(ctx, MARGIN, y, 8, quoteHeight, 4)
    ctx.fillStyle = PURPLE
    ctx.fill()
    return ctx.canvas
  }

  const coverWidth = 390
  drawCover(ctx, game, CENTER - coverWidth / 2, 206, coverWidth, coverWidth * COVER_RATIO)
  const heading = fitText(ctx, title, {
    width: INNER_WIDTH, height: 140, weight: 800, sizes: [68, 58, 48, 40], lineHeight: 1.15, color: WHITE,
  })
  ctx.textAlign = 'center'
  const bottom = drawLines(ctx, heading, CENTER, 772)
  ctx.textAlign = 'left'
  if (review.rating) drawRating(ctx, review.rating, CENTER - ratingWidth(ctx, review.rating) / 2, bottom + 118)
  return ctx.canvas
}
