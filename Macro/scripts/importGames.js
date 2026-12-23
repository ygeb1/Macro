import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { CosmosClient } from "@azure/cosmos";
import { getCatalogPage, saveGames } from "../server/src/catalog.js";

// Usage: node importGames.js [--after=<id>] [--limit=<games>]
dotenv.config({ path: fileURLToPath(new URL("../server/.env", import.meta.url)) });

// The first import missed games after this id
const FIRST_MISSING_ID = 376000;
const GAMES_TO_IMPORT = `id > ${FIRST_MISSING_ID} | total_rating_count >= 1 | hypes >= 1`;

const MAX_RU_PER_SECOND = 2000;
const PAGE_ATTEMPTS = 5;
const RETRY_DELAY_MS = 2000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function getOption(name, fallback) {
  const option = process.argv.find(arg => arg.startsWith(`--${name}=`));
  if (!option) return fallback;
  const value = Number(option.split("=")[1]);
  if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} must be a whole number`);
  return value;
}

async function getPage(afterId, limit) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await getCatalogPage(GAMES_TO_IMPORT, afterId, limit);
    } catch (err) {
      if (attempt === PAGE_ATTEMPTS) throw err;
      console.warn(`IGDB request failed, retrying (${err.message})`);
      await sleep(RETRY_DELAY_MS * attempt);
    }
  }
}

async function importGames() {
  let afterId = getOption("after", 0);
  const limit = getOption("limit", Infinity);
  const container = new CosmosClient({
    endpoint: process.env.COSMOS_ENDPOINT,
    key: process.env.COSMOS_KEY,
  }).database("gamedb").container("games");

  const total = { added: 0, updated: 0, ru: 0 };
  const count = () => total.added + total.updated;

  try {
    while (count() < limit) {
      const games = await getPage(afterId, limit - count());
      if (games.length === 0) break;
      const saved = await saveGames(container, games, MAX_RU_PER_SECOND);
      total.added += saved.added;
      total.updated += saved.updated;
      total.ru += saved.ru;
      afterId = Number(games.at(-1).id);
      console.log(`${count()} games saved, up to id ${afterId}`);
    }
  } catch (err) {
    console.error(`Stopped: ${err.message}\nContinue with --after=${afterId}`);
    process.exitCode = 1;
  }

  console.log(`Added ${total.added} and updated ${total.updated} games (${Math.round(total.ru)} RU)`);
}

await importGames();
