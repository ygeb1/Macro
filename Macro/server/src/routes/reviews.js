import express from "express";
import sql from "mssql";
import { getPool, requireAuth } from "../index.js";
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

// POST /reviews  (body contains igdbId)
router.post("/", requireAuth, async (req, res) => {
  const { igdbId, rating, body, title, coverUrl } = req.body;
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const insertResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("igdbId", sql.NVarChar, igdbId)
      .input("rating", sql.Int, rating)
      .input("body", sql.NVarChar, body)
      .input("title", sql.NVarChar, title || null)
      .input("coverUrl", sql.NVarChar, coverUrl || null)
      .query(`
        INSERT INTO reviews (user_id, igdb_id, rating, body, title, cover_url)
        OUTPUT INSERTED.id
        VALUES (@userId, @igdbId, @rating, @body, @title, @coverUrl)
      `);

    const reviewId = insertResult.recordset[0].id;

    await logActivity(pool, {
      userId,
      type: 'review',
      igdbId,
      reviewId,
      ...await getGameActivityFields(igdbId),
    });

    res.status(201).json({ message: "Review created" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



// PATCH /reviews/:id
router.patch("/:id", requireAuth, async (req, res) => {
  const { rating, body } = req.body;
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("rating", sql.Int, rating)
      .input("body", sql.NVarChar, body)
      .query(`
        UPDATE reviews
        SET rating = @rating, body = @body, updated_at = GETUTCDATE()
        WHERE id = @id AND user_id = @userId
      `);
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
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("DELETE FROM reviews WHERE id = @id AND user_id = @userId");
    res.json({ message: "Review deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /reviews/:id/like
router.post("/:id/like", requireAuth, async (req, res) => {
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
router.get("/:id/replies", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("reviewId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SELECT 
          rep.*, 
          u.username, 
          u.display_name, 
          u.avatar_url 
        FROM replies rep
        JOIN users u ON rep.user_id = u.id
        WHERE rep.review_id = @reviewId
        ORDER BY rep.created_at ASC
      `);

    res.json(result.recordset);
  } catch (err) {
    console.error("Error fetching replies:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /reviews/:id/replies
router.post("/:id/replies", requireAuth, async (req, res) => {
  const { body, parentReplyId } = req.body;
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