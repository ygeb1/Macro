import express from "express";
import sql from "mssql";
import { getPool, requireAuth, optionalAuth, gamesContainer } from "../index.js";
import { igdbQuery } from "../igdb.js";
import { canSee } from "../privacy.js";

const router = express.Router();
const PAGE_SIZE = 10;
const THREAD_REPLIES = 2; // replies shown under a post in For You
const TRENDING_LIMIT = 50; // max games ranked by /feed/trending
const TRENDING_PAGE_SIZE = 24; // games per page
const UPCOMING_LIMIT = 24; // games in the upcoming carousel
const CAROUSEL_ACTIVITY_LIMIT = 10; // feed items under each home carousel
const ACTIVITY_PER_GAME = 3; // feed items per game before filling up
const POPULAR_PLAYLISTS = 6; // playlists on the home page
const POPULAR_PLAYLIST_GAMES = 2; // games a playlist needs to be there
const MAX_PLAYLIST_TAGS = 120; // fits the database column

// Helper: get user id from firebase uid 
async function getUserId(pool, firebaseUid) {
  const result = await pool.request()
    .input("firebaseUid", sql.NVarChar, firebaseUid)
    .query("SELECT id FROM users WHERE firebase_uid = @firebaseUid");
  return result.recordset[0]?.id;
}

// Helper: the game fields logActivity stores
export async function getGameActivityFields(igdbId) {
  try {
    const { resource: game } = await gamesContainer.item(igdbId, igdbId).read();
    if (!game) return {};
    return {
      gameGenres: game.genres?.map(g => g.id).join(","),
      gamePlatforms: game.platforms?.map(p => p.id).join(","),
      gameThemes: game.themes?.map(t => t.id).join(","),
      gameTitle: game.title,
      gameCoverUrl: game.cover_url,
    };
  } catch (err) {
    console.error("Game lookup for activity failed:", err.message);
    return {};
  }
}

const REVIEW_COLUMNS = `
          r.body as review_body,
          r.rating as review_rating,
          COALESCE(r.title, al.game_title, ce.title) as review_game_title,
          COALESCE(r.cover_url, al.game_cover_url, ce.cover_url) as review_game_cover,
          ru.username as review_author_username,
          ru.display_name as review_author_display_name,
          ru.avatar_url as review_author_avatar_url,
          rep.body as reply_body`;
const REVIEW_JOINS = `
        LEFT JOIN reviews r ON al.review_id = r.id
        LEFT JOIN users ru ON r.user_id = ru.id
        LEFT JOIN replies rep ON al.reply_id = rep.id`;
// The catalog entry an add is about, unless it was removed
const CATALOG_JOIN = `
        OUTER APPLY (
          SELECT TOP 1 id, title, cover_url FROM catalog_entries
          WHERE al.type = 'catalog_add' AND user_id = al.user_id AND igdb_id = al.igdb_id
        ) ce`;
const GUIDE_COLUMNS = `
          g.title as guide_title,
          g.summary as guide_summary,
          g.game_title as guide_game_title,
          g.game_cover_url as guide_game_cover,
          ga.username as guide_author_username,
          ga.display_name as guide_author_display_name,
          ga.avatar_url as guide_author_avatar_url,
          gc.body as guide_comment_body`;
const GUIDE_JOINS = `
        LEFT JOIN guides g ON al.guide_id = g.id
        LEFT JOIN users ga ON g.author_id = ga.id
        LEFT JOIN guide_comments gc ON al.type = 'guide_comment' AND al.reply_id = gc.id`;
// Likes, replies and comments from people other than the author
const ENGAGEMENT = `(
            (SELECT COUNT(*) FROM likes WHERE review_id = al.review_id AND user_id != r.user_id)
            + (SELECT COUNT(*) FROM replies WHERE review_id = al.review_id AND user_id != r.user_id)
            + (SELECT COUNT(*) FROM likes WHERE playlist_id = al.playlist_id AND user_id != p.user_id)
            + (SELECT COUNT(*) FROM guide_likes WHERE guide_id = al.guide_id AND user_id != g.author_id)
            + (SELECT COUNT(*) FROM guide_comments WHERE guide_id = al.guide_id AND user_id != g.author_id)
          )`;
