import { optionalAuth } from "./index.js";
import { getVisitor, isDeployed, isInternal } from "./visitorAddress.js";

const WINDOW_MS = 5 * 60 * 1000;
const SIGNED_OUT_LIMIT = 300; // requests per window
const SIGNED_IN_LIMIT = 1500;
const MAX_VISITORS = 50000; // visitors to remember per window

let counts = new Map();
let blocked = new Set();
let windowEnd = Date.now() + WINDOW_MS;

// Visitors who went over the limit stay blocked until they slow down
function startWindow() {
  blocked = new Set([...counts].filter(([, count]) => count > SIGNED_OUT_LIMIT).map(([visitor]) => visitor));
  counts = new Map();
  windowEnd = Date.now() + WINDOW_MS;
}

export async function limitVisitors(req, res, next) {
  if (Date.now() >= windowEnd) startWindow();
  const visitor = getVisitor(req);
  if (isDeployed && isInternal(visitor)) return next();
  if (!counts.has(visitor) && counts.size >= MAX_VISITORS) return next();

  const count = (counts.get(visitor) || 0) + 1;
  counts.set(visitor, count);
  if (count <= SIGNED_OUT_LIMIT && !blocked.has(visitor)) return next();

  if (count <= SIGNED_IN_LIMIT) {
    await optionalAuth(req, res, () => {});
    if (req.user) return next();
  }
  res.set("Retry-After", Math.ceil((windowEnd - Date.now()) / 1000));
  res.status(429).json({ error: "Too many requests. Wait a few minutes and try again." });
}
