// No caching: every request goes straight to the network (there is no fetch
// handler). This worker exists for push notifications and PWA install.

self.addEventListener("install", () => {
  self.skipWaiting()
})

// Delete every cache an older version of this worker created
// (artistos-pwa-v1..v3 held an offline copy of /, /login, /signup).
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "ArtistOS", {
      body: data.body || "",
      icon: "/icons/icon-192x192.png",
      badge: "/icons/icon-96x96.png",
      data: { url: data.url || "/dashboard" },
    })
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()

  const target = (event.notification.data && event.notification.data.url) || "/dashboard"

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (new URL(client.url).pathname === target && "focus" in client) {
          return client.focus()
        }
      }

      // Reuse an already-open app window rather than stacking new ones.
      const existing = clientList[0]
      if (existing && "navigate" in existing) {
        return existing.navigate(target).then((client) => client && client.focus())
      }

      return self.clients.openWindow(target)
    })
  )
})
