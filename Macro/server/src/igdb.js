import axios from "axios";



let cachedToken = null; // { value, expiresAt }
let pendingToken = null;

async function fetchToken() {
  const { data } = await axios.post(
    "https://id.twitch.tv/oauth2/token",
    new URLSearchParams({
      client_id: process.env.IGDB_CLIENT_ID,
      client_secret: process.env.IGDB_CLIENT_SECRET,
      grant_type: "client_credentials",
    }),
    { timeout: 10000 }
  );
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cachedToken.value;
}

async function getAccessToken() {
  if (!process.env.IGDB_CLIENT_SECRET) return process.env.IGDB_ACCESS_TOKEN;
  // renew a minute early so a token never expires mid-request
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.value;
  }
  // share one token request between concurrent callers
  if (!pendingToken) {
    pendingToken = fetchToken().finally(() => { pendingToken = null; });
  }
  return pendingToken;
}

// POST an apicalypse query to an IGDB endpoint, e.g. igdbQuery("games", "fields name; limit 5;")
export async function igdbQuery(endpoint, body) {
  const send = async () => {
    const { data } = await axios.post(`https://api.igdb.com/v4/${endpoint}`, body, {
      headers: {
        "Client-ID": process.env.IGDB_CLIENT_ID,
        "Authorization": `Bearer ${await getAccessToken()}`,
        "Content-Type": "text/plain",
      },
      timeout: 10000,
    });
    return data;
  };

  try {
    return await send();
  } catch (err) {
    // token revoked or expired early: get a new one and retry once
    if (err.response?.status === 401 && process.env.IGDB_CLIENT_SECRET) {
      cachedToken = null;
      return send();
    }
    throw err;
  }
}
