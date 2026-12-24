import express from "express";
import sql from "mssql";
import { getPool, requireAuth, optionalAuth } from "../index.js";
import { canSee, requireVisible } from "../privacy.js";
import { updatePlaylistActivity } from "./feed.js";

const router = express.Router();

// GET /playlists/:id
// Only the owner can see private playlists
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const playlist = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT p.*, u.username, u.display_name, u.avatar_url,
          (SELECT COUNT(*) FROM playlist_games WHERE playlist_id = p.id) as game_count,
          (SELECT COUNT(*) FROM likes WHERE playlist_id = p.id) as like_count,
          CAST(CASE WHEN EXISTS (
            SELECT 1 FROM likes l
            JOIN users me ON l.user_id = me.id
            WHERE l.playlist_id = p.id AND me.firebase_uid = @firebaseUid
          ) THEN 1 ELSE 0 END AS BIT) as liked_by_me
        FROM playlists p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = @id
        AND (u.firebase_uid = @firebaseUid OR (p.visibility = 'public' AND ${canSee("u")}))
      `);

    if (!playlist.recordset[0]) {
      return res.status(404).json({ error: "Playlist not found" });
    }

    const games = await pool.request()
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT id, igdb_id, position, added_at, title, cover_url
        FROM playlist_games
        WHERE playlist_id = @playlistId
        ORDER BY position ASC, added_at ASC
      `);

    res.json({
      ...playlist.recordset[0],
      games: games.recordset,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /playlists/user/:id — get all playlists for a user
// has_game says whether a playlist already has the game in ?igdbId
router.get("/user/:id", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .input("igdbId", sql.NVarChar, req.query.igdbId ?? null)
      .query(`
        SELECT
          p.*,
          CAST(CASE WHEN EXISTS (
            SELECT 1 FROM playlist_games WHERE playlist_id = p.id AND igdb_id = @igdbId
          ) THEN 1 ELSE 0 END AS BIT) as has_game,
          u.username, u.display_name,
          (SELECT COUNT(*) FROM playlist_games WHERE playlist_id = p.id) as game_count,
          (SELECT COUNT(*) FROM likes WHERE playlist_id = p.id) as like_count,
          (
            SELECT TOP 4 cover_url
            FROM playlist_games
            WHERE playlist_id = p.id
            AND cover_url IS NOT NULL
            ORDER BY position ASC, added_at ASC
            FOR JSON PATH
          ) as cover_previews
        FROM playlists p
        JOIN users u ON p.user_id = u.id
        WHERE p.user_id = @userId
        AND (u.firebase_uid = @firebaseUid OR (p.visibility = 'public' AND ${canSee("u")}))
        ORDER BY p.created_at DESC
      `);

    const playlists = result.recordset.map(p => ({
      ...p,
      cover_previews: p.cover_previews ? JSON.parse(p.cover_previews).map(c => c.cover_url) : [],
    }));

    res.json(playlists);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /playlists
router.post("/", requireAuth, async (req, res) => {
  const { description, visibility } = req.body;
  const title = req.body.title?.trim();
  if (!title) return res.status(400).json({ error: "A playlist needs a name" });
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const { recordset } = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("title", sql.NVarChar, title)
      .input("description", sql.NVarChar, description || null)
      .input("visibility", sql.NVarChar, visibility || "public")
      .query(`
        INSERT INTO playlists (user_id, title, description, visibility)
        OUTPUT INSERTED.id
        VALUES (@userId, @title, @description, @visibility)
      `);
    res.status(201).json({ id: recordset[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /playlists/:id
router.patch("/:id", requireAuth, async (req, res) => {
  const { title, description, visibility } = req.body;
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("title", sql.NVarChar, title)
      .input("description", sql.NVarChar, description || null)
      .input("visibility", sql.NVarChar, visibility || "public")
      .query(`
        UPDATE playlists
        SET title = @title, description = @description, visibility = @visibility
        WHERE id = @id AND user_id = @userId
      `);
    res.json({ message: "Playlist updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /playlists/:id
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        -- A playlist can't be deleted while it has likes or games
        DELETE l FROM likes l
        JOIN playlists p ON l.playlist_id = p.id
        WHERE p.id = @id AND p.user_id = @userId;
        DELETE pg FROM playlist_games pg
        JOIN playlists p ON pg.playlist_id = p.id
        WHERE p.id = @id AND p.user_id = @userId;
        DELETE FROM activity_log WHERE playlist_id = @id AND user_id = @userId;
        DELETE FROM playlists WHERE id = @id AND user_id = @userId;
        COMMIT;
      `);
    res.json({ message: "Playlist deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /playlists/:id/order
// Takes the ids of the playlist's games in their new order
router.patch("/:id/order", requireAuth, async (req, res) => {
  const { gameIds } = req.body;
  if (!Array.isArray(gameIds)) return res.status(400).json({ error: "gameIds must be a list" });
  try {
    const pool = await getPool();
    const playlist = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query(`
        SELECT p.id FROM playlists p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = @id AND u.firebase_uid = @firebaseUid
      `);
    if (!playlist.recordset[0]) return res.status(403).json({ error: "Not your playlist" });
    await pool.request()
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .input("gameIds", sql.NVarChar, JSON.stringify(gameIds))
      .query(`
        UPDATE pg
        SET position = CAST(new_order.[key] AS INT) + 1
        FROM playlist_games pg
        JOIN OPENJSON(@gameIds) new_order ON pg.id = TRY_CAST(new_order.value AS UNIQUEIDENTIFIER)
        WHERE pg.playlist_id = @playlistId
      `);
    res.json({ message: "Order saved" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /playlists/:id/games
// New games go at the end
router.post("/:id/games", requireAuth, async (req, res) => {
  const { igdbId, title, coverUrl } = req.body;
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const playlist = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM playlists WHERE id = @id AND user_id = @userId");

    if (!playlist.recordset[0]) {
      return res.status(403).json({ error: "Not your playlist" });
    }

    const added = await pool.request()
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .input("igdbId", sql.NVarChar, igdbId)
      .input("title", sql.NVarChar, title || null)
      .input("coverUrl", sql.NVarChar, coverUrl || null)
      .query(`
        INSERT INTO playlist_games (playlist_id, igdb_id, position, title, cover_url)
        OUTPUT INSERTED.*
        SELECT @playlistId, @igdbId, COALESCE(MAX(position), 0) + 1, @title, @coverUrl
        FROM playlist_games WITH (UPDLOCK, HOLDLOCK)
        WHERE playlist_id = @playlistId
        HAVING COUNT(CASE WHEN igdb_id = @igdbId THEN 1 END) = 0
      `);
    if (added.rowsAffected[0] === 0) {
      return res.status(409).json({ error: "This game is already in the playlist" });
    }

    await updatePlaylistActivity(pool, req.params.id, { gameAdded: true });
    res.status(201).json(added.recordset[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /playlists/:id/games/:gameId
router.delete("/:id/games/:gameId", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const playlist = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM playlists WHERE id = @id AND user_id = @userId");
    if (!playlist.recordset[0]) return res.status(403).json({ error: "Not your playlist" });
    await pool.request()
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .input("gameId", sql.UniqueIdentifier, req.params.gameId)
      .query(`
        DELETE FROM playlist_games
        WHERE playlist_id = @playlistId AND id = @gameId
      `);
    await updatePlaylistActivity(pool, req.params.id, { gameAdded: false });
    res.json({ message: "Game removed from playlist" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /playlists/:id/like
router.post("/:id/like", requireAuth, requireVisible("playlist"), async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM likes WHERE user_id = @userId AND playlist_id = @playlistId)
        INSERT INTO likes (user_id, playlist_id)
        VALUES (@userId, @playlistId)
      `);
    res.status(201).json({ message: "Playlist liked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /playlists/:id/like
router.delete("/:id/like", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("playlistId", sql.UniqueIdentifier, req.params.id)
      .query(`
        DELETE FROM likes
        WHERE playlist_id = @playlistId
        AND user_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
      `);
    res.json({ message: "Playlist unliked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;