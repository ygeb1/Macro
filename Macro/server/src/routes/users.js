import express from "express";
import sql from "mssql";
import { gamesContainer, getPool, requireAuth } from "../index.js";
import { logActivity } from "./feed.js";


const router = express.Router();
const TOP_GENRES = 6; // points on the profile genre graph

// POST /users/register
router.post("/register", requireAuth, async (req, res) => {
  const username = req.body.username?.trim();
  const displayName = req.body.displayName?.trim();
  if (!username || !displayName) {
    return res.status(400).json({ error: "Username and display name are required" });
  }
  const defaultAvatarNum = Math.floor(Math.random() * 5) + 1;
  const defaultAvatarUrl = `/assets/default${defaultAvatarNum}.png`;
  try {
    const pool = await getPool();
    await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("username", sql.NVarChar, username)
      .input("displayName", sql.NVarChar, displayName)
      .input("avatarUrl", sql.NVarChar, defaultAvatarUrl)
      .query(`
        INSERT INTO users (firebase_uid, username, display_name, avatar_url)
        VALUES (@firebaseUid, @username, @displayName, @avatarUrl)
      `);
    res.status(201).json({ message: "User created" });
  } catch (err) {
    if (err.message.includes("UNIQUE KEY constraint")) {
    return res.status(409).json({ error: "Username already taken" });
    }
    console.error("Full SQL error:", err);
    res.status(500).json({ error: err.message });
    }
}); //

// GET /users/me
router.get("/me", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query(`
        SELECT id, username, display_name, avatar_url, bio, status, created_at
        FROM users WHERE firebase_uid = @firebaseUid
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "User not found" });
    res.json(result.recordset[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /users/me
router.patch("/me", requireAuth, async (req, res) => {
  const { displayName, bio, avatarUrl, status } = req.body;
  try {
    const pool = await getPool();
    await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("displayName", sql.NVarChar, displayName)
      .input("bio", sql.NVarChar, bio)
      .input("avatarUrl", sql.NVarChar, avatarUrl)
      .input("status", sql.NVarChar, status)
      .query(`
        UPDATE users
        SET display_name = @displayName,
            bio = @bio,
            avatar_url = @avatarUrl,
            status = @status
        WHERE firebase_uid = @firebaseUid
      `);
    res.json({ message: "Profile updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id
router.get("/:id", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT id, username, display_name, avatar_url, bio, status, created_at
        FROM users WHERE id = @id
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "User not found" });
    res.json(result.recordset[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id/reviews
router.get("/:id/reviews", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT r.*, u.username, u.display_name, u.avatar_url
        FROM reviews r
        JOIN users u ON r.user_id = u.id
        WHERE r.user_id = @userId
        ORDER BY r.created_at DESC
      `);
    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id/catalog
router.get("/:id/catalog", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT * FROM catalog_entries
        WHERE user_id = @userId
        ORDER BY added_at DESC
      `);
    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id/genres
// The user's most played genres by number of games
router.get("/:id/genres", async (req, res) => {
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("userId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT DISTINCT igdb_id FROM catalog_entries
        WHERE user_id = @userId AND status <> 'want_to_play'
      `);
    if (recordset.length === 0) return res.json([]);

    const { resources: games } = await gamesContainer.items
      .query({
        query: `SELECT c.genres FROM c WHERE c.igdb_id IN (${recordset.map((_, i) => `@id${i}`).join(",")})`,
        parameters: recordset.map((row, i) => ({ name: `@id${i}`, value: row.igdb_id })),
      })
      .fetchAll();

    const counts = new Map();
    for (const game of games) {
      for (const { name } of game.genres || []) {
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    }

    res.json(
      [...counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, TOP_GENRES)
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /users/me/catalog
router.post("/me/catalog", requireAuth, async (req, res) => {
  const { igdbId, status, playHours, title, coverUrl } = req.body;
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    // check if already in catalog
    const existing = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, igdbId)
      .query(`
        SELECT id, status FROM catalog_entries
        WHERE user_id = @userId AND igdb_id = @igdbId
      `);

    if (existing.recordset.length > 0) {
      // update status instead of inserting duplicate
      await pool.request()
        .input("userId", sql.UniqueIdentifier, userId)
        .input("igdbId", sql.NVarChar, igdbId)
        .input("status", sql.NVarChar, status)
        .query(`
          UPDATE catalog_entries
          SET status = @status
          WHERE user_id = @userId AND igdb_id = @igdbId
        `);
      return res.json({ message: "Catalog entry updated", updated: true });
    }

    // fetch game tags from cosmos
    let gameGenres = null, gamePlatforms = null, gameThemes = null;
    try {
      const { resource: gameDoc } = await gamesContainer
        .item(igdbId, igdbId)
        .read();
      if (gameDoc) {
        gameGenres = gameDoc.genres?.map(g => g.id).join(',') || null;
        gamePlatforms = gameDoc.platforms?.map(p => p.id).join(',') || null;
        gameThemes = gameDoc.themes?.map(t => t.id).join(',') || null;
      }
    } catch {}

    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, igdbId)
      .input("status", sql.NVarChar, status)
      .input("playHours", sql.Int, playHours || 0)
      .input("title", sql.NVarChar, title || null)
      .input("coverUrl", sql.NVarChar, coverUrl || null)
      .query(`
        INSERT INTO catalog_entries (user_id, igdb_id, status, play_hours, title, cover_url)
        VALUES (@userId, @igdbId, @status, @playHours, @title, @coverUrl)
      `);

    await logActivity(pool, {
      userId,
      type: 'catalog_add',
      igdbId,
      gameGenres,
      gamePlatforms,
      gameThemes,
      gameTitle: title || null,
      gameCoverUrl: coverUrl || null,
    });

    res.status(201).json({ message: "Game added to catalog", updated: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


router.delete("/me/catalog/:gameId", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, req.params.gameId)
      .query(`
        DELETE FROM catalog_entries
        WHERE user_id = @userId AND igdb_id = @igdbId
      `);
    res.json({ message: "Removed from catalog" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


export default router;