import { igdbQuery } from "./igdb.js";

const PAGE_SIZE = 500;
const WRITES_AT_ONCE = 25;
export const NOT_EROTIC = "themes != (42)";

const WEBSITE_TYPES = {
  1: "official",
  13: "steam",
  16: "epic",
  17: "gog",
};

const GAME_FIELDS = `
  name, summary, storyline, game_status, game_type, first_release_date, updated_at,
  rating, rating_count, total_rating, total_rating_count,
  cover.url, screenshots.url,
  genres.name, themes.name, game_modes.name, platforms.name, keywords.name,
  involved_companies.developer, involved_companies.publisher, involved_companies.company.name,
  collection.name, collections.name, franchise.name, franchises.name,
  similar_games.name, similar_games.cover.url,
  websites.url, websites.type`;

function imageUrl(image, size) {
  return image?.url ? `https:${image.url.replace("t_thumb", size)}` : null;
}

function toTag(item) {
  return item ? { id: String(item.id), name: item.name } : null;
}

function toTags(items) {
  return items?.map(toTag) || [];
}

// One link per store
function toWebsites(websites = []) {
  return Object.entries(WEBSITE_TYPES).flatMap(([id, type]) => {
    const site = websites.find(w => w.type === Number(id));
    return site ? [{ type, url: site.url }] : [];
  });
}

// Turn an IGDB game into a catalog record
export function toCatalogGame(game) {
  const companies = game.involved_companies?.filter(c => c.company) || [];
  return {
    id: String(game.id),
    igdb_id: String(game.id),
    title: game.name,
    summary: game.summary || null,
    storyline: game.storyline || null,
    status: game.game_status ?? null,
    category: game.game_type ?? null,
    release_date: game.first_release_date || null,
    rating: game.rating || null,
    rating_count: game.rating_count || null,
    total_rating: game.total_rating || null,
    total_rating_count: game.total_rating_count || null,
    cover_url: imageUrl(game.cover, "t_cover_big"),
    screenshots: game.screenshots?.map(s => imageUrl(s, "t_screenshot_big")).filter(Boolean) || [],
    genres: toTags(game.genres),
    themes: toTags(game.themes),
    game_modes: toTags(game.game_modes),
    platforms: toTags(game.platforms),
    developers: toTags(companies.filter(c => c.developer).map(c => c.company)),
    publishers: toTags(companies.filter(c => c.publisher).map(c => c.company)),
    keywords: toTags(game.keywords),
    franchise: toTag(game.franchise || game.franchises?.[0]),
    collection: toTag(game.collection || game.collections?.[0]),
    similar_games: game.similar_games?.map(g => ({
      id: String(g.id),
      title: g.name,
      cover_url: imageUrl(g.cover, "t_cover_big"),
    })) || [],
    websites: toWebsites(game.websites),
    igdb_updated_at: new Date(game.updated_at * 1000).toISOString(),
  };
}

// Get one page of matching games in id order, without adult games
export async function getCatalogPage(filter, afterId, limit = PAGE_SIZE) {
  const games = await igdbQuery("games", `
    fields ${GAME_FIELDS};
    where id > ${afterId} & ${NOT_EROTIC} & (${filter});
    sort id asc;
    limit ${Math.min(limit, PAGE_SIZE)};`);
  return games.map(toCatalogGame);
}

// Add or replace games in the catalog, within a speed limit
export async function saveGames(container, games, maxRuPerSecond) {
  const total = { added: 0, updated: 0, ru: 0 };
  for (let i = 0; i < games.length; i += WRITES_AT_ONCE) {
    const startedAt = Date.now();
    const results = await Promise.all(
      games.slice(i, i + WRITES_AT_ONCE).map(game => container.items.upsert(game))
    );
    const added = results.filter(result => result.statusCode === 201).length;
    const ru = results.reduce((sum, result) => sum + result.requestCharge, 0);
    total.added += added;
    total.updated += results.length - added;
    total.ru += ru;
    const waitMs = (ru / maxRuPerSecond) * 1000 - (Date.now() - startedAt);
    await new Promise(resolve => setTimeout(resolve, Math.max(waitMs, 0)));
  }
  return total;
}