const VISIBLE_ITEMS = `
        (al.type != 'like' OR r.id IS NOT NULL)
        AND (al.type != 'reply' OR rep.id IS NOT NULL)
        AND (al.type != 'catalog_add' OR ce.id IS NOT NULL)
        AND (al.guide_id IS NULL OR (g.visibility = 'public' AND ${canSee("ga", "@userId")}))
        AND (al.type != 'guide_comment' OR gc.id IS NOT NULL)
        AND ${canSee("u", "@userId")}
        AND (ru.id IS NULL OR ${canSee("ru", "@userId")})`;
const PLAYLIST_COLUMNS = `
          p.title as playlist_title,
          p.id as playlist_id,
          (SELECT COUNT(*) FROM playlist_games WHERE playlist_id = p.id) as playlist_game_count,
          (
            SELECT TOP 4 cover_url
            FROM playlist_games
            WHERE playlist_id = p.id
            AND cover_url IS NOT NULL
            ORDER BY position ASC, added_at ASC
            FOR JSON PATH
          ) as playlist_cover_previews_json`;
const VISIBLE_PLAYLISTS = `
        (al.playlist_id IS NULL OR p.visibility = 'public')`;

function withCoverPreviews({ playlist_cover_previews_json: json, ...item }) {
  return {
    ...item,
    playlist_cover_previews: json ? JSON.parse(json).map(c => c.cover_url) : [],
  };
}

// Helper: log activity
// A failure here shouldn't fail the action itself
export async function logActivity(pool, {
  userId, type, igdbId, reviewId, replyId,
  playlistId, guideId,
  gameGenres, gamePlatforms, gameThemes,
  gameTitle, gameCoverUrl,
}) {
  try {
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
  } catch (err) {
    console.error("Activity logging failed:", err.message);
  }
}

// Helper: keep the one feed item a playlist has up to date
// Adding games moves it back to the top once a day
export async function updatePlaylistActivity(pool, playlistId, { gameAdded }) {
  try {
    const { recordset } = await pool.request()
      .input("playlistId", sql.UniqueIdentifier, playlistId)
      .query("SELECT DISTINCT igdb_id FROM playlist_games WHERE playlist_id = @playlistId");
    if (recordset.length === 0) {
      await pool.request()
        .input("playlistId", sql.UniqueIdentifier, playlistId)
        .query("DELETE FROM activity_log WHERE playlist_id = @playlistId");
      return;
    }

    const { resources: games } = await gamesContainer.items
      .query({
        query: `SELECT c.genres, c.platforms, c.themes FROM c WHERE c.igdb_id IN (${recordset.map((_, i) => `@id${i}`).join(",")})`,
        parameters: recordset.map((row, i) => ({ name: `@id${i}`, value: row.igdb_id })),
      })
      .fetchAll();
    const tags = field =>
      [...new Set(games.flatMap(game => game[field]?.map(tag => tag.id) || []))]
        .slice(0, MAX_PLAYLIST_TAGS)
        .join(",") || null;

    await pool.request()
      .input("playlistId", sql.UniqueIdentifier, playlistId)
      .input("gameAdded", sql.Bit, gameAdded)
      .input("genres", sql.NVarChar, tags("genres"))
      .input("platforms", sql.NVarChar, tags("platforms"))
      .input("themes", sql.NVarChar, tags("themes"))
      .query(`
        DECLARE @yesterday DATETIME2 = DATEADD(day, -1, GETUTCDATE());

        UPDATE activity_log
        SET game_genres = @genres, game_platforms = @platforms, game_themes = @themes,
            type = CASE WHEN @gameAdded = 1 AND created_at < @yesterday THEN 'playlist_update' ELSE type END,
            created_at = CASE WHEN @gameAdded = 1 AND created_at < @yesterday THEN GETUTCDATE() ELSE created_at END
        WHERE playlist_id = @playlistId;

        IF @@ROWCOUNT = 0 AND @gameAdded = 1
        INSERT INTO activity_log (user_id, type, playlist_id, game_genres, game_platforms, game_themes)
        SELECT user_id,
          CASE WHEN created_at < @yesterday THEN 'playlist_update' ELSE 'playlist_create' END,
          id, @genres, @platforms, @themes
        FROM playlists WHERE id = @playlistId;
      `);
  } catch (err) {
    console.error("Playlist activity failed:", err.message);
  }
}

