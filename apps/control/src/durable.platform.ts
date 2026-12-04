import type { DurableObjectState, WebSocket } from "@cloudflare/workers-types"
import type { Acting, InstanceKey, SqlDriver, SqlValue } from "@vc/kit"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"

export interface Watching { readonly area: string; readonly key: InstanceKey; readonly viewer: Acting }

/** @throws {never} */
export function sqlDriver(state: DurableObjectState): SqlDriver {
  const sql = state.storage.sql
  return {
    rows: <R>(query: string, ...binds: ReadonlyArray<SqlValue>) => sql.exec(query, ...binds).toArray() as unknown as ReadonlyArray<R>,
    run: (query, ...binds) => {
      sql.exec(query, ...binds)
    },
    transaction: (body) => state.storage.transactionSync(body),
    setAlarm: (at) => {
      void (at === undefined ? state.storage.deleteAlarm() : state.storage.setAlarm(at))
    },
  }
}

/** @throws {never} */
export function watching(state: DurableObjectState): ReadonlyArray<{ readonly socket: WebSocket; readonly watch: Watching }> {
  return state.getWebSockets().flatMap((socket) => {
    const watch = socket.deserializeAttachment() as Watching | null
    return watch === null ? [] : [{ socket, watch }]
  })
}

/** @throws {never} */
export function remember(socket: WebSocket, watch: Watching): void {
  socket.serializeAttachment(watch)
}

/** @throws {never} */
export function say(socket: WebSocket, text: string): void {
  socket.send(text)
}

/** @throws {never} */
export function watchRequest(name: string, watch: Watching): HttpServerRequest.HttpServerRequest {
  const url = new URL("https://cell/watch")
  url.searchParams.set("cell", name)
  return HttpServerRequest.fromWeb(new Request(url, { headers: { upgrade: "websocket", "x-watch": JSON.stringify(watch) } }))
}

/** @throws {never} */
export function messages(response: HttpServerResponse.HttpServerResponse): ReadableStream<string> {
  const raw = response.body._tag === "Raw" ? (response.body.body as { readonly webSocket?: WebSocket | null }) : undefined
  const socket = raw?.webSocket ?? undefined
  return new ReadableStream<string>({
    start(controller) {
      if (socket === undefined) {
        controller.close()
        return
      }
      socket.accept()
      socket.addEventListener("message", (event) => controller.enqueue(String(event.data)))
      socket.addEventListener("close", () => controller.close())
    },
    cancel() {
      socket?.close()
    },
  })
}
