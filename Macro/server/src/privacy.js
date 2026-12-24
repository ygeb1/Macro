import sql from "mssql";
import { getPool } from "./index.js";

const VIEWER = "(SELECT id FROM users WHERE firebase_uid = @firebaseUid)";

// SQL check that the viewer can see a user's posts
// Private accounts are visible to themselves and their followers
export const canSee = (user, viewer = VIEWER) => `(
          ${user}.is_private = 0
          OR ${user}.id = ${viewer}
          OR EXISTS (
            SELECT 1 FROM user_follows seen
            WHERE seen.following_id = ${user}.id AND seen.follower_id = ${viewer}
          )
        )`;

const CHECKS = {
  user: `SELECT 1 as visible FROM users u WHERE u.id = @id AND ${canSee("u")}`,
  review: `
    SELECT 1 as visible FROM reviews r
    JOIN users u ON r.user_id = u.id
    WHERE r.id = @id AND ${canSee("u")}`,
  reply: `
    SELECT 1 as visible FROM replies rep
    JOIN users u ON rep.user_id = u.id
    JOIN reviews r ON rep.review_id = r.id
    JOIN users ru ON r.user_id = ru.id
    WHERE rep.id = @id AND ${canSee("u")} AND ${canSee("ru")}`,
  playlist: `
    SELECT 1 as visible FROM playlists p
    JOIN users u ON p.user_id = u.id
    WHERE p.id = @id
    AND (u.firebase_uid = @firebaseUid OR (p.visibility = 'public' AND ${canSee("u")}))`,
  guide: `
    SELECT 1 as visible FROM guides g
    JOIN users u ON g.author_id = u.id
    WHERE g.id = @id
    AND (u.firebase_uid = @firebaseUid OR (g.visibility = 'public' AND ${canSee("u")}))`,
};

// Answers 404 unless the viewer can see the item in :id
export const requireVisible = (type) => async (req, res, next) => {
  try {
    const pool = await getPool();
    const { recordset } = await pool.request()
      .input("id", sql.UniqueIdentifier, req.params.id)
      .input("firebaseUid", sql.NVarChar, req.user?.uid ?? null)
      .query(CHECKS[type]);
    if (!recordset[0]) return res.status(404).json({ error: "Not found or private" });
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
