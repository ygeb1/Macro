import express from "express";
import sql from "mssql";
import { getPool, requireAuth } from "../index.js";
import { requireVisible } from "../privacy.js";

const router = express.Router();

// PATCH /replies/:id
router.patch("/:id", requireAuth, async (req, res) => {
  const body = req.body.body?.trim();
  if (!body) return res.status(400).json({ error: "Write something first" });
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const result = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .input("body", sql.NVarChar, body)
      .query(`
        UPDATE replies
        SET body = @body, updated_at = GETUTCDATE()
        WHERE id = @id AND user_id = @userId
      `);
    if (!result.rowsAffected[0]) return res.status(404).json({ error: "Reply not found" });
    res.json({ message: "Reply updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /replies/:id
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    const reply = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT id FROM replies WHERE id = @id AND user_id = @userId");
    if (!reply.recordset[0]) return res.status(404).json({ error: "Reply not found" });
    await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        DELETE FROM likes WHERE reply_id = @id;
        DELETE FROM activity_log WHERE reply_id = @id;
        -- Answers to this reply move up a level
        UPDATE replies
        SET parent_reply_id = (SELECT parent_reply_id FROM replies WHERE id = @id)
        WHERE parent_reply_id = @id;
        DELETE FROM replies WHERE id = @id;
        COMMIT;
      `);
    res.json({ message: "Reply deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /replies/:id/like
router.post("/:id/like", requireAuth, requireVisible("reply"), async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;
    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("replyId", sql.UniqueIdentifier, req.params.id)
      .query(`
        INSERT INTO likes (user_id, reply_id)
        VALUES (@userId, @replyId)
      `);
    res.status(201).json({ message: "Reply liked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;