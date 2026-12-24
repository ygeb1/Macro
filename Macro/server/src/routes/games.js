import express from "express";
import sql from "mssql";
import { gamesContainer, getPool, optionalAuth } from "../index.js";
import { canSee } from "../privacy.js";
import { igdbQuery } from "../igdb.js";
import { findGameIds, findNicknameIds } from "../gameSearch.js";

const router = express.Router();
const SEARCH_FIELDS = `c.id, c.igdb_id, c.title, c.cover_url, c.rating,
              c.total_rating, c.release_date, c.genres, c.platforms`;

// Helper: catalog games with these ids, in the same order
async function getGamesByIds(allIds, limit) {
  // some IGDB games aren't in the catalog
  const ids = allIds.slice(0, limit * 3);
  if (ids.length === 0) return [];
  const { resources } = await gamesContainer.items
    .query({
      query: `SELECT ${SEARCH_FIELDS} FROM c
              WHERE c.igdb_id IN (${ids.map((_, i) => `@id${i}`).join(",")})`,
      parameters: ids.map((id, i) => ({ name: `@id${i}`, value: id })),
    })
    .fetchAll();
  return resources
    .sort((a, b) => ids.indexOf(a.igdb_id) - ids.indexOf(b.igdb_id))
    .slice(0, limit);
}

// Helper: catalog games matching a title filter, most rated first
async function searchCatalog(where, search, limit) {
  const { resources } = await gamesContainer.items
    .query({
      query: `SELECT ${SEARCH_FIELDS}
              FROM c 
              WHERE ${where}
              ORDER BY c.total_rating_count DESC
              OFFSET 0 LIMIT @limit`,
      parameters: [
        { name: "@search", value: search },
        { name: "@limit", value: limit },
      ],
    })
    .fetchAll();
  return resources;
}

// GET /games?search=zelda
// Exact title matches come first
// Searches the catalog directly when IGDB fails or finds nothing
router.get("/", async (req, res) => {
  const search = req.query.search || ""
  const limit = parseInt(req.query.limit) || 20
  try {
    const ids = await findGameIds(search).catch(err => {
      console.error("IGDB search failed:", err.message);
      return [];
    });
    const games = await getGamesByIds(ids, limit);
    if (games.length > 0) return res.json(games);

    const [exact, nicknamed, partial] = await Promise.all([
      searchCatalog("STRINGEQUALS(c.title, @search, true)", search, limit),
      getGamesByIds(findNicknameIds(search), limit),
      searchCatalog("CONTAINS(LOWER(c.title), LOWER(@search))", search, limit),
    ]);
    const byId = new Map([...exact, ...nicknamed, ...partial].map(g => [g.id, g]));
    res.json([...byId.values()].slice(0, limit));
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /games/anticipated
router.get("/anticipated", async (req, res) => {
  const now = Math.floor(Date.now() / 1000);
  try {
    const data = await igdbQuery(
      "games",
      `fields name, cover.url, hypes, first_release_date, platforms.name, genres.name, summary;
       where hypes != null & first_release_date > ${now};
       sort hypes desc;
       limit 10;`
    );
    const mapped = data.map(game => ({
      id: String(game.id),
      title: game.name,
      cover_url: game.cover?.url
        ? `https:${game.cover.url.replace("t_thumb", "t_cover_big")}`
        : null,
      hypes: game.hypes,
      release_date: game.first_release_date,
      genres: game.genres?.map(g => ({ id: String(g.id), name: g.name })) || [],
      platforms: game.platforms?.map(p => ({ id: String(p.id), name: p.name })) || [],
      summary: game.summary || null,
    }));
    res.json(mapped);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /games/:id
router.get("/:id", async (req, res) => {
  try {
    const { resource } = await gamesContainer
      .item(req.params.id, req.params.id)
      .read();
    if (!resource) return res.status(404).json({ error: "Game not found" });
    res.json(resource);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /games/:id/reviews
// The rating counts every review, also the ones the viewer can't see
router.get("/:id/reviews", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("igdbId", sql.NVarChar, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT r.*, u.username, u.display_name, u.avatar_url,
          CAST(CASE WHEN EXISTS (
            SELECT 1 FROM likes l
            JOIN users me ON l.user_id = me.id
            WHERE l.review_id = r.id AND me.firebase_uid = @firebaseUid
          ) THEN 1 ELSE 0 END AS BIT) as liked_by_me
        FROM reviews r
        JOIN users u ON r.user_id = u.id
        WHERE r.igdb_id = @igdbId
        AND ${canSee("u")}
        ORDER BY r.created_at DESC
      `);
    const rating = await pool.request()
      .input("igdbId", sql.NVarChar, req.params.id)
      .query("SELECT AVG(CAST(rating AS FLOAT)) as average, COUNT(*) as total FROM reviews WHERE igdb_id = @igdbId");
    res.json({ reviews: result.recordset, ...rating.recordset[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;