// Helper: the most liked public playlists
async function getPopularPlaylists(pool, userId) {
  const { recordset } = await pool.request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
        SELECT TOP ${POPULAR_PLAYLISTS} p.id, p.title, p.description, u.username, u.display_name,
          (SELECT COUNT(*) FROM likes WHERE playlist_id = p.id) as like_count,
          ${PLAYLIST_COLUMNS}
        FROM playlists p
        JOIN users u ON p.user_id = u.id
        WHERE p.visibility = 'public'
        AND ${canSee("u", "@userId")}
        AND (SELECT COUNT(DISTINCT igdb_id) FROM playlist_games WHERE playlist_id = p.id) >= ${POPULAR_PLAYLIST_GAMES}
        ORDER BY like_count DESC,
          (SELECT MAX(added_at) FROM playlist_games WHERE playlist_id = p.id) DESC
      `);
  return recordset.map(withCoverPreviews).map(p => ({
    id: p.id,
    title: p.title,
    description: p.description,
    username: p.username,
    display_name: p.display_name,
    like_count: p.like_count,
    game_count: p.playlist_game_count,
    cover_previews: p.playlist_cover_previews,
  }));
}

// Helper: latest activity on the given games
async function getGamesActivity(pool, userId, gameIds) {
  if (gameIds.length === 0) return [];

  const request = pool.request().input("userId", sql.UniqueIdentifier, userId);
  gameIds.forEach((id, i) => request.input(`gid${i}`, sql.NVarChar, id));

  const result = await request.query(`
        SELECT * FROM (
        SELECT TOP ${CAROUSEL_ACTIVITY_LIMIT} * FROM (
        SELECT
          ROW_NUMBER() OVER (PARTITION BY al.igdb_id ORDER BY al.created_at DESC) as game_rank,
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
          ${REVIEW_COLUMNS},
          ${GUIDE_COLUMNS}
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        ${REVIEW_JOINS}
        ${CATALOG_JOIN}
        ${GUIDE_JOINS}
        WHERE al.igdb_id IN (${gameIds.map((_, i) => `@gid${i}`).join(",")})
        AND al.type IN ('review', 'reply', 'guide_publish', 'guide_comment', 'catalog_add')
        AND ${VISIBLE_ITEMS}
        AND (al.type != 'review' OR r.id IS NOT NULL)
        AND (al.type != 'catalog_add' OR (
          EXISTS (SELECT 1 FROM user_follows WHERE follower_id = @userId AND following_id = al.user_id)
          AND EXISTS (SELECT 1 FROM user_follows WHERE follower_id = al.user_id AND following_id = @userId)
        ))
        ) ranked
        ORDER BY CASE WHEN game_rank <= ${ACTIVITY_PER_GAME} THEN 0 ELSE 1 END, created_at DESC
        ) picked
        ORDER BY created_at DESC
      `);
  return result.recordset;
}

// GET /feed/following
// Everything the people someone follows do
router.get("/following", requireAuth, async (req, res) => {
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
          al.guide_id,
          al.created_at,
          u.id as actor_id,
          u.username as actor_username,
          u.display_name as actor_display_name,
          u.avatar_url as actor_avatar_url,
          ${REVIEW_COLUMNS},
          ${GUIDE_COLUMNS},
          ${PLAYLIST_COLUMNS}
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        ${REVIEW_JOINS}
        ${CATALOG_JOIN}
        LEFT JOIN playlists p ON al.playlist_id = p.id
        ${GUIDE_JOINS}
        WHERE al.user_id IN (SELECT following_id FROM user_follows WHERE follower_id = @userId)
        AND ${VISIBLE_ITEMS}
        AND ${VISIBLE_PLAYLISTS}
        ORDER BY al.created_at DESC
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    res.json(result.recordset.map(withCoverPreviews));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: the newest replies on each post, keyed by review or guide id
async function getThreads(pool, userId, items) {
  const threads = new Map();
  const postIds = items.filter(item => item.reply_id).map(item => item.review_id || item.guide_id);
  if (postIds.length === 0) return threads;

  const result = await pool.request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("postIds", sql.NVarChar, postIds.join(","))
    .input("limit", sql.Int, THREAD_REPLIES)
    .query(`
      SELECT * FROM (
        SELECT
          t.id, t.post_id, t.body, t.created_at,
          u.username, u.display_name, u.avatar_url,
          ROW_NUMBER() OVER (PARTITION BY t.post_id ORDER BY t.created_at DESC, t.id) as reply_rank,
          COUNT(*) OVER (PARTITION BY t.post_id) as reply_count,
          -- Counts each person once
          CAST(DENSE_RANK() OVER (PARTITION BY t.post_id ORDER BY t.user_id)
            + DENSE_RANK() OVER (PARTITION BY t.post_id ORDER BY t.user_id DESC) - 1 as int) as people_count
        FROM (
          SELECT id, review_id as post_id, user_id, body, created_at FROM replies
          UNION ALL
          SELECT id, guide_id, user_id, body, created_at FROM guide_comments
        ) t
        JOIN users u ON t.user_id = u.id
        WHERE t.post_id IN (SELECT CAST(value as uniqueidentifier) FROM STRING_SPLIT(@postIds, ','))
        AND t.user_id != @userId
        AND ${canSee("u", "@userId")}
      ) ranked
      WHERE reply_rank <= @limit
      ORDER BY reply_rank DESC
    `);

  for (const { post_id, reply_rank: _rank, reply_count, people_count, ...reply } of result.recordset) {
    if (!threads.has(post_id)) threads.set(post_id, { reply_count, people_count, replies: [] });
    threads.get(post_id).replies.push(reply);
  }
  return threads;
}

// GET /feed/for-you
// Posts that match the tags someone follows, with their newest replies
router.get("/for-you", requireAuth, async (req, res) => {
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
        SELECT * FROM (
        SELECT
          -- The newest reply stands for its post, then the post itself
          ROW_NUMBER() OVER (
            PARTITION BY COALESCE(al.review_id, al.guide_id, al.id)
            ORDER BY CASE WHEN al.type IN ('reply', 'guide_comment') THEN 0 ELSE 1 END, al.created_at DESC, al.id
          ) as post_rank,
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
          ${REVIEW_COLUMNS},
          ${PLAYLIST_COLUMNS},
          ${GUIDE_COLUMNS}
        FROM activity_log al
        JOIN users u ON al.user_id = u.id
        ${REVIEW_JOINS}
        ${CATALOG_JOIN}
        ${GUIDE_JOINS}
        LEFT JOIN playlists p ON al.playlist_id = p.id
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
        AND al.type IN ('review', 'reply', 'guide_publish', 'guide_comment', 'playlist_create', 'playlist_update')
        AND al.user_id != @userId
        AND ${VISIBLE_ITEMS}
        AND ${VISIBLE_PLAYLISTS}
        -- Posts from people they don't follow need some engagement
        AND (
          EXISTS (SELECT 1 FROM user_follows WHERE follower_id = @userId AND following_id = al.user_id)
          OR ${ENGAGEMENT} >= @viralThreshold
        )
        ) items
        WHERE post_rank = 1
        ORDER BY created_at DESC, id
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
      `);

    const threads = await getThreads(pool, userId, result.recordset);
    res.json(result.recordset.map(({ post_rank: _rank, ...item }) => ({
      ...withCoverPreviews(item),
      thread: threads.get(item.reply_id && (item.review_id || item.guide_id)),
    })));
  } catch (err) {
    console.error("For You feed error:", err);
    res.status(500).json({ error: err.message });
  }
});

