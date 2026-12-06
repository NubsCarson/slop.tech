import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { d1FromBridge, type D1DatabaseLike, type SqlOp } from "../src/db.vibe";

function toSqlInput(value: unknown): SQLInputValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "number" || value instanceof Uint8Array) return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  return JSON.stringify(value);
}

function runOp(db: DatabaseSync, op: SqlOp): ReadonlyArray<Record<string, unknown>> {
  const stmt = db.prepare(op.sql);
  const binds = op.binds.map(toSqlInput);
  const trimmed = op.sql.trim().toLowerCase();
  if (trimmed.startsWith("select") || trimmed.includes(" returning ")) {
    return stmt.all(...binds);
  }
  stmt.run(...binds);
  return [];
}

/** @throws {never} */
export function memoryD1(): { readonly db: D1DatabaseLike; readonly raw: DatabaseSync; /** @throws {never} */ readonly close: () => void } {
  const raw = new DatabaseSync(":memory:");
  const db = d1FromBridge({
    query: (op) => Promise.resolve(runOp(raw, op)),
    batch: (ops) => {
      raw.exec("BEGIN");
      try {
        const out = ops.map((op) => runOp(raw, op));
        raw.exec("COMMIT");
        return Promise.resolve(out);
      } catch (err) {
        raw.exec("ROLLBACK");
        return Promise.reject(err instanceof Error ? err : new Error(String(err)));
      }
    },
  });
  return {
    db,
    raw,
    close: () => {
      try {
        raw.close();
      } catch {
        return;
      }
    },
  };
}
