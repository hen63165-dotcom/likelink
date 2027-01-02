// 🔔 The command room's own service worker (scope /v2-push/: it controls no page). A push from
// radar-v2 carries no content at all; this worker reads the newest headline from the site with the
// device's own random token (kept in this worker's cache) and shows it. The headline never names a person.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function headline() {
  try {
    const cache = await caches.open("ll2-push");
    const t = await cache.match("/v2-push/token");
    const token = t ? (await t.text()).trim() : "";
    if (!/^[A-Za-z0-9_-]{22,64}$/.test(token)) return null;
    const r = await fetch(`/api/v2/push/latest?k=${encodeURIComponent(token)}`, { cache: "no-store", credentials: "omit" });
    if (!r.ok) return null;
    const j = await r.json();
    return { title: String(j.title || "LikeLink").slice(0, 60), body: String(j.body || "").slice(0, 160) };
  } catch {
    return null;
  }
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    const h = (await headline()) || { title: "LikeLink", body: "יש עדכון בחדר הפיקוד." };
    await self.registration.showNotification(h.title, { body: h.body, dir: "rtl", lang: "he", tag: "ll2-room", renotify: true, icon: "/icons/icon-192.webp", data: { url: "/admin" } });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = all.find((c) => new URL(c.url).pathname === "/admin");
    if (open) return open.focus();
    return self.clients.openWindow("/admin");
  })());
});
