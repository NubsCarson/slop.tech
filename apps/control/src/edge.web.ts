import type { Headers as EffectHeaders } from "effect/http/Headers"

/** @throws {never} */
export function webHeaders(headers: EffectHeaders): Headers {
  return new Headers(Object.entries(headers))
}

/** @throws {never} */
export function absoluteUrl(href: string): URL | undefined {
  return URL.parse(href) ?? undefined
}

/** @throws {never} */
export function digest(vendor: string, body: Uint8Array): string {
  let hash = 0xcbf29ce484222325n
  for (const byte of [...new TextEncoder().encode(`${vendor}\n`), ...body]) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n)
  return `${vendor}:${body.length}:${hash.toString(16)}`
}

/** @throws {never} */
export async function sessionTag(subject: string, session: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${subject}\n${session}`));
  return [...new Uint8Array(hash).slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

