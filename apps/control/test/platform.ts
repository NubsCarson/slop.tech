import { DatabaseSync } from "node:sqlite"
import type { CellRef, SqlDriver, SqlValue } from "@vc/kit"

/** @throws {never} */
export function memoryStore(_ref: CellRef): SqlDriver {
  const db = new DatabaseSync(":memory:")
  return {
    rows: <R>(sql: string, ...binds: ReadonlyArray<SqlValue>) => db.prepare(sql).all(...binds) as unknown as ReadonlyArray<R>,
    run: (sql, ...binds) => {
      db.prepare(sql).run(...binds)
    },
    transaction: (body) => {
      db.exec("begin")
      const result = body()
      db.exec("commit")
      return result
    },
    setAlarm: () => undefined,
  }
}

export interface Sent { readonly method: string; readonly headers: Record<string, string>; readonly body?: string }

export interface Received { readonly status: number; readonly text: string; readonly challenge: string | null; readonly session: string | null }

/** @throws {never} */
export async function sendTo(handler: (request: Request) => Promise<Response>, url: string, sent: Sent): Promise<Received> {
  const response = await handler(new Request(url, sent))
  return { status: response.status, text: await response.text(), challenge: response.headers.get("www-authenticate"), session: response.headers.get("mcp-session-id") }
}
