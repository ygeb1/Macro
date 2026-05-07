import express from "express";
import sql from "mssql";
import axios from "axios";
import { getPool, requireAuth, gamesContainer } from "../index.js";

const router = express.Router();
const PAGE_SIZE = 10;

// Helper: get user id from firebase uid 
async function getUserId(pool, firebaseUid) {
  const result = await pool.request()
    .input("firebaseUid", sql.NVarChar, firebaseUid)
    .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
  return result.recordset[0]?.id;
}

// Helper: log activity 
export async function logActivity(pool, {
  userId,
  type,
  igdbId,
  reviewId,
  replyId,
  playlistId,
  guideId,
}) {
  await pool.request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("type", sql.NVarChar, type)
    .input("igdbId", sql.NVarChar, igdbId || null)
    .input("reviewId", sql.UniqueIdentifier, reviewId || null)
    .input("replyId", sql.UniqueIdentifier, replyId || null)
    .input("playlistId", sql.UniqueIdentifier, playlistId || null)
    .input("guideId", sql.UniqueIdentifier, guideId || null)
    .query(`
      INSERT INTO activity_log (user_id, type, igdb_id, review_id, reply_id, playlist_id, guide_id)
      VALUES (@userId, @type, @igdbId, @reviewId, @replyId, @playlistId, @guideId)
    `);
}

