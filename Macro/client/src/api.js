import { getToken } from "./auth";

const BASE_URL = import.meta.env.VITE_API_URL;

async function authHeaders() {
  const token = await getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Wake the API and database as soon as the site loads, so they're ready by the
// time the visitor signs in. 
export function warmUp() {
  fetch(`${BASE_URL}/warmup`).catch(() => {});
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: await authHeaders(),
  });
  if (!res.ok) throw apiError(res.status);
  return res.json();
}

function apiError(status, message) {
  const err = new Error(message || `API error: ${status}`);
  err.status = status;
  return err;
}

// Games
export const getGames = (search = "") => request(`/games?search=${encodeURIComponent(search)}`);
export const getGame = (id) => request(`/games/${id}`);
export const getAnticipatedGames = () => request("/games/anticipated");
export const getGameReviews = (igdbId) => request(`/games/${igdbId}/reviews`);

// Auth
export async function registerUser(username, displayName, token) {
  const res = await fetch(`${BASE_URL}/users/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ username, displayName }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw apiError(res.status, body.error);
  }
  return res.json();
}

// Users
export const getMe = () => request("/users/me");
export const getUser = (id) => request(`/users/${id}`);
export const updateMe = (data) =>
  request("/users/me", { method: "PATCH", body: JSON.stringify(data) });
export const getUserCatalog = (id) => request(`/users/${id}/catalog`);
export const getUserGenres = (id) => request(`/users/${id}/genres`);
export const getUserReviews = (id) => request(`/users/${id}/reviews`);
export const addToCatalog = (igdbId, status, playHours, title, coverUrl) =>
  request("/users/me/catalog", {
    method: "POST",
    body: JSON.stringify({ igdbId, status, playHours, title, coverUrl }),
  });


  export const updateCatalogEntry = (gameId, status, playHours) =>
  request(`/users/me/catalog/${gameId}`, {
    method: "PATCH",
    body: JSON.stringify({ status, playHours }),
  });

  export const removeCatalogEntry = (gameId) =>
    request(`/users/me/catalog/${gameId}`, { method: "DELETE" });


// Playlists
export const getPlaylists = (userId) => request(`/playlists/user/${userId}`);
export const createPlaylist = (title, description, visibility) =>
  request("/playlists", {
    method: "POST",
    body: JSON.stringify({ title, description, visibility }),
  });
export const getPlaylist = (id) => request(`/playlists/${id}`);
export const addGameToPlaylist = (playlistId, igdbId, position, title, coverUrl) =>
  request(`/playlists/${playlistId}/games`, {
    method: "POST",
    body: JSON.stringify({ igdbId, position, title, coverUrl }),
  });
export const updatePlaylist = (id, title, description, visibility) =>
  request(`/playlists/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title, description, visibility }),
  });
export const deletePlaylist = (id) =>
  request(`/playlists/${id}`, { method: "DELETE" });
export const removeGameFromPlaylist = (playlistId, gameId) =>
  request(`/playlists/${playlistId}/games/${gameId}`, { method: "DELETE" });

// Replies
export const postReply = (reviewId, body, parentReplyId = null) =>
  request(`/reviews/${reviewId}/replies`, {
    method: "POST",
    body: JSON.stringify({ body, parentReplyId }),
  });
export const getReviewReplies = (reviewId) =>
  request(`/reviews/${reviewId}/replies`);
export const likeReply = (id) =>
  request(`/replies/${id}/like`, { method: "POST" });
export const deleteReply = (id) =>
  request(`/replies/${id}`, { method: "DELETE" });


// Reviews
export const postReview = (igdbId, rating, body, title, coverUrl) =>
  request("/reviews", {
    method: "POST",
    body: JSON.stringify({ igdbId, rating, body, title, coverUrl }),
  });
export const updateReview = (id, rating, body) =>
  request(`/reviews/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ rating, body }),
  });
export const deleteReview = (id) =>
  request(`/reviews/${id}`, { method: "DELETE" });
export const likeReview = (id) =>
  request(`/reviews/${id}/like`, { method: "POST" });


//export const getReviewReplies = (id) => request(`/reviews/${id}/replies`);
/*
export const postReply = (reviewId, body, parentReplyId = null) =>
  request(`/reviews/${reviewId}/replies`, {
    method: "POST",
    body: JSON.stringify({ body, parentReplyId }),
  });
*/


// Friends
export const getFriends = () => request("/friends");
export const sendFriendRequest = (userId) =>
  request(`/friends/${userId}`, { method: "POST" });
export const respondToFriendRequest = (friendshipId, status) =>
  request(`/friends/${friendshipId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });

// Feed
export const getFriendsFeed = (page = 0) => request(`/feed/friends?page=${page}`);
export const getFollowingFeed = (page = 0) => request(`/feed/following?page=${page}`);
export const getTrendingFeed = (page = 0) => request(`/feed/trending?page=${page}`);


// Follows
export const getTagFollows = () => request("/follows/tags");
export const followTag = (tagType, tagId, tagName) =>
  request("/follows/tags", {
    method: "POST",
    body: JSON.stringify({ tagType, tagId, tagName }),
  });
export const unfollowTag = (tagType, tagId) =>
  request(`/follows/tags/${tagType}/${tagId}`, { method: "DELETE" });
export const followUser = (id) =>
  request(`/follows/user/${id}`, { method: "POST" });
export const unfollowUser = (id) =>
  request(`/follows/user/${id}`, { method: "DELETE" });
export const getFollowStatus = (userId) => request(`/follows/status/${userId}`);
export const getFollows = () => request("/follows");

// Guides
export const getGuides = (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return request(`/guides${query ? `?${query}` : ''}`);
};
export const getMyGuides = () => request("/guides/mine");
export const getGuide = (id) => request(`/guides/${id}`);
export const createGuide = (data) =>
  request("/guides", { method: "POST", body: JSON.stringify(data) });
export const updateGuide = (id, data) =>
  request(`/guides/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const saveGuideContent = (id, chapters) =>
  request(`/guides/${id}/content`, {
    method: "PATCH",
    body: JSON.stringify({ chapters }),
  });
export const deleteGuide = (id) =>
  request(`/guides/${id}`, { method: "DELETE" });
export const likeGuide = (id) =>
  request(`/guides/${id}/like`, { method: "POST" });
export const unlikeGuide = (id) =>
  request(`/guides/${id}/like`, { method: "DELETE" });
export const getGuideComments = (id) => request(`/guides/${id}/comments`);
export const postGuideComment = (id, body, parentCommentId = null) =>
  request(`/guides/${id}/comments`, {
    method: "POST",
    body: JSON.stringify({ body, parentCommentId }),
  });
export const updateGuideComment = (id, body) =>
  request(`/guides/comments/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
export const deleteGuideComment = (id) =>
  request(`/guides/comments/${id}`, { method: "DELETE" });

export const getGameGuides = (igdbId) =>
  request(`/guides?igdbId=${igdbId}`);


export async function uploadImage(file, purpose = "review") {
  const { uploadUrl, processedUrl } = await request("/upload/image", {
    method: "POST",
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      purpose,
    }),
  });  

  await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "x-ms-blob-type": "BlockBlob",
      "Content-Type": file.type,
    },
    body: file,
  });

  return processedUrl;
}