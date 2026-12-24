import express from "express";
import sql from "mssql";
import { getPool, requireAuth, optionalAuth, gamesContainer } from "../index.js";
import { canSee, requireVisible } from "../privacy.js";
import { getGameActivityFields, logActivity } from "./feed.js";
import { CosmosClient } from "@azure/cosmos";

const router = express.Router();

const cosmosClient = new CosmosClient({
  endpoint: process.env.COSMOS_ENDPOINT,
  key: process.env.COSMOS_KEY,
});
export const guideContentContainer = cosmosClient
  .database("gamedb")
  .container("guide_content");

// helper: get user id 
async function getUserId(pool, firebaseUid) {
  const result = await pool.request()
    .input("firebaseUid", sql.NVarChar, firebaseUid)
    .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
  return result.recordset[0]?.id;
}

// GET /guides — browse guides 
// Asking for one author returns all of their guides
router.get("/", optionalAuth, async (req, res) => {
  const { search, igdbId, userId, page = 0 } = req.query;
  const PAGE_SIZE = 10;
  const offset = parseInt(page) * PAGE_SIZE;

  try {
    const pool = await getPool();
    let query = `
      SELECT g.*, u.username, u.display_name, u.avatar_url
      FROM guides g
      JOIN users u ON g.author_id = u.id
      WHERE g.visibility = 'public'
      AND ${canSee("u")}
    `;
    const request = pool.request()
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .input("pageSize", sql.Int, PAGE_SIZE)
      .input("offset", sql.Int, offset);

    if (search) {
      query += ` AND (
        g.title COLLATE Latin1_General_CI_AI LIKE @search
        OR g.summary COLLATE Latin1_General_CI_AI LIKE @search
      )`;
      request.input("search", sql.NVarChar, `%${search}%`);
    }
    if (igdbId) {
      query += ` AND g.igdb_id = @igdbId`;
      request.input("igdbId", sql.NVarChar, igdbId);
    }
    if (userId) {
      query += ` AND g.author_id = @userId`;
      request.input("userId", sql.UniqueIdentifier, userId);
    }

    query += ` ORDER BY g.created_at DESC`;
    if (!userId) query += ` OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`;

    const result = await request.query(query);
    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /guides/mine — get own guides including drafts 
router.get("/mine", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        SELECT g.*, u.username, u.display_name, u.avatar_url
        FROM guides g
        JOIN users u ON g.author_id = u.id
        WHERE g.author_id = @userId
        ORDER BY g.updated_at DESC
      `);
    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /guides/:id
// Only the author can see unpublished guides
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT g.*, u.username, u.display_name, u.avatar_url,
          CAST((SELECT COUNT(*) FROM guide_likes WHERE guide_id = g.id) AS INT) as like_count,
          CAST((SELECT COUNT(*) FROM guide_comments WHERE guide_id = g.id) AS INT) as comment_count,
          CAST(CASE WHEN EXISTS (
            SELECT 1 FROM guide_likes l
            JOIN users me ON l.user_id = me.id
            WHERE l.guide_id = g.id AND me.firebase_uid = @firebaseUid
          ) THEN 1 ELSE 0 END AS BIT) as liked_by_me
        FROM guides g
        JOIN users u ON g.author_id = u.id
        WHERE g.id = @id
        AND (u.firebase_uid = @firebaseUid OR (g.visibility = 'public' AND ${canSee("u")}))
      `);

    if (!result.recordset[0]) {
      return res.status(404).json({ error: "Guide not found" });
    }

    const guide = result.recordset[0];

    // get content from cosmos
    try {
      const { resource: content } = await guideContentContainer
        .item(req.params.id, req.params.id)
        .read();
      guide.chapters = content?.chapters || [];
    } catch {
      guide.chapters = [];
    }

    // increment view count
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query("UPDATE guides SET view_count = view_count + 1 WHERE id = @id");

    res.json(guide);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /guides — create guide 
router.post("/", requireAuth, async (req, res) => {
  const { igdbId, gameTitle, gameCoverUrl, title, summary, visibility = 'draft' } = req.body;
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    const insertResult = await pool.request()
      .input("authorId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, igdbId)
      .input("gameTitle", sql.NVarChar, gameTitle)
      .input("gameCoverUrl", sql.NVarChar, gameCoverUrl || null)
      .input("title", sql.NVarChar, title)
      .input("summary", sql.NVarChar, summary || null)
      .input("visibility", sql.NVarChar, visibility)
      .query(`
        INSERT INTO guides (author_id, igdb_id, game_title, game_cover_url, title, summary, visibility)
        OUTPUT INSERTED.id
        VALUES (@authorId, @igdbId, @gameTitle, @gameCoverUrl, @title, @summary, @visibility)
      `);

    const guideId = insertResult.recordset[0].id;

    // create empty content document in cosmos
    await guideContentContainer.items.upsert({
      id: guideId,
      guide_id: guideId,
      chapters: [],
    });

    // log activity if publishing immediately
    if (visibility === 'public') {
      await logGuideActivity(pool, { userId, type: 'guide_publish', guideId });
    }

    res.status(201).json({ id: guideId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: log a publish, like or comment
// The comment's id goes in the reply column
async function logGuideActivity(pool, { userId, type, guideId, commentId }) {
  try {
    const { recordset } = await pool.request()
      .input("guideId", sql.UniqueIdentifier, guideId)
      .query("SELECT igdb_id FROM guides WHERE id = @guideId");
    const igdbId = recordset[0].igdb_id;
    await logActivity(pool, {
      userId,
      type,
      igdbId,
      guideId,
      replyId: commentId,
      ...await getGameActivityFields(igdbId),
    });
  } catch (err) {
    console.error("Guide activity failed:", err.message);
  }
}

// Helper: publishing again doesn't add another feed item
async function wasLogged(pool, guideId) {
  const { recordset } = await pool.request()
    .input("guideId", sql.UniqueIdentifier, guideId)
    .query("SELECT TOP 1 id FROM activity_log WHERE guide_id = @guideId AND type = 'guide_publish'");
  return recordset.length > 0;
}

// PATCH /guides/:id — update metadata 
router.patch("/:id", requireAuth, async (req, res) => {
  const { title, summary, coverImageUrl, visibility } = req.body;
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    // check ownership
    const existing = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id, visibility FROM guides WHERE id = @id AND author_id = @userId");

    if (!existing.recordset[0]) {
      return res.status(403).json({ error: "Not your guide" });
    }

    const wasPublished = existing.recordset[0].visibility === 'public';
    const isNowPublic = visibility === 'public';

    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("title", sql.NVarChar, title)
      .input("summary", sql.NVarChar, summary || null)
      .input("coverImageUrl", sql.NVarChar, coverImageUrl || null)
      .input("visibility", sql.NVarChar, visibility)
      .query(`
        UPDATE guides
        SET title = @title,
            summary = @summary,
            cover_image_url = @coverImageUrl,
            visibility = @visibility,
            updated_at = GETUTCDATE()
        WHERE id = @id AND author_id = @userId
      `);

    // log activity when publishing for the first time
    if (!wasPublished && isNowPublic && !(await wasLogged(pool, req.params.id))) {
      await logGuideActivity(pool, { userId, type: 'guide_publish', guideId: req.params.id });
    }

    res.json({ message: "Guide updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /guides/:id/unpublish — back to a draft
router.post("/:id/unpublish", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query(`
        UPDATE guides SET visibility = 'draft'
        WHERE id = @id
        AND visibility = 'public'
        AND author_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "Guide not found" });
    res.json({ message: "Guide unpublished" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /guides/:id/content — save chapters/blocks 
router.patch("/:id/content", requireAuth, async (req, res) => {
  const { chapters } = req.body;
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    const ownership = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM guides WHERE id = @id AND author_id = @userId");

    if (!ownership.recordset[0]) {
      return res.status(403).json({ error: "Not your guide" });
    }

    await guideContentContainer.items.upsert({
      id: req.params.id,
      guide_id: req.params.id,
      chapters,
      updated_at: new Date().toISOString(),
    });

    // update the SQL updated_at
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query("UPDATE guides SET updated_at = GETUTCDATE() WHERE id = @id");

    res.json({ message: "Content saved" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /guides/:id 
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        SET XACT_ABORT ON;
        IF EXISTS (SELECT 1 FROM guides WHERE id = @id AND author_id = @userId)
        BEGIN
          BEGIN TRANSACTION;
          -- A guide can't be deleted while it has likes or comments
          DELETE FROM guide_likes WHERE guide_id = @id;
          DELETE FROM guide_comments WHERE guide_id = @id;
          DELETE FROM activity_log WHERE guide_id = @id;
          DELETE FROM guides OUTPUT DELETED.id WHERE id = @id;
          COMMIT;
        END
      `);
    if (!result.recordset?.length) {
      return res.status(404).json({ error: "Guide not found" });
    }
    try {
      await guideContentContainer.item(req.params.id, req.params.id).delete();
    } catch {}
    res.json({ message: "Guide deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /guides/:id/like 
router.post("/:id/like", requireAuth, requireVisible("guide"), async (req, res) => {
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("guideId", sql.UniqueIdentifier, req.params.id)
      .query(`
        IF NOT EXISTS (SELECT 1 FROM guide_likes WHERE user_id = @userId AND guide_id = @guideId)
        BEGIN
          INSERT INTO guide_likes (user_id, guide_id) VALUES (@userId, @guideId)
          UPDATE guides SET like_count = like_count + 1 WHERE id = @guideId
        END
      `);
    // Nothing changes when it was already liked
    if (result.rowsAffected.length > 0) {
      await logGuideActivity(pool, { userId, type: 'guide_like', guideId: req.params.id });
    }
    res.status(201).json({ message: "Liked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /guides/:id/like 
router.delete("/:id/like", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("guideId", sql.UniqueIdentifier, req.params.id)
      .query(`
        IF EXISTS (SELECT 1 FROM guide_likes WHERE user_id = @userId AND guide_id = @guideId)
        BEGIN
          DELETE FROM guide_likes WHERE user_id = @userId AND guide_id = @guideId
          UPDATE guides SET like_count = like_count - 1 WHERE id = @guideId
          -- Remove the like from the feeds
          DELETE FROM activity_log WHERE type = 'guide_like' AND user_id = @userId AND guide_id = @guideId
        END
      `);
    res.json({ message: "Unliked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /guides/:id/comments 
// Comments the viewer can't see come without their text and author
router.get("/:id/comments", optionalAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("guideId", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT gc.*, u.username, u.display_name, u.avatar_url,
          CAST(CASE WHEN ${canSee("u")} THEN 0 ELSE 1 END AS BIT) as is_hidden
        FROM guide_comments gc
        JOIN users u ON gc.user_id = u.id
        JOIN guides g ON gc.guide_id = g.id
        JOIN users author ON g.author_id = author.id
        WHERE gc.guide_id = @guideId
        AND (author.firebase_uid = @firebaseUid OR (g.visibility = 'public' AND ${canSee("author")}))
        ORDER BY gc.created_at ASC
      `);
    res.json(result.recordset.map(comment => comment.is_hidden
      ? {
          id: comment.id,
          parent_comment_id: comment.parent_comment_id,
          created_at: comment.created_at,
          is_hidden: true,
        }
      : comment));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /guides/:id/comments 
router.post("/:id/comments", requireAuth, requireVisible("guide"), async (req, res) => {
  const { parentCommentId } = req.body;
  const body = req.body.body?.trim();
  if (!body) return res.status(400).json({ error: "Write something first" });
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("guideId", sql.UniqueIdentifier, req.params.id)
      .input("parentCommentId", sql.UniqueIdentifier, parentCommentId || null)
      .input("body", sql.NVarChar, body)
      .query(`
        INSERT INTO guide_comments (user_id, guide_id, parent_comment_id, body)
        OUTPUT INSERTED.id
        VALUES (@userId, @guideId, @parentCommentId, @body)
      `);
    const commentId = result.recordset[0].id;
    await logGuideActivity(pool, { userId, type: 'guide_comment', guideId: req.params.id, commentId });
    res.status(201).json({ id: commentId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//  PATCH /guides/comments/:id 
router.patch("/comments/:id", requireAuth, async (req, res) => {
  const body = req.body.body?.trim();
  if (!body) return res.status(400).json({ error: "Write something first" });
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("body", sql.NVarChar, body)
      .query(`
        UPDATE guide_comments
        SET body = @body, updated_at = GETUTCDATE()
        WHERE id = @id AND user_id = @userId
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "Comment not found" });
    res.json({ message: "Comment updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//  DELETE /guides/comments/:id 
router.delete("/comments/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);
    const comment = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM guide_comments WHERE id = @id AND user_id = @userId");
    if (!comment.recordset[0]) return res.status(404).json({ error: "Comment not found" });
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        -- Answers to this comment move up a level
        UPDATE guide_comments
        SET parent_comment_id = (SELECT parent_comment_id FROM guide_comments WHERE id = @id)
        WHERE parent_comment_id = @id;
        DELETE FROM guide_comments WHERE id = @id;
        DELETE FROM activity_log WHERE type = 'guide_comment' AND reply_id = @id;
        COMMIT;
      `);
    res.json({ message: "Comment deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;