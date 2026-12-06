// spec/approvals/index.md, "Story: Answer from anywhere"
globalThis.addEventListener("push", (rawEvent) => {
  const event = rawEvent
  const payload = (() => {
    try {
      return event.data ? event.data.json() : {}
    } catch {
      return { title: "VibeCloud", body: event.data ? event.data.text() : "" }
    }
  })()
  const title = typeof payload.title === "string" && payload.title ? payload.title : "VibeCloud"
  const body = typeof payload.body === "string" ? payload.body : ""
  const url = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/"
  const tag = typeof payload.tag === "string" ? payload.tag : "vibecloud-notice"
  event.waitUntil(
    globalThis.registration.showNotification(title, {
      body,
      tag,
      data: { url },
    }),
  )
})

globalThis.addEventListener("notificationclick", (rawEvent) => {
  const event = rawEvent
  event.notification.close()
  const target = typeof event.notification?.data?.url === "string" ? event.notification.data.url : "/"
  event.waitUntil(
    globalThis.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client && typeof client.navigate === "function") {
          return client.navigate(target).then((next) => (next ? next.focus() : client.focus()))
        }
      }
      return globalThis.clients.openWindow(target)
    }),
  )
})
