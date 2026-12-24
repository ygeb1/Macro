import express from "express";
import sql from "mssql";
import { getPool, requireAuth } from "../index.js";
import { canSee } from "../privacy.js";

const router = express.Router();
const NOTIFICATION_LIMIT = 30;

// GET /notifications
// Built from follows, likes, replies and comments by other people
router.get("/", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("firebaseUid", sql.NVarChar, req.user.uid)
      .query(`
        DECLARE @me UNIQUEIDENTIFIER = (SELECT id FROM users WHERE firebase_uid = @firebaseUid);

        SELECT TOP ${NOTIFICATION_LIMIT}
          n.id, n.type, n.created_at, n.subject, n.body,
          n.igdb_id, n.review_id, n.reply_id, n.playlist_id, n.guide_id,
          u.id as user_id, u.username, u.display_name, u.avatar_url
        FROM (
          SELECT uf.id, 'follow' as type, uf.follower_id as actor_id, uf.created_at,
            NULL as subject, NULL as body,
            NULL as igdb_id, NULL as review_id, NULL as reply_id, NULL as playlist_id, NULL as guide_id
          FROM user_follows uf
          WHERE uf.following_id = @me

          UNION ALL
          SELECT fr.id, 'follow_request', fr.requester_id, fr.created_at,
            NULL, NULL, NULL, NULL, NULL, NULL, NULL
          FROM follow_requests fr
          WHERE fr.target_id = @me

          UNION ALL
          SELECT l.id, 'review_like', l.user_id, l.created_at,
            r.title, NULL, r.igdb_id, r.id, NULL, NULL, NULL
          FROM likes l
          JOIN reviews r ON l.review_id = r.id
          WHERE r.user_id = @me

          UNION ALL
          SELECT rep.id, 'reply', rep.user_id, rep.created_at,
            r.title, LEFT(rep.body, 200), r.igdb_id, r.id, rep.id, NULL, NULL
          FROM replies rep
          JOIN reviews r ON rep.review_id = r.id
          WHERE r.user_id = @me

          UNION ALL
          SELECT l.id, 'playlist_like', l.user_id, l.created_at,
            p.title, NULL, NULL, NULL, NULL, p.id, NULL
          FROM likes l
          JOIN playlists p ON l.playlist_id = p.id
          WHERE p.user_id = @me

          UNION ALL
          SELECT gl.id, 'guide_like', gl.user_id, gl.created_at,
            g.title, NULL, NULL, NULL, NULL, NULL, g.id
          FROM guide_likes gl
          JOIN guides g ON gl.guide_id = g.id
          WHERE g.author_id = @me

          UNION ALL
          SELECT gc.id, CASE WHEN g.author_id = @me THEN 'guide_comment' ELSE 'comment_reply' END,
            gc.user_id, gc.created_at,
            g.title, LEFT(gc.body, 200), NULL, NULL, gc.id, NULL, g.id
          FROM guide_comments gc
          JOIN guides g ON gc.guide_id = g.id
          LEFT JOIN guide_comments parent ON gc.parent_comment_id = parent.id
          WHERE g.author_id = @me
          OR (parent.user_id = @me AND g.visibility = 'public')
        ) n
        JOIN users u ON n.actor_id = u.id
        WHERE n.actor_id <> @me
        AND u.firebase_uid NOT LIKE 'deleted:%'
        AND (n.type IN ('follow', 'follow_request') OR ${canSee("u", "@me")})
        ORDER BY n.created_at DESC
      `);
    res.json(recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
