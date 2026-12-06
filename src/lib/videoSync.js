/** Shared video serialization guard. No network, identity or storage implementation here. */
export function isPublicVideo(video) {
  if (!video || typeof video.id !== "string" || !video.id.trim() || video.public !== true) return false;
  if (typeof video.videoUrl !== "string") return false;
  if (video.videoStatus === "available_as_motion_svg") return false;
  if (/\.svg(?:$|[?#])/i.test(video.videoUrl)) return false;
  try {
    const url = new URL(video.videoUrl);
    if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) return false;
    const path = url.pathname.toLowerCase();
    // First-party media proxy: /api/og?mode=media&path=<kind>/<id>/<file.mp4>
    const proxied = path === "/api/og" && url.searchParams.get("mode") === "media" ? String(url.searchParams.get("path") || "").toLowerCase() : "";
    const isVideoFile = /\.(mp4|webm|mov|m4v|ogv)$/.test(path) || /^(reels|ugc)\/[a-z0-9_-]+\/[a-z0-9_-]+\.(mp4|webm)$/.test(proxied);
    const isKnownVideoHost = /(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)vimeo\.com$/.test(url.hostname);
    return isVideoFile || isKnownVideoHost;
  } catch {
    return false;
  }
}

export function publicVideos(value) {
  return Array.isArray(value) ? value.filter(isPublicVideo) : [];
}

/** Final write boundary: never publish local blob/data URLs or private drafts. */
export async function writePublicVideos(storage, key, videos) {
  const publishable = publicVideos(videos);
  // An empty/private-only snapshot is not permission to erase a shared feed.
  if (!publishable.length) return { written: false, count: 0 };
  await storage.set(key, publishable, true);
  return { written: true, count: publishable.length };
}

/**
 * Who may mirror the shared reels list to the cloud (the owner, 4.12: "everything connected, no failures"). A
 * signed-in creator (a Supabase session on this device) or the unlocked admin panel may; a shopper only reads it.
 * Until 4.12 every visitor's browser wrote its local list back on load: a returning visitor's old list (up to 60
 * reels, ~38 KB) carried reels an audit had taken down, the server refused it (401, "rejected 44"), and the
 * visitor kept seeing them. Pure: the caller passes the storage keys it sees and whether the admin token is set.
 */
export function hasWriterSession(localKeys = [], adminToken = false) {
  if (adminToken) return true;
  return (Array.isArray(localKeys) ? localKeys : []).some((k) => /^sb-.+-auth-token$/.test(String(k || "")));
}

/**
 * A shopper's list follows the cloud: a public reel the cloud no longer lists was taken down (an audit
 * unregistered it) and leaves this device too; the cloud's copy of each reel wins over a stale local one.
 * Local items that were never public (a creator's draft) stay. An empty cloud answer changes nothing
 * (a failed read is never a takedown).
 */
export function followCloud(localList, cloudList) {
  const cloud = publicVideos(cloudList);
  const local = Array.isArray(localList) ? localList : [];
  if (!cloud.length) return local;
  const byId = new Map(cloud.map((v) => [v.id, v]));
  const drafts = local.filter((v) => v && v.id && !isPublicVideo(v) && !byId.has(v.id));
  return [...cloud, ...drafts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
