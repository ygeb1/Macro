import { igdbQuery } from "./igdb.js";

const MAX_MATCHES = 500;
const MAX_EXACT_FIRST = 5; // exact titles listed above popular games
const SHORT_SEARCH = 4; 
const TIMEOUT_MS = 3000;

const PAGE_SIZE = 500;
const PAGE_DELAY_MS = 250; // stays under IGDB's rate limit
const REFRESH_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;

let nicknames = []; // { id, name, total_rating_count, names }

// Lowercase words without accents or punctuation
function toWords(text) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(word => word && word !== "and");
}

// IGDB slugs have no accents
function slugFilter(search) {
  const words = toWords(search.replace(/['’.]/g, " "))
    .filter(word => word.length > 1 || /\d/.test(word))
    .map(word => (word.length > 3 ? word.replace(/s$/, "") : word));
  return [...new Set(words)].map(word => `slug ~ *"${word}"*`).join(" & ");
}

// Short searches only match whole words
function hasPhrase(text, phrase) {
  if (phrase.length > SHORT_SEARCH) return text.includes(phrase);
  return ` ${text} `.includes(` ${phrase} `);
}

// Load the nicknames of every rated or anticipated game
async function loadNicknames() {
  const games = [];
  let lastId = 0;
  let page;
  do {
    page = await igdbQuery("games", `
      fields name, total_rating_count, alternative_names.name;
      where alternative_names != null & id > ${lastId}
        & (total_rating_count >= 3 | hypes >= 5);
      sort id asc;
      limit ${PAGE_SIZE};`);
    for (const { id, name, total_rating_count, alternative_names } of page) {
      const names = alternative_names.map(alt => toWords(alt.name || "").join(" "));
      games.push({ id, name, total_rating_count, names });
      lastId = id;
    }
    await new Promise(resolve => setTimeout(resolve, PAGE_DELAY_MS));
  } while (page.length === PAGE_SIZE);
  nicknames = games;
}

// Load nicknames now and refresh them daily
export async function keepNicknamesFresh() {
  let delay = REFRESH_MS;
  try {
    await loadNicknames();
    console.log(`Loaded nicknames for ${nicknames.length} games`);
  } catch (err) {
    console.error("Loading nicknames failed:", err.message);
    delay = RETRY_MS;
  }
  setTimeout(keepNicknamesFresh, delay);
}

// Nicknames like "GTA V" match "gta"
function findByNickname(phrase) {
  if (!phrase) return [];
  return nicknames
    .filter(game => game.names.some(name => `${name} `.startsWith(`${phrase} `)))
    .sort(byRatingCount);
}

function byRatingCount(a, b) {
  return (b.total_rating_count || 0) - (a.total_rating_count || 0);
}

// Ids of the games with a matching nickname, most rated first
export function findNicknameIds(search) {
  return findByNickname(toWords(search).join(" ")).map(game => String(game.id));
}

// Ids of the IGDB games matching a search, best matches first
export async function findGameIds(search) {
  const slugs = slugFilter(search);
  if (!slugs) return [];
  const name = search.trim().replace(/["\\]/g, "");

  const titleMatches = await Promise.race([
    igdbQuery("games", `
      fields name, total_rating_count;
      where (${slugs}) | name ~ *"${name}"*;
      sort total_rating_count desc;
      limit ${MAX_MATCHES};`),
    new Promise((_, reject) => setTimeout(() => reject(new Error("IGDB search timed out")), TIMEOUT_MS)),
  ]);

  const phrase = toWords(search).join(" ");
  const nicknameMatches = findByNickname(phrase);
  const nicknameIds = new Set(nicknameMatches.map(game => game.id));
  const games = [
    ...titleMatches.filter(game => !nicknameIds.has(game.id)),
    ...nicknameMatches,
  ].sort(byRatingCount);

  const groups = { exact: [], words: [], prefix: [], other: [] };
  for (const game of games) {
    const title = toWords(game.name).join(" ");
    if (title === phrase && groups.exact.length < MAX_EXACT_FIRST) groups.exact.push(game);
    else if (hasPhrase(title, phrase) || nicknameIds.has(game.id)) groups.words.push(game);
    else if (` ${title}`.includes(` ${phrase}`)) groups.prefix.push(game);
    else groups.other.push(game);
  }
  return Object.values(groups).flat().map(game => String(game.id));
}
