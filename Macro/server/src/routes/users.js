import express from "express";
import sql from "mssql";
import { getAuth } from "firebase-admin/auth";
import { gamesContainer, getPool, optionalAuth, requireAuth } from "../index.js";
import { canSee, requireVisible } from "../privacy.js";
import { getGameActivityFields, logActivity } from "./feed.js";
import { guideContentContainer } from "./guides.js";
import { deleteAvatars } from "./upload.js";


const router = express.Router();
const TOP_GENRES = 6; // points on the profile genre graph
const MAX_USERNAME = 50; // size of the database column
const RECENT_LOGIN_SECONDS = 5 * 60;
const PEOPLE_LIMIT = 20; // people per search
const MAX_PLAY_HOURS = 100000;

// GET /users?search=name
// Names starting with the search come first
router.get("/", optionalAuth, async (req, res) => {
  const search = String(req.query.search || "").trim();
  if (!search) return res.json([]);
  // These characters have a special meaning in LIKE
  const pattern = search.replace(/[[%_]/g, "[$&]");
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("start", sql.NVarChar, `${pattern}%`)
      .input("anywhere", sql.NVarChar, `%${pattern}%`)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT TOP ${PEOPLE_LIMIT} u.id, u.username, u.display_name, u.avatar_url, u.is_private,
          CASE WHEN ${canSee("u")} THEN u.status END as status
        FROM users u
        WHERE firebase_uid NOT LIKE 'deleted:%'
        AND (
          username COLLATE Latin1_General_CI_AI LIKE @anywhere
          OR display_name COLLATE Latin1_General_CI_AI LIKE @anywhere
        )
        ORDER BY
          CASE WHEN username COLLATE Latin1_General_CI_AI LIKE @start
            OR display_name COLLATE Latin1_General_CI_AI LIKE @start THEN 0 ELSE 1 END,
          username
      `);
    res.json(recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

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
        SELECT id, username, display_name, avatar_url, bio, status, is_private, created_at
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

// PATCH /users/me/username
router.patch("/me/username", requireAuth, async (req, res) => {
  const username = req.body.username?.trim();
  if (!username || username.length > MAX_USERNAME) {
    return res.status(400).json({ error: `Username must be 1 to ${MAX_USERNAME} characters` });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("username", sql.NVarChar, username)
      .query("UPDATE users SET username = @username WHERE firebase_uid = @firebaseUid");
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "User not found" });
    res.json({ username });
  } catch (err) {
    if (err.message.includes("UNIQUE KEY constraint")) {
      return res.status(409).json({ error: "Username already taken" });
    }
    res.status(500).json({ error: err.message });
  }
});

// PATCH /users/me/privacy
router.patch("/me/privacy", requireAuth, async (req, res) => {
  const { isPrivate } = req.body;
  if (typeof isPrivate !== "boolean") {
    return res.status(400).json({ error: "isPrivate must be true or false" });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("isPrivate", sql.Bit, isPrivate)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        UPDATE users SET is_private = @isPrivate WHERE firebase_uid = @firebaseUid;
        -- Going public accepts everyone who was waiting
        IF @isPrivate = 0
        BEGIN
          DECLARE @me UNIQUEIDENTIFIER = (SELECT id FROM users WHERE firebase_uid = @firebaseUid);
          INSERT INTO user_follows (follower_id, following_id, created_at)
          SELECT fr.requester_id, fr.target_id, fr.created_at FROM follow_requests fr
          WHERE fr.target_id = @me
          AND NOT EXISTS (
            SELECT 1 FROM user_follows uf
            WHERE uf.follower_id = fr.requester_id AND uf.following_id = @me
          );
          DELETE FROM follow_requests WHERE target_id = @me;
        END
        COMMIT;
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "User not found" });
    res.json({ is_private: isPrivate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /users/me
// Reviews, replies, published guides and comments stay up as "Deleted user"
router.delete("/me", requireAuth, async (req, res) => {
  const { uid, auth_time } = req.user;
  if (Date.now() / 1000 - auth_time > RECENT_LOGIN_SECONDS) {
    return res.status(403).json({ error: "Confirm your password first" });
  }
  let transaction;
  try {
    const pool = await getPool();
    transaction = pool.transaction();
    await transaction.begin();

    const user = await transaction.request()
      .input("firebaseUid", sql.NVarChar, uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0]?.id;
    if (!userId) {
      await transaction.rollback();
      return res.status(404).json({ error: "User not found" });
    }

    const { recordset: deletedGuides } = await transaction.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        DELETE FROM activity_log WHERE user_id = @userId;
        DELETE FROM catalog_entries WHERE user_id = @userId;
        DELETE FROM tag_follows WHERE user_id = @userId;
        DELETE FROM user_follows WHERE follower_id = @userId OR following_id = @userId;
        DELETE FROM follow_requests WHERE requester_id = @userId OR target_id = @userId;

        DELETE FROM likes WHERE playlist_id IN (SELECT id FROM playlists WHERE user_id = @userId);
        DELETE FROM playlist_games WHERE playlist_id IN (SELECT id FROM playlists WHERE user_id = @userId);
        DELETE FROM playlists WHERE user_id = @userId;

        -- Drafts and private guides
        DELETE FROM guide_likes WHERE guide_id IN (SELECT id FROM guides WHERE author_id = @userId AND ISNULL(visibility, '') <> 'public');
        DELETE FROM guide_comments WHERE guide_id IN (SELECT id FROM guides WHERE author_id = @userId AND ISNULL(visibility, '') <> 'public');
        DELETE FROM guides OUTPUT DELETED.id WHERE author_id = @userId AND ISNULL(visibility, '') <> 'public';

        UPDATE users
        SET firebase_uid = CONCAT('deleted:', id),
            username = CONCAT('deleted-', id),
            display_name = 'Deleted user',
            avatar_url = NULL,
            bio = NULL,
            status = NULL
        WHERE id = @userId;
      `);

    // Undo everything if the login can't be deleted
    await deleteLogin(uid);
    await transaction.commit();

    const cleanup = await Promise.allSettled([
      deleteAvatars(uid),
      ...deletedGuides.map(({ id }) => guideContentContainer.item(id, id).delete()),
    ]);
    for (const { reason } of cleanup) {
      if (reason && reason.code !== 404) console.error("Account cleanup failed:", reason.message);
    }

    res.json({ message: "Account deleted" });
  } catch (err) {
    await transaction?.rollback().catch(() => {});
    console.error("Account deletion failed:", err.message);
    res.status(500).json({ error: err.message });
  }
});

