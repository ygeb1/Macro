import express from "express";
import sql from "mssql";
import { getPool, requireAuth } from "../index.js";

const router = express.Router();

// GET /follows get all follows for current user 
router.get("/", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const [tags, userFollows] = await Promise.all([
      pool.request()
        .input("userId", sql.UniqueIdentifier, userId)
        .query(`
          SELECT * FROM tag_follows
          WHERE user_id = @userId
          ORDER BY tag_type, tag_name
        `),
      pool.request()
        .input("userId", sql.UniqueIdentifier, userId)
        .query(`
          SELECT
            uf.id,
            uf.following_id as id,
            u.username,
            u.display_name,
            u.avatar_url,
            u.status,
            CASE WHEN EXISTS (
              SELECT 1 FROM user_follows uf2
              WHERE uf2.follower_id = uf.following_id
              AND uf2.following_id = @userId
            ) THEN 1 ELSE 0 END as is_mutual
          FROM user_follows uf
          JOIN users u ON uf.following_id = u.id
          WHERE uf.follower_id = @userId
        `),
    ]);

    res.json({
      tags: tags.recordset,
      users: userFollows.recordset,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /follows/tags - get just tag follows 
router.get("/tags", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        SELECT * FROM tag_follows
        WHERE user_id = @userId
        ORDER BY tag_type, tag_name
      `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /follows/tags - follow a tag 
router.post("/tags", requireAuth, async (req, res) => {
  const { tagType, tagId, tagName } = req.body;
  const validTypes = [
    'genre', 'platform', 'theme', 'keyword',
    'developer', 'franchise', 'collection',
  ];
  if (!validTypes.includes(tagType)) {
    return res.status(400).json({ error: "Invalid tag type" });
  }
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("tagType", sql.NVarChar, tagType)
      .input("tagId", sql.NVarChar, tagId)
      .input("tagName", sql.NVarChar, tagName)
      .query(`
        IF NOT EXISTS (
          SELECT 1 FROM tag_follows
          WHERE user_id = @userId AND tag_type = @tagType AND tag_id = @tagId
        )
        INSERT INTO tag_follows (user_id, tag_type, tag_id, tag_name)
        VALUES (@userId, @tagType, @tagId, @tagName)
      `);

    res.status(201).json({ message: `Following ${tagType}: ${tagName}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//  DELETE /follows/tags/:tagType/:tagId  unfollow a tag 
router.delete("/tags/:tagType/:tagId", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("tagType", sql.NVarChar, req.params.tagType)
      .input("tagId", sql.NVarChar, req.params.tagId)
      .query(`
        DELETE FROM tag_follows
        WHERE user_id = @userId
        AND tag_type = @tagType
        AND tag_id = @tagId
      `);

    res.json({ message: "Unfollowed" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /follows/user/:id - follow a user 
// Private accounts get a request instead
router.post("/user/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    if (userId === req.params.id) {
      return res.status(400).json({ error: "You cannot follow yourself" });
    }

    const { recordset } = await pool.request()
      .input("followerId", sql.UniqueIdentifier, userId)
      .input("followingId", sql.UniqueIdentifier, req.params.id)
      .query(`
        IF NOT EXISTS (
          SELECT 1 FROM user_follows
          WHERE follower_id = @followerId AND following_id = @followingId
        )
        BEGIN
          INSERT INTO follow_requests (requester_id, target_id)
          SELECT @followerId, id FROM users
          WHERE id = @followingId AND is_private = 1
          AND NOT EXISTS (
            SELECT 1 FROM follow_requests
            WHERE requester_id = @followerId AND target_id = @followingId
          );

          INSERT INTO user_follows (follower_id, following_id)
          SELECT @followerId, id FROM users
          WHERE id = @followingId AND is_private = 0;
        END

        SELECT
          (SELECT CAST(COUNT(*) AS BIT) FROM user_follows
            WHERE follower_id = @followerId AND following_id = @followingId) as is_following,
          (SELECT CAST(COUNT(*) AS BIT) FROM follow_requests
            WHERE requester_id = @followerId AND target_id = @followingId) as is_requested;
      `);

    const { is_following, is_requested } = recordset[0];
    if (!is_following && !is_requested) return res.status(404).json({ error: "User not found" });
    res.status(201).json({ is_following, is_requested });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /follows/user/:id - unfollow a user or take back a request
router.delete("/user/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    await pool.request()
      .input("followerId", sql.UniqueIdentifier, userId)
      .input("followingId", sql.UniqueIdentifier, req.params.id)
      .query(`
        DELETE FROM user_follows
        WHERE follower_id = @followerId
        AND following_id = @followingId;
        DELETE FROM follow_requests
        WHERE requester_id = @followerId
        AND target_id = @followingId;
      `);

    res.json({ message: "Unfollowed user" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /follows/follower/:id - remove one of your followers
router.delete("/follower/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("followerId", sql.UniqueIdentifier, req.params.id)
      .query(`
        DELETE FROM user_follows
        WHERE follower_id = @followerId
        AND following_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
      `);
    res.json({ message: "Follower removed" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /follows/requests - people waiting to follow you
router.get("/requests", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query(`
        SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_private
        FROM follow_requests fr
        JOIN users u ON fr.requester_id = u.id
        WHERE fr.target_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
        ORDER BY fr.created_at DESC
      `);
    res.json(recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /follows/requests/:id - accept a request
router.post("/requests/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("requesterId", sql.UniqueIdentifier, req.params.id)
      .query(`
        SET XACT_ABORT ON;
        DECLARE @me UNIQUEIDENTIFIER = (SELECT id FROM users WHERE firebase_uid = @firebaseUid);
        DECLARE @accepted TABLE (created_at DATETIME2);
        BEGIN TRANSACTION;
        DELETE FROM follow_requests
        OUTPUT DELETED.created_at INTO @accepted
        WHERE requester_id = @requesterId AND target_id = @me;

        INSERT INTO user_follows (follower_id, following_id, created_at)
        SELECT @requesterId, @me, created_at FROM @accepted
        WHERE NOT EXISTS (
          SELECT 1 FROM user_follows
          WHERE follower_id = @requesterId AND following_id = @me
        );
        COMMIT;
        SELECT COUNT(*) as accepted FROM @accepted;
      `);
    if (!recordset[0].accepted) return res.status(404).json({ error: "Request not found" });
    res.json({ message: "Request accepted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /follows/requests/:id - decline a request
router.delete("/requests/:id", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .input("requesterId", sql.UniqueIdentifier, req.params.id)
      .query(`
        DELETE FROM follow_requests
        WHERE requester_id = @requesterId
        AND target_id = (SELECT id FROM users WHERE firebase_uid = @firebaseUid)
      `);
    res.json({ message: "Request declined" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

//  GET /follows/status/:userId - check follow relationship 
router.get("/status/:userId", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const user = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
    const userId = user.recordset[0].id;

    const result = await pool.request()
      .input("followerId", sql.UniqueIdentifier, userId)
      .input("followingId", sql.UniqueIdentifier, req.params.userId)
      .query(`
        SELECT
          CASE WHEN EXISTS (
            SELECT 1 FROM user_follows
            WHERE follower_id = @followerId
            AND following_id = @followingId
          ) THEN 1 ELSE 0 END as is_following,
          CASE WHEN EXISTS (
            SELECT 1 FROM user_follows
            WHERE follower_id = @followingId
            AND following_id = @followerId
          ) THEN 1 ELSE 0 END as follows_you,
          CASE WHEN EXISTS (
            SELECT 1 FROM follow_requests
            WHERE requester_id = @followerId
            AND target_id = @followingId
          ) THEN 1 ELSE 0 END as is_requested
      `);

    const { is_following, follows_you, is_requested } = result.recordset[0];
    res.json({
      is_following: !!is_following,
      follows_you: !!follows_you,
      is_mutual: !!(is_following && follows_you),
      is_requested: !!is_requested,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;