const TOP_RATED_MONTHS = 2;       // how recent a release must be
const TOP_RATED_MIN_RATINGS = 10; // ratings needed to qualify
const TOP_RATED_MIN_SCORE = 70;
const TOP_RATED_CACHE_MS = 10 * 60 * 1000;
let topRatedCache = { expiresAt: 0, games: [] };

function igdbImage(url, size) {
  return url ? `https:${url.replace("t_thumb", size)}` : null;
}

// Helper: top rated new releases from IGDB
async function getTopRatedGames() {
  if (Date.now() < topRatedCache.expiresAt) return topRatedCache.games;

  const since = new Date();
  since.setMonth(since.getMonth() - TOP_RATED_MONTHS);
  const from = Math.floor(since.getTime() / 1000);
  const now = Math.floor(Date.now() / 1000);

  try {
    const rated = await igdbQuery("games", `
      fields name, summary, total_rating, first_release_date, release_dates.date, release_dates.human,
        cover.url, screenshots.url, genres.name;
      where first_release_date >= ${from} & first_release_date <= ${now}
        & total_rating_count >= ${TOP_RATED_MIN_RATINGS} & total_rating >= ${TOP_RATED_MIN_SCORE}
        & version_parent = null;
      sort total_rating desc;
      limit 100;`);

    let inCatalog = new Set();
    if (rated.length > 0) {
      const { resources } = await gamesContainer.items
        .query({
          query: `SELECT VALUE c.igdb_id FROM c WHERE c.igdb_id IN (${rated.map((_, i) => `@id${i}`).join(",")})`,
          parameters: rated.map((g, i) => ({ name: `@id${i}`, value: String(g.id) })),
        })
        .fetchAll();
      inCatalog = new Set(resources);
    }

    const games = rated
      .filter(g => inCatalog.has(String(g.id)))
      .slice(0, TRENDING_PAGE_SIZE)
      .map(g => ({
        igdb_id: String(g.id),
        title: g.name,
        summary: g.summary || null,
        cover_url: igdbImage(g.cover?.url, "t_cover_big"),
        screenshots: g.screenshots?.map(s => igdbImage(s.url, "t_screenshot_big")).filter(Boolean) || [],
        genres: g.genres?.map(genre => ({ id: String(genre.id), name: genre.name })) || [],
        release_date: g.first_release_date,
        release_label: releaseLabel(g),
        total_rating: g.total_rating,
        macro_score: 0,
        trending_score: g.total_rating,
      }));
    topRatedCache = { expiresAt: Date.now() + TOP_RATED_CACHE_MS, games };
  } catch (err) {
    console.error("Trending: top rated lookup failed:", err.message);
  }
  return topRatedCache.games;
}


