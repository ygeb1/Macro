import { igdbQuery } from "./igdb.js";
import { getCatalogPage, saveGames, NOT_EROTIC } from "./catalog.js";

const DAY_SECONDS = 24 * 60 * 60;
const OVERLAP_SECONDS = DAY_SECONDS; // re-check the last day in case a run was cut short
const NEW_GAME_SECONDS = 90 * DAY_SECONDS; // new games gain covers and dates over time

const PAGE_SIZE = 500;
const PAGE_DELAY_MS = 300; // stays under IGDB's rate limit
const MAX_RU_PER_SECOND = 500; // leaves room for the app's own requests

const START_DELAY_MS = 5 * 60 * 1000;
const UPDATE_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// When the newest change in the catalog was made on IGDB
async function getLastChange(container) {
  const { resources } = await container.items
    .query("SELECT VALUE MAX(c.igdb_updated_at) FROM c")
    .fetchAll();
  const lastChange = Date.parse(resources[0]) / 1000;
  if (!lastChange) throw new Error("The catalog is empty");
  return Math.floor(lastChange);
}

// List the new, rated and hyped games changed since a time, oldest change first
async function getChangedGames(since) {
  const newSince = Math.min(since, Math.floor(Date.now() / 1000) - NEW_GAME_SECONDS);
  const games = [];
  let lastId = 0;
  let page;
  do {
    page = await igdbQuery("games", `
      fields updated_at;
      where id > ${lastId} & updated_at >= ${since} & ${NOT_EROTIC}
        & (created_at >= ${newSince} | total_rating_count >= 1 | hypes >= 1);
      sort id asc;
      limit ${PAGE_SIZE};`);
    games.push(...page);
    lastId = page.at(-1)?.id;
    await sleep(PAGE_DELAY_MS);
  } while (page.length === PAGE_SIZE);
  return games.sort((a, b) => a.updated_at - b.updated_at);
}

// Leave out games the catalog already has the latest version of
async function getOutdatedIds(container, games) {
  const { resources } = await container.items
    .query({
      query: `SELECT c.id, c.igdb_updated_at FROM c WHERE c.igdb_id IN (${games.map((_, i) => `@id${i}`).join(",")})`,
      parameters: games.map((game, i) => ({ name: `@id${i}`, value: String(game.id) })),
    })
    .fetchAll();
  const savedAt = new Map(resources.map(game => [game.id, Date.parse(game.igdb_updated_at) / 1000]));
  return games
    .filter(game => !(savedAt.get(String(game.id)) >= game.updated_at))
    .map(game => game.id);
}

// Save every game that changed on IGDB since the last update
export async function updateCatalog(container) {
  const since = (await getLastChange(container)) - OVERLAP_SECONDS;
  const changed = await getChangedGames(since);
  const total = { added: 0, updated: 0, ru: 0 };

  for (let i = 0; i < changed.length; i += PAGE_SIZE) {
    const ids = await getOutdatedIds(container, changed.slice(i, i + PAGE_SIZE));
    if (ids.length === 0) continue;
    const games = await getCatalogPage(`id = (${ids.join(",")})`, 0);
    const saved = await saveGames(container, games, MAX_RU_PER_SECOND);
    total.added += saved.added;
    total.updated += saved.updated;
    total.ru += saved.ru;
  }
  return total;
}

async function runDaily(container) {
  let delay = UPDATE_MS;
  try {
    const { added, updated, ru } = await updateCatalog(container);
    console.log(`Catalog updated: ${added} added, ${updated} updated (${Math.round(ru)} RU)`);
  } catch (err) {
    console.error("Catalog update failed:", err.message);
    delay = RETRY_MS;
  }
  setTimeout(() => runDaily(container), delay);
}

// Update the catalog every day, only where UPDATE_CATALOG is on
export function keepCatalogFresh(container) {
  if (process.env.UPDATE_CATALOG !== "true") return;
  setTimeout(() => runDaily(container), START_DELAY_MS);
}
