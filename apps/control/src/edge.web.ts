import type { Headers as EffectHeaders } from "effect/http/Headers"

/** @throws {never} */
export function webHeaders(headers: EffectHeaders): Headers {
  return new Headers(Object.entries(headers))
}

/** @throws {never} */
export function absoluteUrl(href: string): URL | undefined {
  return URL.parse(href) ?? undefined
}
