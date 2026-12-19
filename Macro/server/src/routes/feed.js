import express from "express";
import sql from "mssql";
import { getPool, requireAuth, gamesContainer } from "../index.js";
import { igdbQuery } from "../igdb.js";

const router = express.Router();
const PAGE_SIZE = 10;
const TRENDING_LIMIT = 50; // max games ranked by /feed/trending

// Helper: get user id from firebase uid 
async function getUserId(pool, firebaseUid) {
  const result = await pool.request()
    .input("firebaseUid", sql.NVarChar, firebaseUid)
    .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
  return result.recordset[0]?.id;
}

// Helper: log activity 
export async function logActivity(pool, {
  userId, type, igdbId, reviewId, replyId,
  playlistId, guideId,
  gameGenres, gamePlatforms, gameThemes,
  gameTitle, gameCoverUrl,
}) {
  await pool.request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("type", sql.NVarChar, type)
    .input("igdbId", sql.NVarChar, igdbId || null)
    .input("reviewId", sql.UniqueIdentifier, reviewId || null)
    .input("replyId", sql.UniqueIdentifier, replyId || null)
    .input("playlistId", sql.UniqueIdentifier, playlistId || null)
    .input("guideId", sql.UniqueIdentifier, guideId || null)
    .input("gameGenres", sql.NVarChar, gameGenres || null)
    .input("gamePlatforms", sql.NVarChar, gamePlatforms || null)
    .input("gameThemes", sql.NVarChar, gameThemes || null)
    .input("gameTitle", sql.NVarChar, gameTitle || null)
    .input("gameCoverUrl", sql.NVarChar, gameCoverUrl || null)
    .query(`
      INSERT INTO activity_log (
        user_id, type, igdb_id, review_id, reply_id,
        playlist_id, guide_id, game_genres, game_platforms, game_themes,
        game_title, game_cover_url
      )
      VALUES (
        @userId, @type, @igdbId, @reviewId, @replyId,
        @playlistId, @guideId, @gameGenres, @gamePlatforms, @gameThemes,
        @gameTitle, @gameCoverUrl
      )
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
          COALESCE(r.title, al.game_title) as review_game_title,
          COALESCE(r.cover_url, al.game_cover_url) as review_game_cover,
          g.title as guide_title,
          g.summary as guide_summary,
          g.game_title as guide_game_title,
          g.game_cover_url as guide_game_cover,
          lr.body as subject_review_body,
          lr.rating as subject_review_rating,
          lr.title as subject_game_title,
          lr.cover_url as subject_game_cover,
          lu.username as subject_user_username,
          lu.display_name as subject_user_display_name,
          ce.title as catalog_game_title,
          ce.cover_url as catalog_game_cover,
          p.title as playlist_title,
          p.id as playlist_id,
          (SELECT COUNT(*) FROM playlist_games WHERE playlist_id = p.id) as playlist_game_count,
          (
            SELECT TOP 4 cover_url
            FROM playlist_games
            WHERE playlist_id = p.id
            AND cover_url IS NOT NULL
            ORDER BY position ASC
            FOR JSON PATH
          ) as playlist_cover_previews_json
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        LEFT JOIN reviews r ON al.review_id = r.id AND al.type = 'review'
        LEFT JOIN playlists p ON al.playlist_id = p.id AND al.type = 'playlist_create'
        LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
        LEFT JOIN likes lk ON al.type = 'like' AND lk.review_id = al.review_id
        LEFT JOIN reviews lr ON lk.review_id = lr.id
        LEFT JOIN users lu ON lr.user_id = lu.id
        LEFT JOIN catalog_entries ce ON al.user_id = ce.user_id 
          AND al.igdb_id = ce.igdb_id 
          AND al.type = 'catalog_add'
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

    const items = result.recordset.map(item => ({
      ...item,
      playlist_cover_previews: item.playlist_cover_previews_json
        ? JSON.parse(item.playlist_cover_previews_json).map(c => c.cover_url)
        : [],
      playlist_cover_previews_json: undefined,
    }));

    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /feed/following 
router.get("/following", requireAuth, async (req, res) => {
  const page = parseInt(req.query.page) || 0;
  const offset = page * PAGE_SIZE;
  const VIRAL_THRESHOLD = 1;

  try {
    const pool = await getPool();
    const userId = await getUserId(pool, req.user.uid);

    // get followed tags as comma separated strings for STRING_SPLIT matching
    const tagResult = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .query(`
        SELECT
          STRING_AGG(CASE WHEN tag_type = 'genre' THEN tag_id END, ',') as genres,
          STRING_AGG(CASE WHEN tag_type = 'platform' THEN tag_id END, ',') as platforms,
          STRING_AGG(CASE WHEN tag_type = 'theme' THEN tag_id END, ',') as themes,
          STRING_AGG(CASE WHEN tag_type = 'keyword' THEN tag_id END, ',') as keywords,
          STRING_AGG(CASE WHEN tag_type = 'developer' THEN tag_id END, ',') as developers,
          STRING_AGG(CASE WHEN tag_type = 'franchise' THEN tag_id END, ',') as franchises
        FROM tag_follows
        WHERE user_id = @userId
      `);

    const tags = tagResult.recordset[0];

    // if no tags followed at all return empty
    if (!tags.genres && !tags.platforms && !tags.themes &&
        !tags.keywords && !tags.developers && !tags.franchises) {
      return res.json([]);
    }

    const genreList = tags.genres || '';
    const platformList = tags.platforms || '';
    const themeList = tags.themes || '';

    const result = await pool.request()
      .input("userId", sql.UniqueIdentifier, userId)
      .input("pageSize", sql.Int, PAGE_SIZE)
      .input("offset", sql.Int, offset)
      .input("viralThreshold", sql.Int, VIRAL_THRESHOLD)
      .input("genreList", sql.NVarChar, genreList)
      .input("platformList", sql.NVarChar, platformList)
      .input("themeList", sql.NVarChar, themeList)
      .query(`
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
          COALESCE(r.title, al.game_title) as review_game_title,
          COALESCE(r.cover_url, al.game_cover_url) as review_game_cover,
          p.title as playlist_title,
          p.id as playlist_id,
          (SELECT COUNT(*) FROM playlist_games WHERE playlist_id = p.id) as playlist_game_count,
          (
            SELECT TOP 4 cover_url
            FROM playlist_games
            WHERE playlist_id = p.id
            AND cover_url IS NOT NULL
            ORDER BY position ASC
            FOR JSON PATH
          ) as playlist_cover_previews_json,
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
            WHERE uf1.follower_id = @userId
            AND uf1.following_id = al.user_id
            AND EXISTS (
              SELECT 1 FROM user_follows uf2
              WHERE uf2.follower_id = al.user_id
              AND uf2.following_id = @userId
            )
          ) THEN 1 ELSE 0 END as is_friend
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        LEFT JOIN reviews r ON al.review_id = r.id
        LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
        LEFT JOIN playlists p ON al.playlist_id = p.id AND al.type = 'playlist_create'
        WHERE (
          -- match genres/platforms/themes tags
          (@genreList != '' AND EXISTS (
            SELECT 1 FROM STRING_SPLIT(al.game_genres, ',') sg
            WHERE sg.value IN (SELECT value FROM STRING_SPLIT(@genreList, ','))
          ))
          OR
          (@platformList != '' AND EXISTS (
            SELECT 1 FROM STRING_SPLIT(al.game_platforms, ',') sp
            WHERE sp.value IN (SELECT value FROM STRING_SPLIT(@platformList, ','))
          ))
          OR
          (@themeList != '' AND EXISTS (
            SELECT 1 FROM STRING_SPLIT(al.game_themes, ',') st
            WHERE st.value IN (SELECT value FROM STRING_SPLIT(@themeList, ','))
          ))
        )
        -- NEW: Ensure catalog_adds only show for mutual friends, never for viral Discovery
        AND (al.type != 'catalog_add' OR EXISTS (
            SELECT 1 FROM user_follows uf1
            WHERE uf1.follower_id = @userId
            AND uf1.following_id = al.user_id
            AND EXISTS (
              SELECT 1 FROM user_follows uf2
              WHERE uf2.follower_id = al.user_id
              AND uf2.following_id = @userId
            )
        ))
        AND (
          -- friends see everything including catalog adds
          EXISTS (
            SELECT 1 FROM user_follows uf1
            WHERE uf1.follower_id = @userId AND uf1.following_id = al.user_id
            AND EXISTS (
              SELECT 1 FROM user_follows uf2
              WHERE uf2.follower_id = al.user_id AND uf2.following_id = @userId
            )
          )
          OR
          -- non-friends only see reviews and guides if viral, never catalog adds
          (
            al.type != 'catalog_add'
            AND (
              (
                SELECT COUNT(*) FROM likes WHERE review_id = al.review_id
              ) + (
                SELECT COUNT(*) FROM replies WHERE review_id = al.review_id
              )
            ) >= @viralThreshold
          )
        )
        ORDER BY al.created_at DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    const items = result.recordset.map(item => ({
      ...item,
      playlist_cover_previews: item.playlist_cover_previews_json
        ? JSON.parse(item.playlist_cover_previews_json).map(c => c.cover_url)
        : [],
      playlist_cover_previews_json: undefined,
    }));

    res.json(items);
  } catch (err) {
    console.error("Following feed error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Helper: top rated games from the cosmos catalog, used by /feed/trending when
// there is no recent activity. Capped at TRENDING_LIMIT like the activity list.
async function getTopRatedGames(offset) {
  if (offset >= TRENDING_LIMIT) return [];
  const { resources } = await gamesContainer.items
    .query({
      query: `
        SELECT c.igdb_id, c.title, c.cover_url, c.total_rating,
        c.genres, c.platforms, c.release_date
        FROM c
        WHERE c.total_rating_count > 100
        ORDER BY c.total_rating DESC
        OFFSET @offset LIMIT @limit
      `,
      parameters: [
        { name: "@offset", value: offset },
        { name: "@limit", value: PAGE_SIZE },
      ],
    })
    .fetchAll();
  return resources.map(g => ({ ...g, macro_score: 0, trending_score: g.total_rating }));
}

const HYPED_UPCOMING_LIMIT = 10; // most hyped upcoming games added to trending
const HYPE_WEIGHT = 0.2;         // weight of hype score (0-100) in trending score
const HYPE_FULL_SCORE = 1000;    // hypes needed for the full hype score
const HYPE_CACHE_MS = 10 * 60 * 1000;
let hypeCache = { key: null, expiresAt: 0, value: null };

// Helper: hype score 0-100 on a log scale (10 hypes = 33, 100 = 67, 1000+ = 100)
function hypeScore(hypes) {
  if (!hypes) return 0;
  return Math.min(Math.log10(hypes + 1) / Math.log10(HYPE_FULL_SCORE + 1), 1) * 100;
}

// Helper: IGDB hype counts for the given games plus the most hyped upcoming
// games. Hype only adjusts trending, so an IGDB failure returns no hype data
// instead of failing the feed. Cached so paging doesn't re-query IGDB.
async function getHypes(igdbIds) {
  const ids = igdbIds.filter(id => /^\d+$/.test(id));
  const key = [...ids].sort().join(",");
  if (hypeCache.key === key && Date.now() < hypeCache.expiresAt) return hypeCache.value;

  const now = Math.floor(Date.now() / 1000);
  try {
    const [known, upcoming] = await Promise.all([
      ids.length > 0
        ? igdbQuery("games", `fields hypes; where id = (${ids.join(",")}) & hypes != null; limit ${ids.length};`)
        : [],
      igdbQuery("games", `fields hypes; where hypes != null & first_release_date > ${now}; sort hypes desc; limit ${HYPED_UPCOMING_LIMIT};`),
    ]);
    const hypeMap = {};
    [...known, ...upcoming].forEach(g => { hypeMap[String(g.id)] = g.hypes; });
    const value = { hypeMap, upcomingIds: upcoming.map(g => String(g.id)) };
    hypeCache = { key, expiresAt: Date.now() + HYPE_CACHE_MS, value };
    return value;
  } catch (err) {
    console.error("Trending: IGDB hype lookup failed:", err.message);
    return { hypeMap: {}, upcomingIds: [] };
  }
}

// GET /feed/trending
router.get("/trending", requireAuth, async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 0, 0);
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
        OFFSET 0 ROWS FETCH NEXT ${TRENDING_LIMIT} ROWS ONLY
      `);

    // candidates: games with recent macro activity plus the most hyped
    // upcoming games on IGDB
    const activityIds = activityResult.recordset.map(r => r.igdb_id);
    const { hypeMap, upcomingIds } = await getHypes(activityIds);
    const igdbIds = [...new Set([...activityIds, ...upcomingIds])];

    // fetch game details from cosmos for the candidates
    let games = [];
    if (igdbIds.length > 0) {
      ({ resources: games } = await gamesContainer.items
        .query({
          query: `
            SELECT c.igdb_id, c.title, c.cover_url, c.total_rating,
            c.genres, c.platforms, c.themes, c.developers, c.franchise, c.release_date
            FROM c WHERE c.igdb_id IN (${igdbIds.map((_, i) => `@id${i}`).join(',')})
          `,
          parameters: igdbIds.map((id, i) => ({ name: `@id${i}`, value: id })),
        })
        .fetchAll());
    }

    // nothing trending on Macro this week and no hype data from IGDB (or none
    // of those games are in the catalog): fall back to top rated games
    if (games.length === 0) {
      return res.json({
        type: "top_rated",
        games: await getTopRatedGames(offset),
        activity: [],
      });
    }

    // build score map
    const scoreMap = {};
    activityResult.recordset.forEach(r => {
      scoreMap[r.igdb_id] = r.macro_score;
    });

    // calculate trending score with hype and follow boost
    const trending = games.map(game => {
      const macroScore = scoreMap[game.igdb_id] || 0;
      const igdbScore = game.total_rating || 50;
      const hypes = hypeMap[game.igdb_id] || 0;

      const isFollowed = followed.some(f =>
        (f.tag_type === 'genre' && game.genres?.some(g => g.id === f.tag_id)) ||
        (f.tag_type === 'platform' && game.platforms?.some(p => p.id === f.tag_id)) ||
        (f.tag_type === 'theme' && game.themes?.some(t => t.id === f.tag_id)) ||
        (f.tag_type === 'developer' && game.developers?.some(d => d.id === f.tag_id)) ||
        (f.tag_type === 'franchise' && game.franchise?.id === f.tag_id)
      );

      const followBoost = isFollowed ? 1.3 : 1.0;
      const trendingScore =
        ((igdbScore * 0.4) + (macroScore * 0.6) + (hypeScore(hypes) * HYPE_WEIGHT)) * followBoost;

      return { ...game, macro_score: macroScore, hypes, trending_score: trendingScore };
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
          al.guide_id,
          g.title as guide_title,
          g.summary as guide_summary,
          g.game_title as guide_game_title,
          g.game_cover_url as guide_game_cover
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        LEFT JOIN reviews r ON al.review_id = r.id AND al.type = 'review'
        LEFT JOIN guides g ON al.guide_id = g.id AND al.type = 'guide_publish'
        WHERE al.igdb_id IN (${actParams})
        AND al.type IN ('review', 'guide_publish')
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
    console.error("Trending feed error:", err);
    res.status(500).json({ error: err.message });
  }
});

export default router;