const HYPED_UPCOMING_LIMIT = 60;
const HYPE_WEIGHT = 0.2;         // weight of hype score (0-100) in trending score
const HYPE_FULL_SCORE = 1000;    // hypes needed for the full hype score
const HYPE_CACHE_MS = 10 * 60 * 1000;
let liveCache = { key: null, expiresAt: 0, value: null };

// Helper: hype score 0-100 on a log scale (10 hypes = 33, 100 = 67, 1000+ = 100)
function hypeScore(hypes) {
  if (!hypes) return 0;
  return Math.min(Math.log10(hypes + 1) / Math.log10(HYPE_FULL_SCORE + 1), 1) * 100;
}

const POPULARITY_WEIGHT = 0.4; // weight of popularity in trending score
const POPULAR_LIMIT = 12;      // popular games ranked in trending
const POPULAR_MONTHS = 12;     // how recent a popular game must be
const EARLY_STATUSES = [2, 3, 4]; // IGDB's alpha, beta and early access
const POPULARITY_DEPTH = 500;  // games per signal to look up
const POPULARITY_CACHE_MS = 60 * 60 * 1000;
// weight of each IGDB PopScore signal
const POPULARITY_SIGNALS = {
  1: 0.4,  // IGDB page visits
  2: 0.3,  // IGDB "want to play"
  34: 0.3, // Twitch hours watched today
};
let popularityCache = { expiresAt: 0, value: {} };

// Helper: the most popular games on IGDB
async function getPopularity() {
  if (Date.now() < popularityCache.expiresAt) return popularityCache.value;
  try {
    const signals = await igdbQuery("multiquery", Object.keys(POPULARITY_SIGNALS).map(type => `
      query popularity_primitives "${type}" {
        fields game_id, value; where popularity_type = ${type}; sort value desc; limit ${POPULARITY_DEPTH};
      };`).join(""));

    const totals = {};
    signals.forEach(({ name, result }) => {
      result?.forEach(({ game_id, value }) => {
        totals[game_id] ??= { score: 0, signals: 0 };
        totals[game_id].score += (value / result[0].value) * 100 * POPULARITY_SIGNALS[name];
        totals[game_id].signals += 1;
      });
    });
    const value = Object.fromEntries(
      Object.entries(totals)
        .filter(([, t]) => t.signals >= 2)
        .map(([id, t]) => [id, t.score])
    );
    popularityCache = { expiresAt: Date.now() + POPULARITY_CACHE_MS, value };
  } catch (err) {
    console.error("Trending: IGDB popularity lookup failed:", err.message);
  }
  return popularityCache.value;
}

