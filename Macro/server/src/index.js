import "dotenv/config";
import express from "express";
import cors from "cors";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import sql from "mssql";
import { CosmosClient } from "@azure/cosmos";

//  Firebase Admin 
initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});

//  Cosmos DB 
const cosmosClient = new CosmosClient({
  endpoint: process.env.COSMOS_ENDPOINT,
  key: process.env.COSMOS_KEY,
});
export const gamesContainer = cosmosClient
  .database("gamedb")
  .container("games");

//  SQL DB
// Azure SQL takes up to a minute to resume after idling
const SQL_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 15000, 15000, 15000];
const SQL_QUERY_TIMEOUT_MS = 60 * 1000; // the first queries after a resume are slow
const SQL_IDLE_CHECK_MS = 15 * 60 * 1000; // re-check the database after this long unused
const SQL_TRANSIENT_CODES = ["ETIMEOUT", "ESOCKET", "ECONNRESET", "ECONNCLOSED"];

let sqlPool = null;
let sqlLastUsed = 0;
let sqlWaking = null;

function isTransientSqlError(err) {
  const original = err?.originalError;
  const inner = original?.errors?.[0] ?? original;
  return Boolean(err?.isTransient || inner?.isTransient) ||
    SQL_TRANSIENT_CODES.includes(err?.code) ||
    // Azure SQL is still resuming
    /not currently available|acquire a connection/i.test(err?.message);
}

async function wakeSql() {
  for (let attempt = 0; ; attempt++) {
    try {
      if (!sqlPool) {
        const pool = new sql.ConnectionPool({
          ...sql.ConnectionPool.parseConnectionString(process.env.SQL_CONNECTION_STRING),
          requestTimeout: SQL_QUERY_TIMEOUT_MS,
        });
        pool.on("error", err => console.error("SQL pool error:", err.message));
        try {
          await pool.connect();
        } catch (err) {
          pool.close().catch(() => {});
          throw err;
        }
        sqlPool = pool;
      }
      await sqlPool.request().query("SELECT 1");
      return;
    } catch (err) {
      if (attempt >= SQL_RETRY_DELAYS_MS.length || !isTransientSqlError(err)) throw err;
      console.warn(`SQL not ready, retrying (${err.message})`);
      await new Promise(resolve => setTimeout(resolve, SQL_RETRY_DELAYS_MS[attempt]));
    }
  }
}

export async function getPool() {

  if (!sqlPool || Date.now() - sqlLastUsed > SQL_IDLE_CHECK_MS) {
    sqlWaking ??= wakeSql().finally(() => { sqlWaking = null; });
    await sqlWaking;
  }
  sqlLastUsed = Date.now();
  return sqlPool;
}

// Auth middleware 
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const token = authHeader.split("Bearer ")[1];
  try {
    const decoded = await getAuth().verifyIdToken(token);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

// Sets req.user when there's a valid token
export async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      req.user = await getAuth().verifyIdToken(authHeader.split("Bearer ")[1]);
    } catch {
      // treat as signed out
    }
  }
  next();
}

// App 
const app = express();
app.use(hideErrors);
app.use(express.json());
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:4173",
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",").map(o => o.trim()) : []),
];
app.use(cors({
  origin: (origin, callback) => {
    // allow server-to-server requests (no origin) and listed origins
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
}));


app.get("/health", (req, res) => res.json({ ok: true }));

app.use(limitVisitors);

app.get("/warmup", async (req, res) => {
  try {
    await getPool();
    res.json({ ok: true });
  } catch (err) {
    console.error("Warm-up failed:", err.message);
    res.status(503).json({ ok: false });
  }
});

// Routes
import gamesRouter from "./routes/games.js";
import usersRouter from "./routes/users.js";
import reviewsRouter from "./routes/reviews.js";
import { limitVisitors } from "./visitorLimit.js";
import { handleErrors, hideErrors } from "./hideErrors.js";
import repliesRouter from "./routes/replies.js";
import playlistsRouter from "./routes/playlists.js";
import feedRouter from "./routes/feed.js";
import followsRouter from "./routes/follows.js";
import guidesRouter from "./routes/guides.js";
import uploadRouter from "./routes/upload.js";
import notificationsRouter from "./routes/notifications.js";
import { keepNicknamesFresh } from "./gameSearch.js";
import { keepCatalogFresh } from "./catalogUpdate.js";
 

app.use("/guides", guidesRouter);

app.use("/games", gamesRouter);
app.use("/users", usersRouter);
app.use("/reviews", reviewsRouter);
app.use("/replies", repliesRouter);
app.use("/playlists", playlistsRouter);
app.use("/feed", feedRouter);
app.use("/follows", followsRouter);
app.use("/upload", uploadRouter);
app.use("/notifications", notificationsRouter);

keepNicknamesFresh();
keepCatalogFresh(gamesContainer);

app.use(handleErrors);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));