// GET /feed/friends 
router.get("/friends", requireAuth, async (req, res) => {
  const page = parseInt(req.query.page) || 0;
  const offset = page * PAGE_SIZE;

  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("pageSize", sql.Int, PAGE_SIZE)
      .input("offset", sql.Int, offset)
      .query(`
        SELECT
          al.id,
          al.type,
          al.igdb_id,
          al.review_id,
          al.reply_id,
          al.playlist_id,
          al.guide_id,
          al.created_at,
          u.id as actor_id,
          u.username as actor_username,
          u.display_name as actor_display_name,
          u.avatar_url as actor_avatar_url,
          r.body as review_body,
          r.rating as review_rating,
          r.title as review_game_title,
          r.cover_url as review_game_cover,
          p.title as playlist_title,
          g.title as guide_title,
          g.summary as guide_summary,
          g.game_title as guide_game_title,
          g.game_cover_url as guide_game_cover,
          lr.body as subject_review_body,
          lr.rating as subject_review_rating,
          lr.title as subject_game_title,
          lr.cover_url as subject_game_cover,
          lu.username as subject_user_username,
          lu.display_name as subject_user_display_name
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        LEFT JOIN reviews r ON al.review_id = r.id AND al.type = 'review'
        LEFT JOIN playlists p ON al.playlist_id = p.id AND al.type = 'playlist_create'
        LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
        LEFT JOIN likes lk ON al.type = 'like' AND lk.id = al.review_id
        LEFT JOIN reviews lr ON lk.review_id = lr.id
        LEFT JOIN users lu ON lr.user_id = lu.id
        WHERE al.user_id IN (
          SELECT uf1.following_id
          FROM user_follows uf1
          WHERE uf1.follower_id = @userId
          AND EXISTS (
            SELECT 1 FROM user_follows uf2
            WHERE uf2.follower_id = uf1.following_id
            AND uf2.following_id = @userId
          )
        )
        ORDER BY al.created_at DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    res.json(result.recordset);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /feed/following 
router.get("/following", requireAuth, async (req, res) => {
  const page = parseInt(req.query.page) || 0;
  const offset = page * PAGE_SIZE;
  const VIRAL_THRESHOLD = 20;

  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    // get all followed tags
    const tagResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT tag_type, tag_id FROM tag_follows WHERE user_id = @userId");

    const followed = tagResult.recordset;
    const followedGenres = followed.filter(f => f.tag_type === 'genre').map(f => f.tag_id);
    const followedPlatforms = followed.filter(f => f.tag_type === 'platform').map(f => f.tag_id);
    const followedThemes = followed.filter(f => f.tag_type === 'theme').map(f => f.tag_id);
    const followedKeywords = followed.filter(f => f.tag_type === 'keyword').map(f => f.tag_id);
    const followedDevelopers = followed.filter(f => f.tag_type === 'developer').map(f => f.tag_id);
    const followedFranchises = followed.filter(f => f.tag_type === 'franchise').map(f => f.tag_id);

    if (followed.length === 0) {
      return res.json([]);
    }

    // build cosmos query to find matching games
  const genreParams = followedGenres.length ? followedGenres.map((_, i) => `@genre${i}`).join(',') : `@genre_none`;
  const platParams = followedPlatforms.length ? followedPlatforms.map((_, i) => `@plat${i}`).join(',') : `@plat_none`;
  const themeParams = followedThemes.length ? followedThemes.map((_, i) => `@theme${i}`).join(',') : `@theme_none`;
  const kwParams = followedKeywords.length ? followedKeywords.map((_, i) => `@kw${i}`).join(',') : `@kw_none`;
  const devParams = followedDevelopers.length ? followedDevelopers.map((_, i) => `@dev${i}`).join(',') : `@dev_none`;
  const frParams = followedFranchises.length ? followedFranchises.map((_, i) => `@fr${i}`).join(',') : `@fr_none`;

  const cosmosParameters = [
  ...(followedGenres.length === 0 ? [{ name: "@genre_none", value: "__none__" }] : followedGenres.map((id, i) => ({ name: `@genre${i}`, value: id }))),
  ...(followedPlatforms.length === 0 ? [{ name: "@plat_none", value: "__none__" }] : followedPlatforms.map((id, i) => ({ name: `@plat${i}`, value: id }))),
  ...(followedThemes.length === 0 ? [{ name: "@theme_none", value: "__none__" }] : followedThemes.map((id, i) => ({ name: `@theme${i}`, value: id }))),
  ...(followedKeywords.length === 0 ? [{ name: "@kw_none", value: "__none__" }] : followedKeywords.map((id, i) => ({ name: `@kw${i}`, value: id }))),
  ...(followedDevelopers.length === 0 ? [{ name: "@dev_none", value: "__none__" }] : followedDevelopers.map((id, i) => ({ name: `@dev${i}`, value: id }))),
  ...(followedFranchises.length === 0 ? [{ name: "@fr_none", value: "__none__" }] : followedFranchises.map((id, i) => ({ name: `@fr${i}`, value: id }))),
];

    const { resources: followedGames } = await gamesContainer.items
      .query({
        query: `
          SELECT c.igdb_id FROM c WHERE
          EXISTS(SELECT VALUE g FROM g IN c.genres WHERE g.id IN (${genreParams}))
          OR EXISTS(SELECT VALUE p FROM p IN c.platforms WHERE p.id IN (${platParams}))
          OR EXISTS(SELECT VALUE t FROM t IN c.themes WHERE t.id IN (${themeParams}))
          OR EXISTS(SELECT VALUE k FROM k IN c.keywords WHERE k.id IN (${kwParams}))
          OR EXISTS(SELECT VALUE d FROM d IN c.developers WHERE d.id IN (${devParams}))
          OR (c.franchise != null AND c.franchise.id IN (${frParams}))
        `,
        parameters: cosmosParameters,
      })
      .fetchAll();

    if (followedGames.length === 0) return res.json([]);

    const igdbIds = followedGames.map(g => g.igdb_id);
const chunks = [];
for (let i = 0; i < igdbIds.length; i += 1000) {
  chunks.push(igdbIds.slice(i, i + 1000));
}
const insertStatements = chunks
  .map(chunk => `INSERT INTO @igdbIds VALUES ${chunk.map(id => `('${id.replace(/'/g, "''")}')`).join(',')}`)
  .join(';\n');

const request = pool.request()
  .input("userId", sql.UniqueIdentifier, userId)
  .input("pageSize", sql.Int, PAGE_SIZE)
  .input("offset", sql.Int, offset)
  .input("viralThreshold", sql.Int, VIRAL_THRESHOLD);

const result = await request.query(`
  DECLARE @igdbIds TABLE (igdb_id NVARCHAR(50));
  ${insertStatements};
  
  SELECT
    al.id,
    al.type,
    al.igdb_id,
    al.review_id,
    al.reply_id,
    al.guide_id,
    al.created_at,
    u.id as actor_id,
    u.username as actor_username,
    u.display_name as actor_display_name,
    u.avatar_url as actor_avatar_url,
    r.body as review_body,
    r.rating as review_rating,
    r.title as review_game_title,
    r.cover_url as review_game_cover,
    g.title as guide_title,
    g.summary as guide_summary,
    g.game_title as guide_game_title,
    g.game_cover_url as guide_game_cover,
    (
      SELECT COUNT(*) FROM likes WHERE review_id = al.review_id
    ) + (
      SELECT COUNT(*) FROM replies WHERE review_id = al.review_id
    ) as engagement_count,
    CASE WHEN EXISTS (
      SELECT 1 FROM user_follows uf1
      WHERE uf1.follower_id = @userId AND uf1.following_id = al.user_id
      AND EXISTS (
        SELECT 1 FROM user_follows uf2
        WHERE uf2.follower_id = al.user_id AND uf2.following_id = @userId
      )
    ) THEN 1 ELSE 0 END as is_friend
  FROM activity_log al
  JOIN users u ON al.user_id = u.id
  LEFT JOIN reviews r ON al.review_id = r.id
  LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
  WHERE al.igdb_id IN (SELECT igdb_id FROM @igdbIds)
  AND al.user_id != @userId
  AND (
    EXISTS (
      SELECT 1 FROM user_follows uf1
      WHERE uf1.follower_id = @userId AND uf1.following_id = al.user_id
      AND EXISTS (
        SELECT 1 FROM user_follows uf2
        WHERE uf2.follower_id = al.user_id AND uf2.following_id = @userId
      )
    )
    OR (
      (
        SELECT COUNT(*) FROM likes WHERE review_id = al.review_id
      ) + (
        SELECT COUNT(*) FROM replies WHERE review_id = al.review_id
      )
    ) >= @viralThreshold
  )
  ORDER BY al.created_at DESC
  OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
`);

    res.json(result.recordset);
  } catch (err) {
    console.error("Feed /following error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /feed/trending 
router.get("/trending", requireAuth, async (req, res) => {
  const page = parseInt(req.query.page) || 0;
  const offset = page * PAGE_SIZE;

  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    // get user's followed tags for boost calculation
    const tagResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query("SELECT tag_type, tag_id FROM tag_follows WHERE user_id = @userId");
    const followed = tagResult.recordset;

    // calculate macro activity scores per game in last 7 days
    const activityResult = await pool.request()
      .query(`
        SELECT
          igdb_id,
          SUM(CASE WHEN type = 'review' THEN 10 ELSE 0 END) +
          SUM(CASE WHEN type = 'catalog_add' THEN 5 ELSE 0 END) +
          SUM(CASE WHEN type = 'like' THEN 2 ELSE 0 END) +
          SUM(CASE WHEN type = 'reply' THEN 1 ELSE 0 END) +
          SUM(CASE WHEN type = 'guide_publish' THEN 8 ELSE 0 END) as macro_score
        FROM activity_log
        WHERE created_at > DATEADD(day, -7, GETUTCDATE())
        AND igdb_id IS NOT NULL
        GROUP BY igdb_id
        ORDER BY macro_score DESC
        OFFSET 0 ROWS FETCH NEXT 50 ROWS ONLY
      `);

    // fall back to IGDB top rated if no local activity yet
    if (activityResult.recordset.length === 0) {
      const response = await axios.post(
        "https://api.igdb.com/v4/games",
        `fields name, cover.url, total_rating, first_release_date, platforms.name, genres.name, summary;
         sort total_rating desc;
         where total_rating != null & total_rating_count > 10;
         limit ${PAGE_SIZE};
         offset ${offset};`,
        {
          headers: {
            "Client-ID": process.env.IGDB_CLIENT_ID,
            "Authorization": `Bearer ${process.env.IGDB_ACCESS_TOKEN}`,
            "Content-Type": "text/plain",
          },
        }
      );
      return res.json({
        type: "igdb_fallback",
        games: response.data.map(g => ({
          id: String(g.id),
          igdb_id: String(g.id),
          title: g.name,
          cover_url: g.cover?.url
            ? `https:${g.cover.url.replace("t_thumb", "t_cover_big")}`
            : null,
          total_rating: g.total_rating,
          release_date: g.first_release_date,
          genres: g.genres?.map(x => ({ id: String(x.id), name: x.name })) || [],
          platforms: g.platforms?.map(x => ({ id: String(x.id), name: x.name })) || [],
          macro_score: 0,
          trending_score: g.total_rating,
        })),
        activity: [],
      });
    }

    // fetch game details from cosmos for top activity games
    const igdbIds = activityResult.recordset.map(r => r.igdb_id);
    const { resources: games } = await gamesContainer.items
      .query({
        query: `
          SELECT c.igdb_id, c.title, c.cover_url, c.total_rating,
          c.genres, c.platforms, c.themes, c.developers, c.franchise, c.release_date
          FROM c WHERE c.igdb_id IN (${igdbIds.map((_, i) => `@id${i}`).join(',')})
        `,
        parameters: igdbIds.map((id, i) => ({ name: `@id${i}`, value: id })),
      })
      .fetchAll();

    // build score map
    const scoreMap = {};
    activityResult.recordset.forEach(r => {
      scoreMap[r.igdb_id] = r.macro_score;
    });

    // calculate trending score with follow boost
    const trending = games.map(game => {
      const macroScore = scoreMap[game.igdb_id] || 0;
      const igdbScore = game.total_rating || 50;

      const isFollowed = followed.some(f =>
        (f.tag_type === 'genre' && game.genres?.some(g => g.id === f.tag_id)) ||
        (f.tag_type === 'platform' && game.platforms?.some(p => p.id === f.tag_id)) ||
        (f.tag_type === 'theme' && game.themes?.some(t => t.id === f.tag_id)) ||
        (f.tag_type === 'developer' && game.developers?.some(d => d.id === f.tag_id)) ||
        (f.tag_type === 'franchise' && game.franchise?.id === f.tag_id)
      );

      const followBoost = isFollowed ? 1.3 : 1.0;
      const trendingScore = ((igdbScore * 0.4) + (macroScore * 0.6)) * followBoost;

      return { ...game, macro_score: macroScore, trending_score: trendingScore };
    })
    .sort((a, b) => b.trending_score - a.trending_score)
    .slice(offset, offset + PAGE_SIZE);

    // get recent activity for these trending games
    const trendingIds = trending.map(g => g.igdb_id);
    let recentActivity = [];

    if (trendingIds.length > 0) {
      const actParams = trendingIds.map((_, i) => `@tid${i}`).join(',');
      const actReq = pool.request();
      trendingIds.forEach((id, i) => actReq.input(`tid${i}`, sql.NVarChar, id));

      const actResult = await actReq.query(`
        SELECT TOP ${PAGE_SIZE}
          al.id, al.type, al.igdb_id, al.created_at,
          u.id as actor_id,
          u.username as actor_username,
          u.display_name as actor_display_name,
          u.avatar_url as actor_avatar_url,
          r.body as review_body,
          r.rating as review_rating,
          r.title as review_game_title,
          r.cover_url as review_game_cover,
          g.title as guide_title,
          g.summary as guide_summary
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        LEFT JOIN reviews r ON al.review_id = r.id AND al.type = 'review'
        LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
        WHERE al.igdb_id IN (${actParams})
        AND al.type IN ('review', 'catalog_add', 'guide_publish')
        AND al.created_at > DATEADD(day, -7, GETUTCDATE())
        ORDER BY al.created_at DESC
      `);

      recentActivity = actResult.recordset;
    }

    res.json({
      type: "trending",
      games: trending,
      activity: recentActivity,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;