function releaseLabel(game) {
  return game.release_dates?.find(d => d.date === game.first_release_date)?.human || null;
}

// Helper: live IGDB details for the given and most hyped games
async function getLiveDetails(igdbIds) {
  const ids = igdbIds.filter(id => /^\d+$/.test(id));
  const key = [...ids].sort().join(",");
  if (liveCache.key === key && Date.now() < liveCache.expiresAt) return liveCache.value;

  const now = Math.floor(Date.now() / 1000);
  const fields = "fields hypes, total_rating, game_status, version_parent, first_release_date, release_dates.date, release_dates.human;";
  try {
    const [known, upcoming] = await Promise.all([
      ids.length > 0
        ? igdbQuery("games", `${fields} where id = (${ids.join(",")}); limit ${ids.length};`)
        : [],
      igdbQuery("games", `${fields} where hypes != null & first_release_date > ${now}; sort hypes desc; limit ${HYPED_UPCOMING_LIMIT};`),
    ]);
    const liveMap = {};
    [...known, ...upcoming].forEach(g => {
      const released = g.first_release_date && g.first_release_date <= now;
      liveMap[String(g.id)] = {
        //stops counting hype once a game is out
        hypes: released ? 0 : g.hypes || 0,
        total_rating: g.total_rating,
        is_early: EARLY_STATUSES.includes(g.game_status),
        is_edition: Boolean(g.version_parent),
        release_date: g.first_release_date,
        release_label: releaseLabel(g),
      };
    });
    const value = { liveMap, upcomingIds: upcoming.map(g => String(g.id)) };
    liveCache = { key, expiresAt: Date.now() + HYPE_CACHE_MS, value };
    return value;
  } catch (err) {
    console.error("Trending: IGDB live details lookup failed:", err.message);
    return { liveMap: {}, upcomingIds: [] };
  }
}

