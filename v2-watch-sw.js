// 🔔 The visitor's "tell me when the book locks" worker (scope /v2-watch/: it controls no page). The push that
// wakes it carries no content at all; this worker reads the public pulse of the sealed book and shows what is
// true at that moment, then the site forgets the address (it was used once). Nothing here names a person.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const dmy = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}` : "");

async function headline() {
  try {
    const r = await fetch("/api/v2/pulse", { cache: "no-store", credentials: "omit" });
    if (!r.ok) return null;
    const p = await r.json();
    if (p && p.graded === true) return { title: "LikeLink · רדאר V2", body: "הציונים הראשונים של התחזיות הנעולות פורסמו, כולל ההחטאות." };
    const l = p && p.latest;
    if (l && /^\d{4}-\d{2}-\d{2}$/.test(String(l.d))) {
      return l.lock === "NO_LOCK"
        ? { title: "LikeLink · ספר ההוכחות", body: `${dmy(l.d)} נחתם כ־NO-LOCK: הקלט של הבוקר לא היה שלם, ולכן לא ננעלו תחזיות.` }
        : { title: "LikeLink · ספר ההוכחות ננעל", body: `היום של ${dmy(l.d)} נחתם ונשלח לעיגון בביטקוין. אפשר לבדוק אותו בדפדפן.` };
    }
    return null;
  } catch {
    return null;
  }
}

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    const h = (await headline()) || { title: "LikeLink · ספר ההוכחות", body: "יש עדכון בספר החתום." };
    await self.registration.showNotification(h.title, { body: h.body, dir: "rtl", lang: "he", tag: "ll2-watch", icon: "/icons/icon-192.webp", data: { url: "/" } });
    // One alert per request: the address is dropped here too (the site already deleted it), so a new request makes a new one.
    try { const sub = await self.registration.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch { /* nothing to drop */ }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = all.find((c) => new URL(c.url).pathname === "/");
    if (open) return open.focus();
    return self.clients.openWindow("/");
  })());
});