async function deleteLogin(uid) {
  try {
    await getAuth().deleteUser(uid);
  } catch (err) {
    if (err.code !== "auth/user-not-found") throw err;
  }
}

// GET /users/:id
// can_see says whether the viewer can open the rest of the profile
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio, u.created_at, u.is_private,
          CASE WHEN ${canSee("u")} THEN u.status END as status,
          CAST(CASE WHEN ${canSee("u")} THEN 1 ELSE 0 END AS BIT) as can_see
        FROM users u WHERE u.id = @id AND firebase_uid NOT LIKE 'deleted:%'
      `);
    if (!result.recordset[0]) return res.status(404).json({ error: "User not found" });
    res.json(result.recordset[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: older reviews were saved without the game's title and cover
async function fillInGame(review) {
  if (review.title && review.cover_url) return review;
  const game = await getGameActivityFields(review.igdb_id);
  return {
    ...review,
    title: review.title || game.gameTitle,
    cover_url: review.cover_url || game.gameCoverUrl,
  };
}

// GET /users/:id/reviews
router.get("/:id/reviews", optionalAuth, requireVisible("user"), async (req, res) => {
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
    res.json(await Promise.all(result.recordset.map(fillInGame)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id/catalog
router.get("/:id/catalog", optionalAuth, requireVisible("user"), async (req, res) => {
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

// GET /users/:id/follows
router.get("/:id/follows", optionalAuth, requireVisible("user"), async (req, res) => {
  try {
    const pool = await getPool();
    // Lists the people on one side of the user's follows
    const list = (person, owner) => pool.request()
      .input("userId", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_private,
          CASE WHEN ${canSee("u")} THEN u.status END as status,
          CASE WHEN EXISTS (
            SELECT 1 FROM user_follows back
            WHERE back.${owner} = uf.${person} AND back.${person} = uf.${owner}
          ) THEN 1 ELSE 0 END as is_mutual
        FROM user_follows uf
        JOIN users u ON u.id = uf.${person}
        WHERE uf.${owner} = @userId
        ORDER BY u.username
      `);
    const [followers, following] = await Promise.all([
      list("follower_id", "following_id"),
      list("following_id", "follower_id"),
    ]);
    res.json({ followers: followers.recordset, following: following.recordset });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /users/:id/genres
// The user's most played genres by number of games
router.get("/:id/genres", optionalAuth, requireVisible("user"), async (req, res) => {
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


// PATCH /users/me/catalog/:gameId
router.patch("/me/catalog/:gameId", requireAuth, async (req, res) => {
  const { status, playHours } = req.body;
  if (!Number.isInteger(playHours) || playHours < 0 || playHours > MAX_PLAY_HOURS) {
    return res.status(400).json({ error: `Hours must be a whole number from 0 to ${MAX_PLAY_HOURS}` });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("igdbId", sql.NVarChar, req.params.gameId)
      .input("status", sql.NVarChar, status)
      .input("playHours", sql.Int, playHours)
      .query(`
        UPDATE catalog_entries
        SET status = @status, play_hours = @playHours
        WHERE igdb_id = @igdbId
        AND user_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "Not in your catalog" });
    res.json({ message: "Catalog entry updated" });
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
        WHERE user_id = @userId AND igdb_id = @igdbId;
        -- Remove the add from the feeds
        DELETE FROM activity_log
        WHERE type = 'catalog_add' AND user_id = @userId AND igdb_id = @igdbId;
      `);
    res.json({ message: "Removed from catalog" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


export default router;