// GET /feed/trending
// Returns the games and activity for both home carousels, and popular playlists
router.get("/trending", optionalAuth, async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 0, 0);
  const offset = page * TRENDING_PAGE_SIZE;

  try {
    const pool = await getPool();
    const userId = req.user ? await getUserId(pool, req.user.uid) : null;
    const playlists = page === 0 ? await getPopularPlaylists(pool, userId) : [];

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
          SUM(CASE WHEN type IN ('like', 'guide_like') THEN 2 ELSE 0 END) +
          SUM(CASE WHEN type IN ('reply', 'guide_comment') THEN 1 ELSE 0 END) +
          SUM(CASE WHEN type = 'guide_publish' THEN 8 ELSE 0 END) as macro_score
        FROM activity_log
        WHERE created_at > DATEADD(day, -7, GETUTCDATE())
        AND igdb_id IS NOT NULL
        GROUP BY igdb_id
        ORDER BY macro_score DESC
        OFFSET 0 ROWS FETCH NEXT ${TRENDING_LIMIT} ROWS ONLY
      `);

    // games to rank
    const activityIds = activityResult.recordset.map(r => r.igdb_id);
    const popularity = await getPopularity();
    const knownIds = [...new Set([...activityIds, ...Object.keys(popularity)])];
    const { liveMap, upcomingIds } = await getLiveDetails(knownIds);
    const igdbIds = [...new Set([...knownIds, ...upcomingIds])];

    // fetch game details from cosmos for the candidates
    let games = [];
    if (igdbIds.length > 0) {
      ({ resources: games } = await gamesContainer.items
        .query({
          query: `
            SELECT c.igdb_id, c.title, c.cover_url, c.total_rating,
            c.genres, c.platforms, c.themes, c.developers, c.franchise, c.release_date,
            c.summary, c.screenshots
            FROM c WHERE c.igdb_id IN (${igdbIds.map((_, i) => `@id${i}`).join(',')})
          `,
          parameters: igdbIds.map((id, i) => ({ name: `@id${i}`, value: id })),
        })
        .fetchAll());
    }

    // fall back to top rated new releases
    if (games.length === 0) {
      const topRated = page === 0 ? await getTopRatedGames() : [];
      return res.json({
        type: "top_rated",
        games: topRated,
        activity: await getGamesActivity(pool, userId, topRated.map(g => g.igdb_id)),
        upcoming: [],
        upcomingActivity: [],
        playlists,
      });
    }

    // build score map
    const scoreMap = {};
    activityResult.recordset.forEach(r => {
      scoreMap[r.igdb_id] = r.macro_score;
    });

    // calculate trending score, without special editions
    const ranked = games.filter(game => !liveMap[game.igdb_id]?.is_edition).map(game => {
      const macroScore = scoreMap[game.igdb_id] || 0;
      const live = liveMap[game.igdb_id];
      const totalRating = live?.total_rating || game.total_rating;
      const igdbScore = totalRating || 50;
      const hypes = live?.hypes || 0;
      const popularityScore = popularity[game.igdb_id] || 0;

      const isFollowed = followed.some(f =>
        (f.tag_type === 'genre' && game.genres?.some(g => g.id === f.tag_id)) ||
        (f.tag_type === 'platform' && game.platforms?.some(p => p.id === f.tag_id)) ||
        (f.tag_type === 'theme' && game.themes?.some(t => t.id === f.tag_id)) ||
        (f.tag_type === 'developer' && game.developers?.some(d => d.id === f.tag_id)) ||
        (f.tag_type === 'franchise' && game.franchise?.id === f.tag_id)
      );

      const followBoost = isFollowed ? 1.3 : 1.0;
      const trendingScore =
        ((igdbScore * 0.4) + (macroScore * 0.6) + (hypeScore(hypes) * HYPE_WEIGHT) +
          (popularityScore * POPULARITY_WEIGHT)) * followBoost;

      return {
        ...game,
        total_rating: totalRating,
        // delayed games can lose their date
        release_date: live ? live.release_date : game.release_date,
        release_label: live?.release_label,
        macro_score: macroScore,
        hypes,
        trending_score: trendingScore,
      };
    })
    .sort((a, b) => b.trending_score - a.trending_score);

    const now = Math.floor(Date.now() / 1000);
    const released = ranked.filter(g => !(g.release_date > now));
    const upcoming = page === 0
      ? ranked.filter(g => g.release_date > now).slice(0, UPCOMING_LIMIT)
      : [];

    // popular games that are recent or still in early access
    const since = new Date();
    since.setMonth(since.getMonth() - POPULAR_MONTHS);
    const popularSince = Math.floor(since.getTime() / 1000);
    const popular = released
      .filter(g => popularity[g.igdb_id] &&
        (g.release_date >= popularSince || liveMap[g.igdb_id]?.is_early))
      .sort((a, b) => popularity[b.igdb_id] - popularity[a.igdb_id]);
    const topPopular = new Set(popular.slice(0, POPULAR_LIMIT).map(g => g.igdb_id));
    const isTrending = g => g.igdb_id in scoreMap || topPopular.has(g.igdb_id);
    const trending = released.filter(isTrending).slice(offset, offset + TRENDING_PAGE_SIZE);

    // fill the rest of the first page
    let newReleases = [];
    let morePopular = [];
    if (page === 0 && trending.length < TRENDING_PAGE_SIZE) {
      const shown = new Set(trending.map(g => g.igdb_id));
      newReleases = (await getTopRatedGames())
        .filter(g => !shown.has(g.igdb_id))
        .slice(0, TRENDING_PAGE_SIZE - trending.length);
      newReleases.forEach(g => shown.add(g.igdb_id));
      morePopular = popular
        .filter(g => !shown.has(g.igdb_id))
        .slice(0, TRENDING_PAGE_SIZE - shown.size);
    }

    const carouselGames = [...trending, ...newReleases, ...morePopular];
    const [activity, upcomingActivity] = await Promise.all([
      getGamesActivity(pool, userId, carouselGames.map(g => g.igdb_id)),
      getGamesActivity(pool, userId, upcoming.map(g => g.igdb_id)),
    ]);

    let type = "trending";
    if (newReleases.length > 0) type = trending.length > 0 ? "mixed" : "top_rated";

    res.json({
      type,
      games: carouselGames,
      activity,
      upcoming,
      upcomingActivity,
      playlists,
    });
  } catch (err) {
    console.error("Trending feed error:", err);
    res.status(500).json({ error: err.message });
  }
});

export default router;