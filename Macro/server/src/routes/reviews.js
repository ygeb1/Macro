import express from "express";
import sql from "mssql";
import { getPool, optionalAuth, requireAuth } from "../index.js";
import { canSee, requireVisible } from "../privacy.js";
import { logActivity, getGameActivityFields } from "./feed.js";

const router = express.Router();

// Helper: recount a review's likes
async function updateLikeCount(pool, reviewId) {
  await pool.request()
    .input("reviewId", sql.UniqueIdentifier, reviewId)
    .query(`
      UPDATE reviews
      SET like_count = (SELECT COUNT(*) FROM likes WHERE review_id = @reviewId)
      WHERE id = @reviewId
    `);
}

const isValidRating = rating => Number.isInteger(rating) && rating >= 1 && rating <= 10;

// POST /reviews  (body contains igdbId)
// Each person can review a game once
router.post("/", requireAuth, async (req, res) => {
  const { igdbId, rating, body, title, coverUrl } = req.body;
  if (!isValidRating(rating)) return res.status(400).json({ error: "Choose a rating from 1 to 10" });
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const game = await getGameActivityFields(igdbId);

    const insertResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, igdbId)
      .input("rating", sql.Int, rating)
      .input("body", sql.NVarChar, body)
      .input("title", sql.NVarChar, game.gameTitle || title || null)
      .input("coverUrl", sql.NVarChar, game.gameCoverUrl || coverUrl || null)
      .query(`
        INSERT INTO reviews (user_id, igdb_id, rating, body, title, cover_url)
        OUTPUT INSERTED.id
        SELECT @userId, @igdbId, @rating, @body, @title, @coverUrl
        WHERE NOT EXISTS (
          SELECT 1 FROM reviews WITH (UPDLOCK, HOLDLOCK)
          WHERE user_id = @userId AND igdb_id = @igdbId
        )
      `);
    if (!insertResult.recordset[0]) {
      return res.status(409).json({ error: "You already reviewed this game" });
    }

    const reviewId = insertResult.recordset[0].id;

    await logActivity(pool, {
      userId,
      type: 'review',
      igdbId,
      reviewId,
      ...game,
    });

    res.status(201).json({ message: "Review created" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



// PATCH /reviews/:id
router.patch("/:id", requireAuth, async (req, res) => {
  const { rating, body } = req.body;
  if (!isValidRating(rating)) return res.status(400).json({ error: "Choose a rating from 1 to 10" });
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("rating", sql.Int, rating)
      .input("body", sql.NVarChar, body)
      .query(`
        UPDATE reviews
        SET rating = @rating, body = @body, updated_at = GETUTCDATE()
        WHERE id = @id AND user_id = @userId
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "Review not found" });
    res.json({ message: "Review updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /reviews/:id
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const review = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM reviews WHERE id = @id AND user_id = @userId");
    if (!review.recordset[0]) return res.status(404).json({ error: "Review not found" });
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        -- A review can't be deleted while it has likes or replies
        DELETE FROM likes
        WHERE review_id = @id
        OR reply_id IN (SELECT id FROM replies WHERE review_id = @id);
        DELETE FROM activity_log WHERE review_id = @id;
        DELETE FROM replies WHERE review_id = @id;
        DELETE FROM reviews WHERE id = @id;
        COMMIT;
      `);
    res.json({ message: "Review deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /reviews/:id/like
router.post("/:id/like", requireAuth, requireVisible("review"), async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const review = await pool.request()
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .query("SELECT igdb_id FROM reviews WHERE id = @reviewId");

    // check if already liked
    const existing = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .query("SELECT id FROM likes WHERE user_id = @userId AND review_id = @reviewId");

    if (existing.recordset.length > 0) {
      // unlike
      await pool.request()
        .input("userId", sql.UniqueIdentifier, userId)
        .input("reviewId", sql.UniqueIdentifier, req.params.id)
        .query("DELETE FROM likes WHERE user_id = @userId AND review_id = @reviewId");
      await updateLikeCount(pool, req.params.id);
      // remove the like from the feeds
      await pool.request()
        .input("userId", sql.UniqueIdentifier, userId)
        .input("reviewId", sql.UniqueIdentifier, req.params.id)
        .query("DELETE FROM activity_log WHERE type = 'like' AND user_id = @userId AND review_id = @reviewId");
      return res.json({ message: "Unliked", liked: false });
    }

    // like
    const insertResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .query(`
        INSERT INTO likes (user_id, review_id)
        OUTPUT INSERTED.id
        VALUES (@userId, @reviewId)
      `);

    await updateLikeCount(pool, req.params.id);

    const igdbId = review.recordset[0].igdb_id;
    await logActivity(pool, {
      userId,
      type: 'like',
      igdbId,
      reviewId: req.params.id,
      ...await getGameActivityFields(igdbId),
    });

    res.status(201).json({ message: "Liked", liked: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// GET /reviews/:id/replies
router.get("/:id/replies", optionalAuth, requireVisible("review"), async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(`
        SELECT 
          rep.*, 
          u.username, 
          u.display_name, 
          u.avatar_url 
        FROM replies rep
        JOIN users u ON rep.user_id = u.id
        WHERE rep.review_id = @reviewId
        AND ${canSee("u")}
        ORDER BY rep.created_at ASC
      `);

    res.json(result.recordset);
  } catch (err) {
    console.error("Error fetching replies:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /reviews/:id/replies
router.post("/:id/replies", requireAuth, requireVisible("review"), async (req, res) => {
  const { parentReplyId } = req.body;
  const body = req.body.body?.trim();
  if (!body) return res.status(400).json({ error: "Write something first" });
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const review = await pool.request()
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .query("SELECT igdb_id FROM reviews WHERE id = @reviewId");
    if (!review.recordset.length) return res.status(404).json({ error: "Review not found" });
    const igdbId = review.recordset[0].igdb_id;

    const insertResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .input("parentReplyId", sql.UniqueIdentifier, parentReplyId || null)
      .input("body", sql.NVarChar, body)
      .query(`
        INSERT INTO replies (user_id, review_id, parent_reply_id, body)
        OUTPUT INSERTED.id
        VALUES (@userId, @reviewId, @parentReplyId, @body)
      `);

    await logActivity(pool, {
      userId,
      type: 'reply',
      igdbId,
      reviewId: req.params.id,
      replyId: insertResult.recordset[0].id,
      ...await getGameActivityFields(igdbId),
    });

    res.status(201).json({ message: "Reply created" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;