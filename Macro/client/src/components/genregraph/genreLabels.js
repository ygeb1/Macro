// Spreads the biggest genres around the graph
export function spread(genres) {
  const half = Math.ceil(genres.length / 2)
  return genres.slice(0, half).flatMap((genre, i) => [genre, genres[i + half]]).filter(Boolean)
}

// Shortens and wraps long genre names
export function labelLines(name) {
  const words = name.replace(/\s*[(/].*$/, '').split(' ')
  const lines = ['']
  for (const word of words) {
    const joined = `${lines.at(-1)} ${word}`.trim()
    if (lines.at(-1) && joined.length > 12) lines.push(word)
    else lines[lines.length - 1] = joined
  }
  return lines
}
